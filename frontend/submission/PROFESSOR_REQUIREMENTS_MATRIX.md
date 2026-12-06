# Professor requirements matrix

Source of the requirements: `research/guidlines/guidelines.md`, a transcription of the course PDF (the PDF is authoritative;
both are in the private handover archive). Each row names the evidence in this repository. States: VERIFIED (evidence
exists and was checked on 6 Dec 2026), PARTIAL, BLOCKED, NOT STARTED.

Approved scope: reading the handwritten amount in figures and the amount in words with the frozen LoGo-HTR model, and
reporting whether the two values agree. The project does **not** verify signatures, detect forgery or fraud, or
authenticate cheques. `accept` means only that the two recognised amounts are equal.

## Section 2: system requirements
| Requirement | Evidence | State |
|---|---|---|
| Implement the selected paper's core method as a reproducible baseline | LoGo-HTR (Mitra, Mondal, Jawahar, WACV 2026), upstream commit 9eaea5fe pinned in `third_party/LoGoHTR`, checkpoint `25db3a51…` checked by `scripts/setup_env.py`; `artifacts/M3_A/SUMMARY.json` (strict load 673/673 keys, 6,385,537 parameters) | VERIFIED |
| End-to-end pipeline: data → preprocessing → inference → evaluation → deployment/demo | Data `data/` with frozen manifests (`artifacts/M4_FINAL`); preprocessing `scripts/athn.py`; inference `backend/engine.py`; evaluation `artifacts/M5_DEV`–`M8`; deployment: FastAPI backend on an Azure VM behind nginx and a Vercel frontend (`frontend/deployment/azure/`) | VERIFIED |
| Training stage | Not applicable by design: the project is training-free (frozen checkpoint, no fine-tuning). The guideline's arrow reads "model training/inference"; inference is the stage used | VERIFIED (scope statement) |
| Documented dataset with challenging / stress-test samples | 872 validated entries in four sets (`artifacts/M4_FINAL/SUMMARY.json`); 3,675 paired stress variants and 302 diagnostic inputs (`artifacts/M6`) | VERIFIED |
| Systematic limitation exploration (illumination, noise, resolution, domain shift…) | `artifacts/M6/FAILURE_ANALYSIS.md`: contrast, blur, noise, scale, rule lines, segmentation; root cause for synthetic figures = text height (~14 px vs ~45 px genuine) | VERIFIED |
| Propose, justify and implement an improvement | ATHN, a training-free preprocessing step (`artifacts/M7/METHOD_DESCRIPTION.md`, config P1-A frozen in commit f836129 before the test run) | VERIFIED |
| Quantitative and qualitative comparison on standard and challenging sets | `artifacts/M8/FINAL_EVALUATION_REPORT.md`: locked test, 621 entries, baseline vs ATHN, bootstrap CIs, McNemar, figures | VERIFIED |
| Live demo showing improved behaviour on previously failing cases | Public site https://cheque-verify-beta.vercel.app with live inference on the Azure backend; failing-then-fixed cases `frontend/samples/presentation/04_*`, `05_*` (synthetic figures, baseline unparsed → ATHN correct); script `DEMO_SCRIPT.md` | VERIFIED (site); demo delivery is the team's |
| Documented for reproducibility | `README.md`, `HANDOVER.md`, `SETUP_GUIDE.md`, `scripts/setup_env.py` (ends with `SETUP COMPLETE`), `scripts/guard.py` (1,174 frozen SHA-256 values) | VERIFIED |

## Section 3: deliverables
| Deliverable | Evidence | State |
|---|---|---|
| 3.2 Dataset + description (sources, size, format, preprocessing, edge cases, ethics) | `data/`, `artifacts/M4_FINAL/` manifests and summary; licences in `THIRD_PARTY_NOTICES.md`; ethics: public datasets (GNHK CC-BY-4.0, CVL, Hugging Face synthetic cheques) and 9 photos handwritten by the student team (M3-B); no real cheques or bank data | VERIFIED in the repository. Whether the dataset package was uploaded to GCR is not visible here |
| 3.3 Source code, baseline vs improved clearly separated | Baseline = `mode=baseline` (identity preprocessing); improved = `mode=proposed` (ATHN). Same engine, one switch; both reproducible from `scripts/run_baseline.py` and the M8 commands (`artifacts/M8/COMMANDS.md`) | VERIFIED |
| 3.3 Evaluation scripts comparing baseline vs improved on standard and failure sets | `artifacts/M8/COMMANDS.md`, `scripts/` (frozen) | VERIFIED |
| 3.3 Config files and weights | `artifacts/M7/FROZEN_CONFIG.json`; checkpoint fetched and hash-checked by `scripts/setup_env.py` | VERIFIED |
| 3.3 README with install, how to run both systems, expected outputs incl. failures | `README.md`, `SETUP_GUIDE.md`, `DEMO_GUIDE.md`, `frontend/samples/presentation/README.md` | VERIFIED |
| 3.4 Report (.pdf) with the listed sections | No report file is in the repository. `FINAL_RECOGNITION_REPORT.md` and `VIVA_PREPARATION.md` give checked numbers and wording the team can use | BLOCKED here: the team owns the report |
| 3.5 Presentation (.pptx), 10–15 min | No .pptx in the repository. `DEMO_SCRIPT.md` gives the live part | BLOCKED here: the team owns the slides |

## Section 4: evaluation criteria (what an examiner will look for)
| Criterion | Where the answer is |
|---|---|
| Baseline + end-to-end design | `HANDOVER.md`, `backend/`, `frontend/` |
| Systematic failure exploration | `artifacts/M6/FAILURE_ANALYSIS.md` |
| Technical solution to the identified limitation | `artifacts/M7/METHOD_DESCRIPTION.md` |
| Verified improvement on standard and challenging cases | `artifacts/M8/FINAL_EVALUATION_REPORT.md` (honest: significant on synthetic figures only) |
| Code quality, baseline/improved modularity, reproducibility | one engine, two modes; frozen-file guard; backend unit + integration + M4-audit 54/54, frontend 123/123 (6 Dec) |
| Ability to defend design choices | `VIVA_PREPARATION.md` |

## Section 5: academic integrity
- No fabricated, cherry-picked or manipulated results: the locked test split was run once (M8); every number in these
  documents is traced to a frozen artifact in `FINAL_RECOGNITION_REPORT.md`.
- Demonstration cases in `frontend/samples/presentation/` were chosen after seeing results; their README says so and
  they are not presented as evaluation evidence.
- AI assistance is permitted by the instructor (decision log, 26 Nov 2026) and disclosed in `THIRD_PARTY_NOTICES.md`.
  The team must be able to explain and defend all of it; paper text must not be pasted into the report as student writing.
