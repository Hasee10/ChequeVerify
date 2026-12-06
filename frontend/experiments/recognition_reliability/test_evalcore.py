"""Regression tests for the genuine-sample evaluation rules. No model is loaded and no image is read for recognition.
run: .venv\\Scripts\\python.exe -m pytest -q frontend/experiments/recognition_reliability/test_evalcore.py"""
import json
from decimal import Decimal
from pathlib import Path

import pytest

import evalcore as ec

HERE = Path(__file__).resolve().parent
CRIT = json.loads((HERE / "ACCEPTANCE_CRITERIA.json").read_text(encoding="utf-8"))


def row(i, writer, split, kind, gt, value, lines="1", excluded=""):
    return {"id": i, "file": f"{i}.png", "writer": writer, "split": split, "kind": kind, "ground_truth": gt,
            "gt_value": value, "lines": lines, "condition": "clean", "excluded": excluded}


def files(tmp_path, rows):
    for r in rows:
        (tmp_path / r["file"]).write_bytes(b"x")


def writer_rows(w, split):
    """One writer's items at exactly the per-writer protocol minimums."""
    rs = [row(f"{w}_s{k}", w, split, "written", g, v) for k, (g, v) in enumerate([("Five", "5"), ("Twenty", "20"), ("Thousand", "1000")])]
    multi = [("Five thousand only", "5000"), ("Two thousand five hundred", "2500"), ("Rupees one thousand only", "1000"),
             ("Seven hundred and ten", "710"), ("Nine thousand", "9000")]
    rs += [row(f"{w}_m{k}", w, split, "written", g, v) for k, (g, v) in enumerate(multi)]
    rs += [row(f"{w}_l{k}", w, split, "written", g, v, lines="2") for k, (g, v) in enumerate([("Seven thousand / two hundred", "7200"),
                                                                                              ("Three thousand / and sixty", "3060")])]
    rs += [row(f"{w}_n{k}", w, split, "numeric", g, g) for k, g in enumerate(["5000", "2500", "1000", "7"])]
    rs += [row(f"{w}_x{k}", w, split, "negative", g, "") for k, g in enumerate(["Pay to the order of", "Ali Khan"])]
    ps = [{"pair_id": f"{w}_P{k}", "numeric_id": f"{w}_n{n}", "written_id": f"{w}_m{m}", "label": lab}
          for k, (n, m, lab) in enumerate([(0, 0, "match"), (1, 1, "match"), (2, 2, "match"),
                                           (0, 1, "mismatch"), (1, 0, "mismatch"), (2, 3, "mismatch")])]
    return rs, ps


def full_manifest(tmp_path):
    rows, pairs = [], []
    for w, s in [("W1", "dev"), ("W2", "final"), ("W3", "final"), ("W4", "final")]:
        r, p = writer_rows(w, s)
        rows += r
        pairs += p
    files(tmp_path, rows)
    return rows, pairs


def test_money_is_exact_integer_cents():
    assert ec.to_cents("0.29") == 29                      # float("0.29") * 100 == 28.999999999999996
    assert ec.to_cents("75,450.50") == 7545050 and ec.to_cents("12,34,567") == 123456700
    assert ec.to_cents(Decimal("5000")) == 500000 and ec.to_cents("2500.00") == 250000
    for bad in ("", None, "12,50", "five", "1.234", "-5", "NaN"):
        assert ec.to_cents(bad) is None


