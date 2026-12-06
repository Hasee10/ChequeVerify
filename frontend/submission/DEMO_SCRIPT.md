# Live demonstration script

Site: https://cheque-verify-beta.vercel.app (frontend on Vercel, frozen backend on the Azure VM
`chequeverify-api.indiasouthcentral.cloudapp.azure.com`). Every result in the demo is a **fresh model call**. The
"previously observed" column is what the same input gave in recorded runs (`frontend/samples/live_results.json`,
30 Nov 2026); say "we expect", never "it will". If a live result differs, show it as it is.

All inputs are in `frontend/samples/presentation/` (paths below are relative to it). They were selected **after** seeing
results, to illustrate behaviour; they are not evaluation evidence. Synthetic means font-rendered, not handwriting.

## Re-verified on the live site, 6 Dec 2026 (fresh inference, Azure backend)
Steps 1–6 and 8 gave exactly the "previously observed" results below at 09:58–10:01 local; steps 1, 3 and 4 again
at 10:19 on the final deployment (commit e19bff3). Step 7: two boxes were suggested (the comparison itself was not
re-run). Step 9: the thin-box refusal was verified on a 1600 px photo, not on the step-7 cheque (on a 512 px cheque a
box can be too thin only if drawn very flat). Step 10 was not re-run on 6 Dec (recorded 30 Nov). Evidence:
`frontend/.demo-data/rr/browser-prod/` (git-ignored). Previously verified is not a promise: say "we expect".

## Before the session (10 min)
1. Open the site. The status chip must show the model as ready. If not: open
   `https://chequeverify-api.indiasouthcentral.cloudapp.azure.com/health`; `"model_loaded": true` is required. If the VM is
   deallocated, start it in the Azure portal and wait about 2 minutes.
2. Run one figures crop once to warm the model (first call after a restart is slower).
3. Keep this folder open in a file browser for uploads. Laptop on mains power.
4. Fallback if the network fails: the Benchmark page shows the saved M8 results (labelled as saved), and the local
   backend can be started with `.venv\Scripts\python.exe -X utf8 -m uvicorn backend.app:app --host 127.0.0.1 --port 8000`.

## Running order (about 6 minutes)
| # | Page and steps | Input | Ground truth | Previously observed | What to say |
|---|---|---|---|---|---|
| 1 | Amount recognition → Upload a crop → Figures → Compare both | `01_numeric_success_CVL_136075.png` | 136075 | both methods 136075 → 136075.00 | Genuine handwritten digits (CVL); the frozen model reads them. |
| 2 | Amount recognition → Words → Compare both | `03_written_success_GNHK_two.png` | two | both 'two' → 2.00 | A written amount; the strict words grammar converts it. This crop was in our test set. |
| 3 | Amount recognition → Figures → Compare both | `04_baseline_vs_ATHN_SYN_9453.png` | 9453 | Baseline 'cass' (not parsed); ATHN 9453 → 9453.00 | **The contribution.** ATHN estimates the text at 15 px and scales the crop 3.12× (94×23 → 293×72 px) before the unchanged model. Synthetic. Locked-test result: 0/77 → 17/77. |
| 4 | Cheque verification → Two field crops → Baseline → Compare amounts | `07_matching_pair_10_Ten/` | 10 / Ten | accept | Values agree. `accept` means the two readings are equal, nothing about authenticity. |
| 5 | Same, other pair | `08_mismatching_pair_4_two/` | 4 / two | flag | Values differ, so the cheque is flagged for a person. |
| 6 | Same, other pair | `09_review_pair_2_fus/` | 2 / two | review (words read 'fus') | When a value cannot be parsed the system never guesses; it asks for human review. |
| 7 | Cheque verification → Full cheque | `06_full_cheque_review_SYN_9453.jpg` | 9453 / Nine Thousand… | boxes suggested; review | Field boxes are suggested and can be redrawn; crop previews show exactly what the model sees. Written lines on synthetic cheques are never read correctly → review (known limitation). |
| 8 | Cheque verification → Full cheque, upload a single crop | `../written_amount_crops/SYNCHQ_00_98f26639_written.png` | — | warning: looks like a single field; no boxes | Input safeguard: a single field is not treated as a whole cheque; the user is sent to the right workflow. |
| 9 | On the cheque from step 7, draw a box less than 8 px tall | — | — | "too small" message, Compare disabled (the "too thin" variant was verified live on a wide photo) | Invalid crops are refused before inference; they used to crash the model's input transform with HTTP 500. |
| 10 | Amount recognition → Figures → Compare both | `10_wrong_reading_CVL_120398.png` | 120398 | Baseline 100398, ATHN 20998 | Honest failure: genuine digits can still be misread, and ATHN is not better everywhere. |

Optional if time allows: Benchmark page (saved M8 charts: synthetic figures improve, genuine change not significant),
session export (JSON of the session's live results), Pip assistant ("What does accept mean?").

## What not to say
- Not "the cheque is genuine/valid", "fraud detected", "signature verified".
- Not "confidence"; the beam score is an uncalibrated log-probability.
- Not "ATHN improves handwriting recognition" without qualification: on genuine handwriting the change is small and
  not statistically significant (all genuine, McNemar p = 0.136), which does not prove the methods equivalent either.
- Not "the model reads written amounts on cheques": synthetic written amounts are 0/87 for both methods.
- The optional amount-word segmentation is **not** in the public site (compiled out); do not demo it as a feature.

## Timing risks
- Long written lines in ATHN mode can be slow (M8: 5 of 89 enlarged synthetic written lines took over 120 s). Use the
  inputs above; do not upload a long written line in ATHN mode live.
- The Azure VM has 2 vCPUs; one request at a time keeps latency predictable.
