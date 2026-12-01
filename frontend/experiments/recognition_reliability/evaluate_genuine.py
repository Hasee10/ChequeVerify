"""Pre-registered evaluation of the optional amount-word segmentation on new genuine samples (COLLECTION_GUIDE.md).
Frozen engine, read-only. strict = backend behaviour; optional = strict value, else the unique segmentation
(written fields only; figures are never segmented and never inferred).
usage: evaluate_genuine.py manifest.csv [--pairs pairs.csv] --split dev|final [--criteria-sha SHA] [--threads N]"""
import argparse
import csv
import hashlib
import json
import math
import statistics
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT))

ap = argparse.ArgumentParser()
ap.add_argument("manifest")
ap.add_argument("--pairs")
ap.add_argument("--split", required=True, choices=["dev", "final"])
ap.add_argument("--criteria-sha")
ap.add_argument("--threads", type=int, default=2, help="torch CPU threads (bounds resource use)")
ap.add_argument("--out")
a = ap.parse_args()

crit_path = HERE / "ACCEPTANCE_CRITERIA.json"
crit = json.loads(crit_path.read_text(encoding="utf-8"))
crit_sha = hashlib.sha256(crit_path.read_bytes()).hexdigest()
man_path = Path(a.manifest)
man_sha = hashlib.sha256(man_path.read_bytes()).hexdigest()
print("criteria sha256", crit_sha, "| manifest sha256", man_sha)
if a.split == "final" and a.criteria_sha != crit_sha:
    sys.exit("final run refused: pass --criteria-sha equal to the pre-registered criteria hash printed above")

rows = [r for r in csv.DictReader(open(man_path, encoding="utf-8")) if r["split"] == a.split and not r.get("excluded")]
pairs = list(csv.DictReader(open(a.pairs, encoding="utf-8"))) if a.pairs else []

from backend.engine import Engine  # noqa: E402
from amountseg import optional_value  # noqa: E402
from harness import load_rgb  # noqa: E402

eng = Engine(torch_threads=a.threads, queue_timeout=600).load()
assert eng.ready, eng.load_error

res = {}
for k, r in enumerate(rows):
    rgb = load_rgb(man_path.parent / r["file"])
    field = "numeric" if r["kind"] == "numeric" else "written"
    out = {"row": r}
    for mode in ("baseline", "proposed"):
        x = eng.recognize(rgb, field, mode)
        strict = x["parsed_value"]
        t0 = time.perf_counter()
        opt, how = (strict, "strict") if field == "numeric" else optional_value(x["raw_text"])
        seg_ms = (time.perf_counter() - t0) * 1000
        out[mode] = {"raw": x["raw_text"], "strict": strict, "optional": opt, "how": how,
                     "latency_s": x["latency_seconds"]["total"], "seg_ms": round(seg_ms, 3)}
    res[r["id"]] = out
    print(f"{k + 1}/{len(rows)} {r['id']} {r['kind']} gt={r['gt_value']!r} | B:{out['baseline']['raw']} | "
          f"A:{out['proposed']['raw']} -> {out['proposed']['optional']}", flush=True)


def gt(r):
    return None if not r["gt_value"] else f"{float(r['gt_value'].replace(',', '')):.2f}"


def mcnemar(b, c):
    """Exact two-sided McNemar p from the discordant counts."""
    n = b + c
    return 1.0 if n == 0 else min(1.0, 2 * sum(math.comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n)


report = {"split": a.split, "criteria_sha256": crit_sha, "manifest_sha256": man_sha, "n": len(rows), "modes": {}}
for mode in ("baseline", "proposed"):
    M = {}
    for kind in ("written", "numeric"):
        items = [v for v in res.values() if v["row"]["kind"] == kind]
        for pipe in ("strict", "optional"):
            vals = [(v[mode][pipe], gt(v["row"])) for v in items]
            M[f"{kind}/{pipe}"] = {"n": len(vals), "parsed": sum(p is not None for p, _ in vals),
                                   "exact": sum(p == g for p, g in vals), "wrong": sum(p is not None and p != g for p, g in vals)}
    multi = [v for v in res.values() if v["row"]["kind"] == "written" and len(v["row"]["ground_truth"].replace("/", " ").split()) > 1]
    s_ok = [v[mode]["strict"] == gt(v["row"]) for v in multi]
    o_ok = [v[mode]["optional"] == gt(v["row"]) for v in multi]
    b = sum(o and not s for s, o in zip(s_ok, o_ok))
    c = sum(s and not o for s, o in zip(s_ok, o_ok))
    M["multiword"] = {"n": len(multi), "strict_exact": sum(s_ok), "optional_exact": sum(o_ok),
                      "gain_pp": round(100 * (sum(o_ok) - sum(s_ok)) / max(1, len(multi)), 1), "mcnemar_p": mcnemar(b, c)}
    M["added_wrong"] = sum(1 for v in res.values() if v["row"]["kind"] == "written" and v[mode]["strict"] is None
                           and v[mode]["optional"] is not None and v[mode]["optional"] != gt(v["row"]))
    M["negative_false_amounts"] = sum(1 for v in res.values() if v["row"]["kind"] == "negative" and v[mode]["optional"] is not None)
    dec = {p: {"accept": 0, "flag": 0, "review": 0} for p in ("strict", "optional")}
    false_agree = {"strict": 0, "optional": 0}
    for p in pairs:
        if p["numeric_id"] not in res or p["written_id"] not in res:
            continue
        for pipe in ("strict", "optional"):
            n = res[p["numeric_id"]][mode]["strict"]   # figures: strict only, never inferred
            w = res[p["written_id"]][mode][pipe]
            d = "review" if n is None or w is None else ("accept" if n == w else "flag")
            dec[pipe][d] += 1
            false_agree[pipe] += d == "accept" and p["label"] == "mismatch"
    M["pairs"] = {"decisions": dec, "false_agreements": false_agree}
    M["added_false_agreements"] = false_agree["optional"] - false_agree["strict"]
    lat = sorted(v[mode]["latency_s"] for v in res.values())
    seg = [v[mode]["seg_ms"] for v in res.values()]
    M["latency_s"] = {"median": statistics.median(lat) if lat else None, "p90": lat[int(0.9 * (len(lat) - 1))] if lat else None}
    M["segmentation_ms_median"] = statistics.median(seg) if seg else None
    report["modes"][mode] = M

C, P = crit["criteria"], report["modes"][crit["primary_mode"]]
report["criteria"] = {
    "C1_no_added_wrong_values": P["added_wrong"] <= C["C1_added_wrong_values_max"],
    "C2_no_false_amounts_on_negatives": P["negative_false_amounts"] <= C["C2_negative_false_amounts_max"],
    "C3_no_added_false_agreements": P["added_false_agreements"] <= C["C3_added_false_agreements_max"],
    "C4_benefit": P["multiword"]["gain_pp"] >= C["C4_min_gain_pp_multiword_exact"] and P["multiword"]["mcnemar_p"] < C["C4_max_mcnemar_p"],
    "C5_latency": (P["segmentation_ms_median"] or 0) < C["C5_max_median_overhead_ms"],
}
report["activation_supported"] = a.split == "final" and all(report["criteria"].values())
out = Path(a.out or man_path.with_name(f"genuine_eval_{a.split}.json"))
out.write_text(json.dumps({"report": report, "items": res}, indent=1, ensure_ascii=False), encoding="utf-8")
print(json.dumps(report, indent=1))
print("written", out)