def test_complete_manifest_passes(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    by_id, pl, excl = ec.validate(rows, pairs, tmp_path)
    assert len(by_id) == len(rows) and len(pl) == len(pairs) and excl == []
    cov = ec.coverage(by_id, pl, "final")
    assert cov["complete"], cov["shortfalls"]
    assert cov["writers"] == ["W2", "W3", "W4"]


@pytest.mark.parametrize("breakage, message", [
    (lambda r, p: r.append(dict(r[0])), "duplicate id"),
    (lambda r, p: r.append(row("W2_extra", "W1", "final", "numeric", "5", "5")), "both splits"),
    (lambda r, p: p.append({"pair_id": "Pz", "numeric_id": "nope", "written_id": "W1_m0", "label": "match"}), "unknown id"),
    (lambda r, p: p.append(dict(p[0])), "duplicate pair_id"),
    (lambda r, p: p.append({"pair_id": "Pq", "numeric_id": "W1_n0", "written_id": "W1_m1", "label": "match"}), "contradicts"),
    (lambda r, p: p.append({"pair_id": "Pr", "numeric_id": "W1_n0", "written_id": "W2_m0", "label": "match"}), "same split"),
    (lambda r, p: r.append(row("W1_bad", "W1", "dev", "written", "Five", "5.5.5")), "not a strict amount"),
    (lambda r, p: r.append(row("W1_neg", "W1", "dev", "negative", "Hello", "5")), "empty gt_value"),
    (lambda r, p: r.append(row("W1_gone", "W1", "dev", "numeric", "5", "5") | {"file": "missing.png"}), "file not found"),
])
def test_protocol_violations_are_refused(tmp_path, breakage, message):
    rows, pairs = full_manifest(tmp_path)
    breakage(rows, pairs)
    with pytest.raises(ec.ProtocolError, match=message):
        ec.validate(rows, pairs, tmp_path)


def test_missing_negatives_and_mismatches_are_shortfalls(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    rows = [r for r in rows if not (r["split"] == "final" and r["kind"] == "negative")]
    pairs = [p for p in pairs if p["label"] == "match"]
    by_id, pl, _ = ec.validate(rows, pairs, tmp_path)
    short = ec.coverage(by_id, pl, "final")["shortfalls"]
    assert short["negative"] == [0, 6] and short["mismatch_pairs"] == [0, 9]


def test_too_few_writers_is_a_shortfall(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    rows = [r for r in rows if r["writer"] != "W4"]
    pairs = [p for p in pairs if not p["pair_id"].startswith("W4")]
    by_id, pl, _ = ec.validate(rows, pairs, tmp_path)
    short = ec.coverage(by_id, pl, "final")["shortfalls"]
    assert short["total_writers"] == [3, 4] and short["final_writers"] == [2, 3]


def test_pairs_with_excluded_crops_are_reported_not_dropped(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    next(r for r in rows if r["id"] == "W2_m0")["excluded"] = "blurred"
    _, pl, excl = ec.validate(rows, pairs, tmp_path)
    assert [e["pair_id"] for e in excl] == ["W2_P0", "W2_P4"]
    assert len(pl) == len(pairs) - 2


def fake_preds(by_id, split, segment_fixes=(), fail=(), wrong_segment=(), neg_value=()):
    """Strict pipeline parses nothing written; 'optional' recovers the ids in segment_fixes."""
    P = {}
    for i, r in by_id.items():
        if r["split"] != split or r["excluded"]:
            continue
        gt = None if r["kind"] == "negative" else f"{Decimal(r['gt_value']):.2f}"
        strict = gt if r["kind"] == "numeric" else None
        opt = gt if i in segment_fixes else ("1.00" if i in wrong_segment or i in neg_value else strict)
        rec = {"raw": r["ground_truth"].replace(" ", ""), "strict": strict, "optional": opt,
               "optional_text": r["ground_truth"] if i in segment_fixes else r["ground_truth"].replace(" ", ""),
               "how": "x", "latency_s": 1.0, "seg_ms": 0.1, "error": None}
        if i in fail:
            rec = {**rec, "raw": "", "strict": None, "optional": None, "optional_text": "", "latency_s": None,
                   "seg_ms": None, "error": "RuntimeError: boom"}
        P[i] = {m: dict(rec) for m in ec.MODES}
    return P


def test_score_counts_failures_false_agreements_and_criteria(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    by_id, pl, _ = ec.validate(rows, pairs, tmp_path)
    multi = [i for i, r in by_id.items() if r["split"] == "final" and ec.category(r) == "multiword"]
    preds = fake_preds(by_id, "final", segment_fixes=multi, fail=["W3_n3"])
    M, checks = ec.score(by_id, pl, preds, "final", CRIT)
    P = M["proposed"]
    assert P["inference_failures"] == ["W3_n3"]
    assert P["numeric/strict"]["parsed"] == 11 and P["numeric/strict"]["n"] == 12
    assert P["multiword"]["strict_exact"] == 0 and P["multiword"]["optional_exact"] == 21
    assert P["multiword"]["mcnemar_p"] < 0.05 and P["multiword"]["gain_pp"] == 100.0
    assert P["pairs"]["strict"]["decisions"]["review"] == 18 and P["pairs"]["optional"]["false_agreements"] == 0
    assert P["pairs"]["optional"]["incorrect_disagreements"] == 0
    assert all(checks.values()), checks


def test_criteria_fail_on_wrong_values_and_negative_amounts(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    by_id, pl, _ = ec.validate(rows, pairs, tmp_path)
    preds = fake_preds(by_id, "final", wrong_segment=["W2_s0"], neg_value=["W2_x0"])
    _, checks = ec.score(by_id, pl, preds, "final", CRIT)
    assert not checks["C1_no_added_wrong_values"] and not checks["C2_no_false_amounts_on_negatives"]
    assert not checks["C4_benefit"]


def test_missing_categories_never_count_as_passed_safety_checks(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    rows = [r for r in rows if r["kind"] != "negative"]
    by_id, _, _ = ec.validate(rows, [], tmp_path)
    _, checks = ec.score(by_id, [], fake_preds(by_id, "final"), "final", CRIT)
    assert not checks["C2_no_false_amounts_on_negatives"] and not checks["C3_no_added_false_agreements"]


def test_missing_prediction_is_an_error(tmp_path):
    rows, pairs = full_manifest(tmp_path)
    by_id, pl, _ = ec.validate(rows, pairs, tmp_path)
    preds = fake_preds(by_id, "final")
    del preds["W2_m0"]
    with pytest.raises(ec.ProtocolError, match="no recorded prediction"):
        ec.score(by_id, pl, preds, "final", CRIT)


def test_mcnemar_exact_values():
    assert ec.mcnemar(0, 0) == 1.0
    assert ec.mcnemar(6, 0) == pytest.approx(0.03125)
    assert ec.mcnemar(5, 0) == pytest.approx(0.0625)
