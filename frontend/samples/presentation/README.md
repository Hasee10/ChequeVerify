# Recommended presentation cases

These are **selected demonstration cases**, chosen after seeing the live results recorded in
`../live_results.json` (30 Nov 2026, frozen backend, LoGo-HTR checkpoint). They show what the
application does, including failures. They are **not** unbiased evaluation evidence, and none of them is a
real cheque.

| file | how to run it in the website | ground truth | data | used in our experiments? | observed result |
|---|---|---|---|---|---|
| `01_numeric_success_CVL_136075.png` | Amount recognition · Upload a crop · Figures · Compare both | 136075 | genuine | no | Both methods read 136075 → 136075.00 (correct). |
| `02_numeric_success_GNHK_250.png` | Amount recognition · Figures · Compare both | 250 | genuine | page used (test) | Both read 250 → 250.00 (correct). |
| `03_written_success_GNHK_two.png` | Amount recognition · Words · Compare both | two | genuine | same crop used (test) | Both read 'two' → 2.00 (correct). This exact crop was used in our evaluation. |
| `04_baseline_vs_ATHN_SYN_9453.png` | Amount recognition · Figures · Compare both | 9453 | synthetic | no | Baseline 'cass' (not parsed) vs ATHN '9453' → 9453.00 (correct). Synthetic. |
| `05_baseline_vs_ATHN_SYN_5659.png` | Amount recognition · Figures · Compare both | 5659 | synthetic | no | Baseline 'can' vs ATHN '5659' (correct). Synthetic. |
| `06_full_cheque_review_SYN_9453.jpg` | Cheque verification · Full cheque · draw both boxes · Baseline | 9453 | Nine Thousand Four Hundred and Fi | synthetic | no | Synthetic cheque. Words are never read correctly on synthetic cheques, so the decision is human review. |
| `10_wrong_reading_CVL_120398.png` | Amount recognition · Figures · Compare both | 120398 | genuine | no | Failure: expected 120398; baseline '100398', ATHN '20998'. |
| `11_unreadable_synthetic_words.png` | Amount recognition · Words · Baseline | One Thousand Two Hundred and Twenty One | synthetic | no | Failure: expected 1221; read 'cominusinge' (not parsed). |
| `12_wrong_region_blank.png` | Amount recognition · Figures · Baseline | (no amount: blank region) | synthetic | no | Wrong region: read 'and' (not parsed) → nothing to compare. |
| `07_matching_pair_10_Ten/` | Cheque verification · Two field crops · Baseline | 10 / TEn | genuine | used in our test evaluation | Amounts agree (10 = Ten), correct. |
| `08_mismatching_pair_4_two/` | Cheque verification · Two field crops · Baseline | 4 / two | genuine | used in our test evaluation | Amounts differ (4 ≠ two), correct. |
| `09_review_pair_2_fus/` | Cheque verification · Two field crops · Baseline | 2 / two | genuine | used in our test evaluation | Human review: words read 'fus' (not parsed). |
| `13_wrong_decision_pair_2_two/` | Cheque verification · Two field crops · Baseline | 2 / two | genuine | used in our test evaluation | Failure: a matching 2 / two pair was flagged as different because the '2' was read as '7'. |

Full-cheque boxes for `06_full_cheque_review_SYN_9453.jpg` (512 x 256 px): figures about x 400-494, y 93-116;
words about x 82-358, y 68-100. Keep each box tight: a few extra pixels change what the model reads.
