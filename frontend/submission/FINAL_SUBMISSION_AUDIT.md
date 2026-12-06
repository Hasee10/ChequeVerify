# Final submission audit (FINAL-03, 6 Dec 2026)

States: VERIFIED, PARTIAL, BLOCKED, NOT STARTED. "Verified" means checked on 6 Dec 2026 with the evidence named.
No training, fine-tuning or weight change of any kind took place. No frozen file, research number, acceptance
threshold or production backend setting was changed.

## 1. Repository state
| Item | Evidence | State |
|---|---|---|
| Local `main` = `origin/main` + uncommitted FINAL-03 work | teammate commit `1840466` (CI title; changes only `openapi.json` line endings, and the new blob matches the frozen SHA-256) fast-forwarded; FINAL-03 changes uncommitted, awaiting approval | VERIFIED |
| Frozen-file guard | `scripts/guard.py --verify`: all 1174 frozen files match | VERIFIED |
| `openapi.json` shows as modified in `git status` | artefact of `1840466` storing CRLF while `.gitattributes` asks for LF; the file on disk is the frozen one. Do not stage it (the guard would refuse anyway) | Known, harmless |
| `ChequeVerify_final_reliability.patch` | not found locally; the fixes were implemented directly | N/A |

## 2. Changes in FINAL-03 (all under `frontend/` or permitted status lines)
| File | Why |
|---|---|
| `src/lib/amountWords.ts`, `src/components/results/ResultDetails.tsx` | integer-cent comparison (`decimalToCents`) replaces `Number(x) * 100`; segmentation keeps the raw letters' case |
| `experiments/recognition_reliability/amountseg.py` | Python twin of the case fix |
| `experiments/recognition_reliability/evalcore.py` (new), `evaluate_genuine.py` | protocol, coverage, pair, duplicate, writer-split, money, failure and overwrite fixes; full metrics |
| `experiments/recognition_reliability/test_evalcore.py` (new) | 19 regression tests for the harness |
| `tests/recognition-reliability.test.ts`, `tests/fixtures/amount_words_fixture.json` | cents tests, single-digit/two-line crop tests, case-preserving segmentation (fixture regenerated from the frozen grammar) |
| `experiments/recognition_reliability/nbest.py` (new), `results/e5_*.json` | bounded A3 experiment and its results |
| `experiments/recognition_reliability/COLLECTION_GUIDE.md`, `RECOGNITION_RELIABILITY_AUDIT.md` | run commands and FINAL-03 status |
| `submission/*.md` (new) | the six submission documents |
| `README.md`, `PROJECT_TRACKER.md`, `ROADMAP.md`, `PROJECT_CONTEXT.md` | status lines only; no number changed |

## 3. Tests (6 Dec 2026)
| Suite | Result |
|---|---|
| Frontend (vitest, 18 files) | 123/123 pass |
| TypeScript type check + production build | pass |
| Evaluation harness (`test_evalcore.py`) | 19/19 pass |
| Backend unit + integration + M4 audit (`tests/`, real checkpoint) | 54/54 pass |
| Pip assistant (`frontend/assistant`, unittest) | 59/59 pass |
| Harness CLI end to end (3-crop smoke, dev) | predictions recorded once; rerun refused; `--predictions` rescoring works; final run without hashes refused |
| Frozen-file guard | 1174/1174 |

## 4. Production (https://cheque-verify-beta.vercel.app, Azure backend), fresh inference 6 Dec 2026, 09:58–10:01 local
Evidence: `frontend/.demo-data/rr/browser-prod/production_check*.json` and screenshots (git-ignored). Every API call
returned HTTP 200. The backend was not modified.
| # | Check | Observed | State |
|---|---|---|---|
| 1 | Numeric recognition | CVL 136075: both methods `136075` → 136075.00 | VERIFIED |
| 2 | Written recognition | GNHK `two` → 2.00 (both) | VERIFIED |
| 3 | Matching amounts | 10 / `Ten` → Amounts agree | VERIFIED |
| 4 | Mismatching amounts | 4 / `two` → Amounts differ | VERIFIED |
| 5 | Human review | 2 / `fus` → Needs human review, diagnosis shown | VERIFIED |
| 6 | Baseline vs ATHN | SYN 9453: Baseline `cass` (not parsed) → ATHN `9453`; SYN 5659 ATHN `5659` (scale 3.69, text height 13 px) | VERIFIED |
| 7 | Full-cheque field selection | synthetic cheque: 2 boxes suggested, crop previews with sizes | VERIFIED |
| 8 | Manual box correction | words box drawn by mouse; preview shows its exact size | VERIFIED |
| 9 | Single-field input | 290 × 30 crop: warning, 0 boxes, two redirect buttons | VERIFIED |
| 10 | Invalid crop rejection | 1504 × 12 box: "too thin" message, Compare disabled | VERIFIED |
| 11 | Benchmark | saved M8 values (e.g. synthetic figures CER 101.35% → 59.93%) | VERIFIED |
| 12 | Session export | `chequeverify-session.json` with the live result and ATHN metadata | VERIFIED |
| 13 | Pip | local-only mode: "Amounts agree only means the two recognised values are equal…" | VERIFIED |
| 14 | Backend unavailable | API host blocked in the browser: "Live requests are unavailable…", Run disabled | VERIFIED |
| 14b | Timeout | covered by backend slow-inference tests (504 at deadline, slot held) and frontend abort tests; not forced live | VERIFIED (tests) |
| — | Optional segmentation absent from production | no segmentation text in the bundle | VERIFIED |

## 5. Recognition work
| Item | State |
|---|---|
| A1 input classification, boxes, invalid crops, single digits | VERIFIED (no change needed beyond tests) |
| A2 segmentation correctness fixes | VERIFIED |
| A2/C independent genuine evaluation | BLOCKED: no new genuine samples collected |
| A3 n-best experiment | VERIFIED negative: stopped, stable pipeline kept |
| A4 multi-line wrapper | NOT STARTED by design: earlier dev evidence negative; no genuine multi-line data |
| Priority B harness and cents fixes | VERIFIED |

## 6. Academic readiness
| Item | State |
|---|---|
| Requirements matrix, recognition report, demo script, viva notes, checklist | VERIFIED (in `frontend/submission/`) |
| Research numbers traced to frozen artifacts | VERIFIED |
| Report PDF and slides | BLOCKED here: not in the repository (team-owned) |

## 7. Release recommendation
Keep the current production release (e0905b7 on Vercel, frozen backend on Azure) as the demo version: it passed every
live check above. FINAL-03 does not change production behaviour: the optional comparison and normalised text are compiled
out, and the production diagnosis uses only the segmentation status, which the case fix leaves unchanged. A redeploy
is therefore not needed for the demo; committing it is recommended for the record. Keep
segmentation disabled. Deallocate the Azure VM after the demo.
