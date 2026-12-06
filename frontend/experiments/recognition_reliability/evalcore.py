"""Validation and scoring for the genuine-sample evaluation (evaluate_genuine.py). No model code here, so every rule can
be unit-tested (test_evalcore.py). Metric definitions are the FROZEN research ones (scripts/eval_metrics.py:
text_metrics, decide, discrepancy_metrics, latency_stats, numeric_value), imported read-only.

Money is compared as exact integer cents (Decimal -> int), never as floats."""
import csv
import hashlib
import math
import statistics
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import eval_metrics as em  # noqa: E402

MANIFEST_COLUMNS = ["id", "file", "writer", "split", "kind", "ground_truth", "gt_value", "lines", "condition", "excluded"]
PAIR_COLUMNS = ["pair_id", "numeric_id", "written_id", "label"]
KINDS, SPLITS, LABELS = ("written", "numeric", "negative"), ("dev", "final"), ("match", "mismatch")
MODES, PIPES = ("baseline", "proposed"), ("strict", "optional")

# Protocol coverage per writer, from COLLECTION_GUIDE.md section 1 (what each writer contributes). These are data
# requirements, not acceptance thresholds: ACCEPTANCE_CRITERIA.json is unchanged. A split is complete only when its
# non-excluded items reach these counts times the number of writers in that split.
PER_WRITER_MIN = {"single_word": 3, "multiword": 7, "multiline": 2, "numeric": 4, "single_digit": 1,
                  "negative": 2, "match_pairs": 3, "mismatch_pairs": 3}
MIN_TOTAL_WRITERS = 4          # guide: at least 4 writers
MIN_FINAL_WRITERS = 3          # about a quarter of the writers are dev, the rest final


class ProtocolError(ValueError):
    """The manifest or pairs file breaks the collection protocol; the run must not proceed."""


