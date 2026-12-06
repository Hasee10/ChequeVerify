"""Check every number used in the submission documents against the frozen artifacts (read-only).
usage: python frontend/submission/verify_claims.py   -> prints a table, writes CLAIMS_VERIFICATION.md, exit 1 on mismatch"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def j(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


def get(obj, path):
    for k in path:
        obj = obj[k]
    return obj


M3A, M4, M6, M7 = j("artifacts/M3_A/SUMMARY.json"), j("artifacts/M4_FINAL/SUMMARY.json"), j("artifacts/M6/SUMMARY.json"), j("artifacts/M7/SUMMARY.json")
M8S, M8C, M8T, M8R = (j("artifacts/M8/SUMMARY.json"), j("artifacts/M8/COMPARATIVE_METRICS.json"),
                      j("artifacts/M8/STATISTICAL_ANALYSIS.json")["results"], j("artifacts/M8/RUNTIME_REPORT.json"))
E5N = j("frontend/experiments/recognition_reliability/results/e5_nbest_devA_numeric.json")["summary"]["numeric"]
E5W = j("frontend/experiments/recognition_reliability/results/e5_nbest_devA_written_partial.json")["summary"]
DS, PR = M8C["datasets"], M8C["pairs"]
G = PR["gnhk_pairs_genuine_constructed"]

# (claim as written in the documents, artifact, value found, expected)
CLAIMS = [
    ("Model parameters 6,385,537", "M3_A/SUMMARY.json model_loading.parameter_count", get(M3A, ["model_loading", "parameter_count"]), 6385537),
    ("Validated dataset entries 872", "M4_FINAL counts.entries", M4["counts"]["entries"], 872),
    ("Unique images 854", "M4_FINAL counts.unique_image_hashes", M4["counts"]["unique_image_hashes"], 854),
    ("Genuine / synthetic entries 612 / 260", "M4_FINAL counts", [M4["counts"]["genuine_entries"], M4["counts"]["synthetic_entries"]], [612, 260]),
    ("Dev / test entries 251 / 621", "M4_FINAL counts.split_totals", [M4["counts"]["split_totals"]["dev"], M4["counts"]["split_totals"]["test"]], [251, 621]),
    ("Stress variants 3,675", "M6 counts.stress_variants_evaluated", M6["counts"]["stress_variants_evaluated"], 3675),
    ("Diagnostic inputs 302", "M6 counts.diagnostic_entries", M6["counts"]["diagnostic_entries"], 302),
    ("Dev synthetic figures value-exact 0/35 -> 18/35", "M7 dev_primary_objective", [M7["dev_primary_objective_D6_numeric_value_exact"][k] for k in ("B0", "P1-A", "n")], [0, 18, 35]),
    ("Dev D1 exact 34 -> 36, D4 exact 38 -> 36", "M7 dev_genuine", [M7["dev_genuine"]["D1_exact"], M7["dev_genuine"]["D4_exact"]], [[34, 36], [38, 36]]),
    ("P2 written CER 0.779 -> 0.371, values 0 -> 1", "M7 p2_*", [round(x, 3) for x in M7["p2_written_cer"]] + M7["p2_written_value_correct"], [0.779, 0.371, 0, 1]),
    ("Test entries 621, eligible 603, blank 18", "M8 SUMMARY counts", [M8S["counts"][k] for k in ("entries", "eligible", "blank")], [621, 603, 18]),
    ("Pairs 216 (52 GNHK, 164 synthetic, 18 unresolved)", "M8 SUMMARY counts", [M8S["counts"][k] for k in ("pairs", "pairs_gnhk", "pairs_synthetic", "pairs_unresolved")], [216, 52, 164, 18]),
    ("ATHN resized 290 of 621 test crops", "M8 RUNTIME resized_by_proposed", M8R["resized_by_proposed"], 290),
    ("Synthetic figures value-exact 0/77 -> 17/77", "M8 headline", M8S["headline"]["D6_numeric_value_exact"], [0, 17, 77]),
    ("Synthetic figures parseable 5 -> 49", "M8 D6 numeric value_exact.parseable", list(DS["D6_syn_numeric_SYNTHETIC"]["value_exact"]["parseable"].values()), [5, 49]),
    ("Synthetic figures CER 1.0135 -> 0.5993", "M8 headline", M8S["headline"]["D6_numeric_cer"], [1.0135, 0.5993]),
    ("Synthetic figures CER change CI [-0.534, -0.2957]", "M8 STAT D6 numeric", M8T["D6_syn_numeric_SYNTHETIC"]["cer_delta_ci95"], [-0.534, -0.2957]),
    ("Synthetic figures McNemar 17/0, p = 1.53e-05", "M8 STAT D6 numeric", [M8T["D6_syn_numeric_SYNTHETIC"]["exact_mcnemar"][k] for k in ("improved", "regressed", "p_value")], [17, 0, 1.53e-05]),
    ("Synthetic figures WER 1.000 -> 0.779", "M8 D6 numeric wer", [DS["D6_syn_numeric_SYNTHETIC"]["wer"]["baseline"], round(DS["D6_syn_numeric_SYNTHETIC"]["wer"]["proposed"], 3)], [1.0, 0.779]),
    ("Synthetic written value-exact 0/87 both", "M8 D6 words value_exact", [DS["D6_syn_words_SYNTHETIC"]["value_exact"][k] for k in ("baseline", "proposed", "n")], [0, 0, 87]),
    ("Synthetic written CER 0.9225 -> 0.8274", "M8 D6 words cer", [DS["D6_syn_words_SYNTHETIC"]["cer"]["baseline"], DS["D6_syn_words_SYNTHETIC"]["cer"]["proposed"]], [0.9225, 0.8274]),
    ("GNHK words CER 0.296 -> 0.2521, exact 73 -> 78 /160", "M8 D1", [DS["D1_gnhk_words_genuine"]["cer"]["baseline"], DS["D1_gnhk_words_genuine"]["cer"]["proposed"], DS["D1_gnhk_words_genuine"]["exact"]["baseline"], DS["D1_gnhk_words_genuine"]["exact"]["proposed"], DS["D1_gnhk_words_genuine"]["n_eligible"]], [0.296, 0.2521, 73, 78, 160]),
    ("GNHK words McNemar 11/6, p = 0.332", "M8 STAT D1", [M8T["D1_gnhk_words_genuine"]["exact_mcnemar"][k] for k in ("improved", "regressed", "p_value")], [11, 6, 0.332]),
    ("CVL digits CER 0.1406 -> 0.1429, exact 97 -> 97 /210", "M8 D4", [DS["D4_cvl_numeric_genuine"]["cer"]["baseline"], DS["D4_cvl_numeric_genuine"]["cer"]["proposed"], DS["D4_cvl_numeric_genuine"]["exact"]["baseline"], DS["D4_cvl_numeric_genuine"]["exact"]["proposed"], DS["D4_cvl_numeric_genuine"]["n_eligible"]], [0.1406, 0.1429, 97, 97, 210]),
    ("GNHK numbers CER 0.4118 -> 0.3529, exact 27 -> 30 /43", "M8 D5 numeric", [DS["D5_gnhk_numeric_genuine"]["cer"]["baseline"], DS["D5_gnhk_numeric_genuine"]["cer"]["proposed"], DS["D5_gnhk_numeric_genuine"]["exact"]["baseline"], DS["D5_gnhk_numeric_genuine"]["exact"]["proposed"]], [0.4118, 0.3529, 27, 30]),
    ("GNHK number words CER 0.2421 -> 0.2211, exact 11 -> 12 /26, value 15 -> 16", "M8 D5 words", [DS["D5_gnhk_words_genuine"]["cer"]["baseline"], DS["D5_gnhk_words_genuine"]["cer"]["proposed"], DS["D5_gnhk_words_genuine"]["exact"]["baseline"], DS["D5_gnhk_words_genuine"]["exact"]["proposed"], DS["D5_gnhk_words_genuine"]["value_exact"]["baseline"], DS["D5_gnhk_words_genuine"]["value_exact"]["proposed"]], [0.2421, 0.2211, 11, 12, 15, 16]),
    ("All genuine (439): CER change -0.0153 [-0.0359, 0.0023]", "M8 STAT ALL_GENUINE", [M8T["ALL_GENUINE"]["n_items"], M8T["ALL_GENUINE"]["cer_delta"]] + M8T["ALL_GENUINE"]["cer_delta_ci95"], [439, -0.0153, -0.0359, 0.0023]),
    ("All genuine exact 19 improved / 10 regressed, p = 0.136", "M8 STAT ALL_GENUINE", [M8T["ALL_GENUINE"]["exact_mcnemar"][k] for k in ("improved", "regressed", "p_value")], [19, 10, 0.136]),
    ("GNHK pairs decisions accept/flag/review 11/13/28 -> 12/15/25", "M8 pairs gnhk", [[G[m]["decisions"][d] for d in ("accept", "flag", "review")] for m in ("baseline", "proposed")], [[11, 13, 28], [12, 15, 25]]),
    ("GNHK pairs decision coverage 46.15% -> 51.92%", "M8 pairs gnhk decision_coverage", [G["baseline"]["decision_coverage"], G["proposed"]["decision_coverage"]], [0.4615, 0.5192]),
    ("GNHK pairs incorrect acceptance 0 both", "M8 pairs gnhk", [G["baseline"]["incorrect_acceptance_rate"], G["proposed"]["incorrect_acceptance_rate"]], [0.0, 0.0]),
    ("GNHK pairs incorrect rejection 0.115 -> 0.077", "M8 pairs gnhk", [round(G["baseline"]["incorrect_rejection_rate"], 3), round(G["proposed"]["incorrect_rejection_rate"], 3)], [0.115, 0.077]),
    ("Synthetic labelled pairs 146, all review", "M8 pairs syn_all", [PR["syn_all_SYNTHETIC"]["proposed"]["n_eligible"], PR["syn_all_SYNTHETIC"]["proposed"]["review_rate"]], [146, 1.0]),
    ("Pairs correct automatic decisions 6 improved / 2 regressed, p = 0.289", "M8 STAT PAIRS", [M8T["PAIRS_correct_automatic_decision"][k] for k in ("n_labelled", "improved", "regressed", "p_value")], [198, 6, 2, 0.289]),
    ("Median latency 0.2509 -> 0.2936 s; p95 1.0404 -> 19.0139 s", "M8 headline", M8S["headline"]["latency_median_s"] + M8S["headline"]["latency_p95_s"], [0.2509, 0.2936, 1.0404, 19.0139]),
    ("ATHN: 5 inputs over 120 s, max 419.36 s", "M8 headline", [M8S["headline"]["proposed_inputs_over_120s"], M8S["headline"]["proposed_max_latency_s"]], [5, 419.36]),
    ("ATHN preprocessing median 1.3 ms", "M8 RUNTIME proposed_preprocess_overhead.median", M8R["proposed_preprocess_overhead"]["median"], 0.0013),
    ("ATHN config band 24-72, target 48, scale 0.5-4.0", "M8 proposed_config", [M8S["proposed_config"][k] for k in ("band_lo", "band_hi", "target", "min_scale", "max_scale")], [24, 72, 48, 0.5, 4.0]),
    ("E5 figures: n 40, top-1 8/17, rule 9/18, GT among 20 in 20, faithful 40", "e5_nbest_devA_numeric.json", [E5N[k] for k in ("n", "top1_exact", "top1_wrong", "rule_exact", "rule_wrong", "oracle_any_of_20_exact", "faithful")], [40, 8, 17, 9, 18, 20, 40]),
    ("E5 words (partial): n 10, nothing parsed", "e5_nbest_devA_written_partial.json", [E5W["n"], E5W["any_hypothesis_parsed"]], [10, 0]),
]

rows, bad = [], 0
for claim, src, found, want in CLAIMS:
    ok = found == want
    bad += not ok
    rows.append(f"| {claim} | `{src}` | {found} | {'OK' if ok else 'MISMATCH'} |")
    print(("OK      " if ok else "MISMATCH"), claim, "| found", found)
md = ["# Claims verification", "", "Generated by `verify_claims.py` from the frozen artifacts (read-only). "
      f"{len(CLAIMS) - bad}/{len(CLAIMS)} claims match.", "", "| Claim used in the documents | Artifact field | Value in artifact | Check |",
      "|---|---|---|---|", *rows, ""]
(HERE / "CLAIMS_VERIFICATION.md").write_text("\n".join(md), encoding="utf-8")
print(f"{len(CLAIMS) - bad}/{len(CLAIMS)} match")
sys.exit(1 if bad else 0)
