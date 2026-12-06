# Final submission checklist (FINAL-04, 6 Dec 2026)

## What the guidelines require (verified against `research/guidlines/guidelines.md`; the PDF is authoritative)
| Deliverable | Required format (§6) | Content required | Due |
|---|---|---|---|
| Code | .zip or GitHub link | source with baseline vs improved clearly separated; training/evaluation/inference scripts; configs and weights (if applicable); README with install, how to run both systems, expected outputs incl. failure cases (§3.3) | 2 Dec |
| Dataset | files or download link, **including the failure-case / stress-test split** | data plus a brief document: sources, size and format, preprocessing, curated edge cases, ethics (§3.2) | 2 Dec |
| Report | **.pdf** | Abstract; Introduction & Problem Definition; Literature Review; Baseline Methodology & System Architecture; Dataset Description; Failure Analysis; Proposed Solution; Implementation Details; Experiments, Comparative Evaluation & Results (with ablations); Discussion, Trade-offs & Limitations; Conclusion & Future Work; References (§3.4) | 3 Dec |
| Presentation | **.pptx**, 10–15 min talk | problem and baseline; limitations; modifications; baseline vs improved results; live demo of previously failing cases; insights (§3.5) | 4 Dec |
| Upload | GCR portal | late submissions penalised; submissions close 3 days after the due date | — |

**Naming conventions:** the guidelines specify none. Use a clear, consistent name, e.g.
`ChequeVerify_<group>_Report.pdf`, `ChequeVerify_<group>_Presentation.pptx`, `ChequeVerify_dataset.zip`.

## Materials prepared (all in `frontend/submission/` unless stated)
| File | Use |
|---|---|
| `REPORT_DRAFT.md` | full report draft with the §3.4 sections; convert to PDF after the team's revision |
| `SLIDES_CONTENT.md` | 13 slides with figure paths and speaker notes |
| `DEMO_SCRIPT.md` | live demo order, exact sample paths, verified outcomes |
| `VIVA_PREPARATION.md` | answers to likely questions |
| `FINAL_RECOGNITION_REPORT.md` | traced research numbers and the post-research reliability work |
| `PROFESSOR_REQUIREMENTS_MATRIX.md` | requirement → evidence map |
| `FINAL_SUBMISSION_AUDIT.md` | technical state at e19bff3 |
| `CLAIMS_VERIFICATION.md` + `verify_claims.py` | 40/40 numbers checked against the frozen artifacts |
| `DATASET_README.md` + `build_dataset_package.py` | dataset document and the reproducible package builder |
| `D:\CV_proj\submission_package\ChequeVerify_dataset.zip` (outside Git, 15.3 MB) | dataset deliverable: 896 files, checksums inside |

## Steps for the team (in order)
### Code
- [ ] Approve and push the FINAL-04 commit (documents only); the GitHub link is the code deliverable.
- [ ] Confirm the link opens for the instructor (repository visibility).
- [ ] If a .zip is required instead: zip the repository **without** `.venv`, `frontend/node_modules`, `frontend/dist*`,
      `frontend/.demo-data`, `.env*` and the checkpoint (the setup script downloads it).

### Dataset
- [ ] Upload `ChequeVerify_dataset.zip`. It contains the four evaluation sets, the demo sheets, the manifests, the
      M4 data-integrity evidence, the M6 stress protocol, generator and results, and `README.md`.
- [ ] It deliberately excludes team handwriting, the GNHK download cache, weights and credentials.

### Report (.pdf)
- [ ] Revise `REPORT_DRAFT.md` in your own words; fill in names, group and links; check each reference against its
      source and add any cited work not listed.
- [ ] Insert figures from `artifacts/M6/figures/` and `artifacts/M8/figures/` with captions.
- [ ] Keep these statements exactly: ATHN is training-free preprocessing (no architecture change, no fine-tuning);
      genuine-handwriting change not significant and not shown equivalent; `accept` is not authenticity; beam score is
      not confidence; synthetic results are synthetic; not all misclassification errors are resolved; the
      decoder-alternative experiment was rejected and stopped early.
- [ ] Run `python frontend/submission/verify_claims.py` after any number change: it must print `40/40 match`.
- [ ] Disclose AI assistance as in `THIRD_PARTY_NOTICES.md`.

### Presentation (.pptx) and demo
- [ ] Build slides from `SLIDES_CONTENT.md`; 10–15 minutes including the demo.
- [ ] Before presenting: start the Azure VM if deallocated, check `/health` shows `"model_loaded": true`, warm up with
      one figures crop, rehearse `DEMO_SCRIPT.md` once.
- [ ] Each team member can answer `VIVA_PREPARATION.md` without notes.

### After the demo
- [ ] Deallocate the Azure VM (about $0.10 per hour while running).

## Requirements not fully satisfied (state openly if asked)
1. Report PDF and slides are not yet produced (drafts only).
2. Improvement on genuine handwriting is not statistically significant; the clear gain is on synthetic figures.
3. No genuine handwritten cheques were evaluated; written amounts on synthetic cheques remain unreadable (0/87).
4. The stress-test variants are delivered as a deterministic generator plus results, not as 3,675 image files.
5. The deadlines in the guidelines (2–4 Dec) have passed; the late-submission rule applies.