def sha256_file(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def to_cents(value):
    """Exact integer cents from a Decimal or a strictly formatted amount string ('5000', '12,500', '75,450.50'),
    using the frozen numeric grammar; None when absent or not a strict amount."""
    if value is None:
        return None
    if isinstance(value, Decimal):
        d = value
    else:
        s = str(value).strip()
        if not s:
            return None
        d = em.numeric_value(s)
        if d is None:
            try:
                d = Decimal(s)       # backend values are plain decimals such as '2500.00'
            except InvalidOperation:
                return None
            if not d.is_finite() or d < 0:
                return None
    c = d * 100
    if c != c.to_integral_value():
        return None
    return int(c)


def gt_words(r):
    """Ground-truth text with the line-break marker '/' read as a space."""
    return " ".join(r["ground_truth"].replace("/", " ").split())


def category(r):
    """Coverage category of one manifest row."""
    if r["kind"] == "numeric":
        return "numeric"
    if r["kind"] == "negative":
        return "negative"
    return "multiword" if len(gt_words(r).split()) > 1 else "single_word"


def read_csv(path, columns, what):
    with open(path, encoding="utf-8", newline="") as f:
        rd = csv.DictReader(f)
        missing = [c for c in columns if c not in (rd.fieldnames or [])]
        if missing:
            raise ProtocolError(f"{what}: missing column(s) {missing}")
        return [{k: (v or "").strip() for k, v in row.items()} for row in rd]


def validate(rows, pairs, base_dir):
    """Check the whole manifest and pairs file. Raises ProtocolError listing every problem; returns
    (by_id, pair_list, pair_exclusions)."""
    errs, by_id, writer_split = [], {}, {}
    for n, r in enumerate(rows, 2):
        rid = r["id"]
        if not rid:
            errs.append(f"manifest line {n}: empty id")
            continue
        if rid in by_id:
            errs.append(f"duplicate id {rid!r} (manifest line {n})")
            continue
        by_id[rid] = r
        if r["kind"] not in KINDS:
            errs.append(f"{rid}: kind {r['kind']!r} not in {KINDS}")
        if r["split"] not in SPLITS:
            errs.append(f"{rid}: split {r['split']!r} not in {SPLITS}")
        if not r["writer"]:
            errs.append(f"{rid}: empty writer")
        else:
            writer_split.setdefault(r["writer"], set()).add(r["split"])
        if not r["ground_truth"]:
            errs.append(f"{rid}: empty ground_truth (transcribe before any recognition)")
        if r["kind"] == "negative":
            if r["gt_value"]:
                errs.append(f"{rid}: a negative must have an empty gt_value")
        elif r["kind"] in KINDS and to_cents(r["gt_value"]) is None:
            errs.append(f"{rid}: gt_value {r['gt_value']!r} is not a strict amount")
        if r["kind"] == "numeric" and r["ground_truth"] and to_cents(r["ground_truth"]) not in (None, to_cents(r["gt_value"])):
            errs.append(f"{rid}: figures ground_truth and gt_value disagree")
        if not r["lines"].isdigit() or int(r["lines"]) < 1:
            errs.append(f"{rid}: lines must be a positive integer")
        if not r["excluded"] and not (Path(base_dir) / r["file"]).is_file():
            errs.append(f"{rid}: file not found: {r['file']}")
    for w, s in writer_split.items():
        if len(s) > 1:
            errs.append(f"writer {w!r} appears in both splits (splits must be writer-disjoint)")
    pair_list, pair_excl, seen = [], [], set()
    for n, p in enumerate(pairs, 2):
        pid = p["pair_id"]
        if not pid or pid in seen:
            errs.append(f"pairs line {n}: empty or duplicate pair_id {pid!r}")
            continue
        seen.add(pid)
        a, b = by_id.get(p["numeric_id"]), by_id.get(p["written_id"])
        if a is None or b is None:
            errs.append(f"{pid}: unknown id(s) {[i for i, x in ((p['numeric_id'], a), (p['written_id'], b)) if x is None]}")
            continue
        if a["kind"] != "numeric" or b["kind"] != "written":
            errs.append(f"{pid}: numeric_id must be a numeric crop and written_id a written crop")
            continue
        if a["split"] != b["split"]:
            errs.append(f"{pid}: both crops of a pair must be in the same split")
            continue
        if p["label"] not in LABELS:
            errs.append(f"{pid}: label {p['label']!r} not in {LABELS}")
            continue
        same = to_cents(a["gt_value"]) == to_cents(b["gt_value"])
        if same != (p["label"] == "match"):
            errs.append(f"{pid}: label {p['label']!r} contradicts the ground-truth values")
            continue
        if a["excluded"] or b["excluded"]:
            pair_excl.append({"pair_id": pid, "reason": "uses an excluded crop"})
            continue
        pair_list.append({**p, "split": a["split"]})
    if errs:
        raise ProtocolError("protocol check failed:\n  " + "\n  ".join(errs))
    return by_id, pair_list, pair_excl


def coverage(by_id, pair_list, split):
    """Counts of the evaluated split against the per-writer protocol minimums."""
    items = [r for r in by_id.values() if r["split"] == split and not r["excluded"]]
    writers = sorted({r["writer"] for r in items})
    all_writers = sorted({r["writer"] for r in by_id.values()})
    have = {k: 0 for k in PER_WRITER_MIN}
    for r in items:
        have[category(r)] += 1
        if r["kind"] == "written" and int(r["lines"]) >= 2:
            have["multiline"] += 1
        if r["kind"] == "numeric" and 0 <= to_cents(r["gt_value"]) < 1000 and to_cents(r["gt_value"]) % 100 == 0:
            have["single_digit"] += 1
    sp = [p for p in pair_list if p["split"] == split]
    have["match_pairs"] = sum(p["label"] == "match" for p in sp)
    have["mismatch_pairs"] = sum(p["label"] == "mismatch" for p in sp)
    need = {k: v * max(1, len(writers)) for k, v in PER_WRITER_MIN.items()}
    short = {k: [have[k], need[k]] for k in need if have[k] < need[k]}
    if len(all_writers) < MIN_TOTAL_WRITERS:
        short["total_writers"] = [len(all_writers), MIN_TOTAL_WRITERS]
    if split == "final" and len(writers) < MIN_FINAL_WRITERS:
        short["final_writers"] = [len(writers), MIN_FINAL_WRITERS]
    if not {r["split"] for r in by_id.values()} >= set(SPLITS):
        short["splits_present"] = [sorted({r["split"] for r in by_id.values()}), list(SPLITS)]
    return {"split": split, "n_items": len(items), "writers": writers, "counts": have, "required": need,
            "shortfalls": short, "complete": not short}


def mcnemar(b, c):
    """Exact two-sided McNemar p from the discordant counts."""
    n = b + c
    return 1.0 if n == 0 else min(1.0, 2 * sum(math.comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n)


def nearest_rank(sorted_vals, q):
    return sorted_vals[math.ceil(q * len(sorted_vals)) - 1] if sorted_vals else None


def score(by_id, pair_list, preds, split, crit):
    """preds: {id: {mode: {raw, strict, optional, optional_text, how, latency_s, seg_ms, error}}}.
    strict = backend value; optional = strict value, else the unique segmentation (written fields only).
    Every evaluated item must have a prediction (a failed call is recorded with 'error', never dropped)."""
    items = {i: r for i, r in by_id.items() if r["split"] == split and not r["excluded"]}
    missing = sorted(set(items) - set(preds))
    if missing:
        raise ProtocolError(f"no recorded prediction for {missing}")
    rep = {}
    for mode in MODES:
        M = {"inference_failures": sorted(i for i in items if preds[i][mode].get("error"))}
        for kind in ("written", "numeric"):
            rs = [(i, r) for i, r in items.items() if r["kind"] == kind]
            for pipe in PIPES:
                vals = [(to_cents(preds[i][mode][pipe]), to_cents(r["gt_value"])) for i, r in rs]
                n = len(vals)
                parsed = sum(p is not None for p, _ in vals)
                exact = sum(p is not None and p == g for p, g in vals)
                texts = [{"id": i, "gt": gt_words(r), "error": preds[i][mode].get("error"),
                          "pred": preds[i][mode]["optional_text"] if pipe == "optional" else preds[i][mode]["raw"]}
                         for i, r in rs]
                tm = em.text_metrics(texts)["primary_failure_aware"] if rs else None
                M[f"{kind}/{pipe}"] = {
                    "n": n, "parsed": parsed, "parse_rate": parsed / n if n else None,
                    "exact_value": exact, "exact_value_rate": exact / n if n else None,
                    "wrong_conversions": parsed - exact,
                    "cer": tm and tm["cer"], "wer": tm and tm["wer"],
                    "exact_text": tm and tm["exact"], "exact_text_rate": tm and tm["exact_rate"]}
        multi = [(i, r) for i, r in items.items() if r["kind"] == "written" and category(r) == "multiword"]
        ok = {pipe: [to_cents(preds[i][mode][pipe]) == to_cents(r["gt_value"]) for i, r in multi] for pipe in PIPES}
        b = sum(o and not s for s, o in zip(ok["strict"], ok["optional"]))
        c = sum(s and not o for s, o in zip(ok["strict"], ok["optional"]))
        M["multiword"] = {"n": len(multi), "strict_exact": sum(ok["strict"]), "optional_exact": sum(ok["optional"]),
                          "gain_pp": round(100 * (sum(ok["optional"]) - sum(ok["strict"])) / len(multi), 1) if multi else None,
                          "discordant_b_c": [b, c], "mcnemar_p": mcnemar(b, c)}
        M["added_wrong"] = sum(1 for i, r in items.items() if r["kind"] == "written" and preds[i][mode]["strict"] is None
                               and preds[i][mode]["optional"] is not None
                               and to_cents(preds[i][mode]["optional"]) != to_cents(r["gt_value"]))
        negs = [i for i, r in items.items() if r["kind"] == "negative"]
        M["negatives"] = {"n": len(negs), **{f"false_amounts_{pipe}": sum(preds[i][mode][pipe] is not None for i in negs)
                                             for pipe in PIPES}}
        M["negative_false_amounts"] = M["negatives"]["false_amounts_optional"]
        sp = [p for p in pair_list if p["split"] == split]
        M["pairs"] = {}
        for pipe in PIPES:
            decided = [{"id": p["pair_id"], "label": p["label"],
                        "decision": em.decide(to_cents(preds[p["numeric_id"]][mode]["strict"]),   # figures: strict only
                                              to_cents(preds[p["written_id"]][mode][pipe]))} for p in sp]
            cm = {d: sum(x["decision"] == d for x in decided) for d in em.DECISIONS}
            dm = em.discrepancy_metrics(decided)
            M["pairs"][pipe] = {"n": len(sp), "decisions": cm,
                                "false_agreements": dm["confusion"]["mismatch->accept"],
                                "incorrect_disagreements": dm["confusion"]["match->flag"],
                                "correct_decisions": dm["confusion"]["match->accept"] + dm["confusion"]["mismatch->flag"],
                                "human_review_rate": dm["manual_review_rate"],
                                "decision_coverage": (cm["accept"] + cm["flag"]) / len(sp) if sp else None,
                                "confusion": dm["confusion"]}
        M["added_false_agreements"] = M["pairs"]["optional"]["false_agreements"] - M["pairs"]["strict"]["false_agreements"]
        lat = sorted(preds[i][mode]["latency_s"] for i in items if preds[i][mode].get("latency_s") is not None)
        seg = [preds[i][mode]["seg_ms"] for i in items if preds[i][mode].get("seg_ms") is not None]
        M["latency_s"] = {"n": len(lat), "median": statistics.median(lat) if lat else None,
                          "p90": nearest_rank(lat, 0.90), "p95": nearest_rank(lat, 0.95), "max": lat[-1] if lat else None}
        M["segmentation_ms_median"] = statistics.median(seg) if seg else None
        rep[mode] = M
    C, P = crit["criteria"], rep[crit["primary_mode"]]
    checks = {
        "C1_no_added_wrong_values": P["added_wrong"] <= C["C1_added_wrong_values_max"],
        "C2_no_false_amounts_on_negatives": P["negatives"]["n"] > 0 and P["negative_false_amounts"] <= C["C2_negative_false_amounts_max"],
        "C3_no_added_false_agreements": P["pairs"]["optional"]["n"] > 0 and P["added_false_agreements"] <= C["C3_added_false_agreements_max"],
        "C4_benefit": P["multiword"]["n"] > 0 and P["multiword"]["gain_pp"] >= C["C4_min_gain_pp_multiword_exact"]
                      and P["multiword"]["mcnemar_p"] < C["C4_max_mcnemar_p"],
        "C5_latency": P["segmentation_ms_median"] is not None and P["segmentation_ms_median"] < C["C5_max_median_overhead_ms"],
    }
    return rep, checks
