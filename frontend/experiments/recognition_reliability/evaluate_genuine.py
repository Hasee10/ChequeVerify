"""Pre-registered evaluation of the optional amount-word segmentation on new genuine samples (COLLECTION_GUIDE.md).
Frozen engine, read-only. strict = backend behaviour; optional = strict value, else the unique segmentation
(written fields only; figures are never segmented and never inferred from the words).

Two stages, so the model is called once per crop and mode:
  1. inference -> genuine_predictions_<split>.json (raw model output, value, latency, or the error of a failed call)
  2. scoring   -> genuine_eval_<split>.json (from the recorded predictions; rerun offline with --predictions)
Protocol checks (evalcore.validate / coverage) run before any model call. A final run needs the pre-registered
criteria, manifest and pairs hashes, complete coverage, and never overwrites earlier final evidence.

usage: evaluate_genuine.py manifest.csv --pairs pairs.csv --split dev|final
         [--criteria-sha SHA --manifest-sha SHA --pairs-sha SHA]   (required for final)
         [--predictions genuine_predictions_<split>.json] [--threads N] [--out-dir DIR]
         [--allow-incomplete] [--overwrite]                         (dev only)"""
import argparse
import json
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT))
import evalcore as ec  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("manifest")
ap.add_argument("--pairs", required=True, help="pairs CSV (matching and mismatching pairs are both required)")
ap.add_argument("--split", required=True, choices=list(ec.SPLITS))
ap.add_argument("--criteria-sha")
ap.add_argument("--manifest-sha")
ap.add_argument("--pairs-sha")
ap.add_argument("--predictions", help="reuse recorded predictions instead of calling the model again")
ap.add_argument("--threads", type=int, default=2, help="torch CPU threads (bounds resource use)")
ap.add_argument("--out-dir")
ap.add_argument("--allow-incomplete", action="store_true", help="dev only: score a split below protocol coverage")
ap.add_argument("--overwrite", action="store_true", help="dev only: replace earlier dev outputs")
a = ap.parse_args()

final = a.split == "final"
if final and (a.allow_incomplete or a.overwrite):
    sys.exit("--allow-incomplete and --overwrite are refused for the final split")
crit_path, man_path, pairs_path = HERE / "ACCEPTANCE_CRITERIA.json", Path(a.manifest), Path(a.pairs)
crit = json.loads(crit_path.read_text(encoding="utf-8"))
hashes = {"criteria_sha256": ec.sha256_file(crit_path), "manifest_sha256": ec.sha256_file(man_path),
          "pairs_sha256": ec.sha256_file(pairs_path),
          "scripts_sha256": {f: ec.sha256_file(HERE / f) for f in ("evaluate_genuine.py", "evalcore.py", "amountseg.py")}}
print(json.dumps(hashes, indent=1))
if final:
    want = {"criteria_sha256": a.criteria_sha, "manifest_sha256": a.manifest_sha, "pairs_sha256": a.pairs_sha}
    bad = [k for k, v in want.items() if v != hashes[k]]
    if bad:
        sys.exit(f"final run refused: pass the pre-registered {bad} (printed above, recorded before the run)")

rows = ec.read_csv(man_path, ec.MANIFEST_COLUMNS, "manifest")
pairs = ec.read_csv(pairs_path, ec.PAIR_COLUMNS, "pairs")
try:
    by_id, pair_list, pair_excl = ec.validate(rows, pairs, man_path.parent)
except ec.ProtocolError as e:
    sys.exit(str(e))
cov = ec.coverage(by_id, pair_list, a.split)
print("coverage", json.dumps(cov))
if not cov["complete"] and not a.allow_incomplete:
    sys.exit(f"coverage below the protocol minimums: {cov['shortfalls']}"
             + ("" if final else " (dev: --allow-incomplete scores it anyway, marked incomplete)"))
# image hashes: the dataset hash commits to the pixels as well as the manifest text
items = {i: r for i, r in by_id.items() if r["split"] == a.split and not r["excluded"]}
hashes["dataset_sha256"] = ec.hashlib.sha256("".join(
    f"{i}:{ec.sha256_file(man_path.parent / items[i]['file'])}\n" for i in sorted(items)).encode()).hexdigest()

out_dir = Path(a.out_dir) if a.out_dir else man_path.parent
pred_out, eval_out = out_dir / f"genuine_predictions_{a.split}.json", out_dir / f"genuine_eval_{a.split}.json"
mode_w = "w" if a.overwrite else "x"   # 'x' fails if the file exists: earlier evidence is never replaced


def write(path, obj):
    try:
        with open(path, mode_w, encoding="utf-8") as f:
            json.dump(obj, f, indent=1, ensure_ascii=False)
    except FileExistsError:
        sys.exit(f"{path} exists; earlier evidence is never overwritten (dev: --overwrite)")


from amountseg import optional_value, segment  # noqa: E402

if a.predictions:
    rec = json.loads(Path(a.predictions).read_text(encoding="utf-8"))
    if rec.get("manifest_sha256") != hashes["manifest_sha256"] or rec.get("dataset_sha256") != hashes["dataset_sha256"]:
        sys.exit("recorded predictions belong to a different manifest or image set")
    preds = rec["items"]
else:
    if pred_out.exists() and not a.overwrite:
        sys.exit(f"{pred_out} exists; reuse it with --predictions instead of calling the model again")
    from backend.engine import Engine  # noqa: E402
    from harness import load_rgb  # noqa: E402
    eng = Engine(torch_threads=a.threads, queue_timeout=600).load()
    assert eng.ready, eng.load_error
    preds = {}
    for k, i in enumerate(sorted(items)):
        r = items[i]
        field = "numeric" if r["kind"] == "numeric" else "written"
        preds[i] = {}
        for mode in ec.MODES:
            try:
                x = eng.recognize(load_rgb(man_path.parent / r["file"]), field, mode)
                raw, strict = x["raw_text"], x["parsed_value"]
                t0 = time.perf_counter()
                if field == "numeric":
                    opt, how, text = strict, "strict", raw
                else:
                    opt, how = optional_value(raw)
                    text = segment(raw).get("normalised", raw) if how == "segmented" else raw
                seg_ms = (time.perf_counter() - t0) * 1000
                preds[i][mode] = {"raw": raw, "strict": strict, "optional": opt, "optional_text": text, "how": how,
                                  "latency_s": x["latency_seconds"]["total"], "seg_ms": round(seg_ms, 3), "error": None}
            except Exception as e:  # a failed call is evidence, never silently dropped
                preds[i][mode] = {"raw": "", "strict": None, "optional": None, "optional_text": "", "how": "error",
                                  "latency_s": None, "seg_ms": None,
                                  "error": f"{type(e).__name__}: {e}", "trace": traceback.format_exc(limit=3)}
        print(f"{k + 1}/{len(items)} {i} {r['kind']} | B:{preds[i]['baseline']['raw']!r} | "
              f"A:{preds[i]['proposed']['raw']!r} -> {preds[i]['proposed']['optional']}", flush=True)
    write(pred_out, {"split": a.split, "recorded_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                     **{k: hashes[k] for k in ("manifest_sha256", "dataset_sha256")}, "items": preds})
    print("predictions written", pred_out)

modes, checks = ec.score(by_id, pair_list, preds, a.split, crit)
report = {"split": a.split, "hashes": hashes, "coverage": cov, "pairs_excluded": pair_excl, "modes": modes,
          "criteria": checks,
          "activation_supported": final and cov["complete"] and all(checks.values())}
write(eval_out, report)
print(json.dumps({"criteria": checks, "activation_supported": report["activation_supported"]}, indent=1))
print("written", eval_out)
