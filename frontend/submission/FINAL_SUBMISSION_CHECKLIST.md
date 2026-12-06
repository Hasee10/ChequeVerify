# Final submission checklist (FINAL-05/06, 6 Dec 2026)

## Deadlines: written rule vs extension
- **Written guidelines** (`research/guidlines/`): code and dataset 2 Dec, report 3 Dec, presentation 4 Dec; late
  submissions are penalised and close 3 days after each due date.
- **Revised deadline:** the team reports that the instructor officially extended the deadline to **6 Dec 2026**. If
  so, uploading today is on time and no late penalty should be assumed. Confirm on GCR which deliverables the extension
  covers (in particular the presentation, originally a 4 Dec delivery).

## Upload to GCR (formats from guidelines §6)
| # | Deliverable | Upload exactly this | Notes |
|---|---|---|---|
| 1 | Code (.zip or GitHub link) | https://github.com/Hasee10/ChequeVerify | Baseline and ATHN in one engine (`mode=baseline` / `mode=proposed`); README has install, run and expected outputs. Make sure the repository is visible to the instructor. |
| 2 | Dataset (files or link, incl. stress-test split) | `D:\CV_proj\submission_package\ChequeVerify_dataset.zip` (118.0 MB) | 4,572 files: four evaluation sets, demo sheets, manifests, 3,675 stress-test images with manifest, M4/M6 evaluation design, generator, `README.md`, `CHECKSUMS.sha256`. SHA-256 `64968b6d039571cb4502a9f5af9c1d1e9a0e62ac1781adbcdf8ea56a3af61e9d`. |
| 3 | Report (.pdf) | `D:\CV_proj\submission_package\ChequeVerify_Report.pdf` (11 pages, US Letter, two-column paper, 10 pt) | All §3.4 sections in the guideline order, 11 figures, 6 tables, 5 equations, 17 references, page numbers; authors on the first page. |
| — | Report, editable (not for GCR unless asked) | `ChequeVerify_Report.docx` (11 pages in LibreOffice) and `ChequeVerify_Report_editable.zip` (DOCX, PDF, `REPORT.md`, the 11 figures, README) in the same folder | For the team to edit. Same text, figures, tables, equations (native Word equations), citations and numbers as the PDF. |
| 4 | Presentation (.pptx) | `D:\CV_proj\submission_package\ChequeVerify_Presentation.pptx` (15 slides) | About 9 min of slides plus a 5-min live demo; speaker notes on every slide; slide 15 is a backup if the demo fails. |
| — | Live system (for the demo; optional link) | https://cheque-verify-beta.vercel.app | Backend health checked 6 Dec: `"model_loaded": true`. |

Do **not** upload `_build/`, `stress_test_split/` or the unzipped `ChequeVerify_dataset/` folder: they are build
intermediates or already inside the zip. Edits made in the DOCX do not flow back to the PDF: if the text changes,
change `REPORT.md` and rebuild both.

## Before uploading
- [x] Team names and roll numbers (confirmed by the team, 6 Dec 2026) are on the report's first page and slide 1:
  Haseeb Arshad (i232578), Ali Waseem (i232630), Abdullah Butt (i232585). To rebuild both:
  ```
  python frontend/submission/build_report_pdf.py D:/CV_proj/submission_package --authors "Haseeb Arshad (i232578), Ali Waseem (i232630), Abdullah Butt (i232585)"
  python frontend/submission/build_report_docx.py D:/CV_proj/submission_package --authors "Haseeb Arshad (i232578), Ali Waseem (i232630), Abdullah Butt (i232585)"
  NODE_PATH=D:/CV_proj/submission_package/_build/node/node_modules node frontend/submission/build_slides.cjs D:/CV_proj/submission_package --authors "Haseeb Arshad (i232578), Ali Waseem (i232630), Abdullah Butt (i232585)" --theme-script <pptx skill>/scripts/apply_theme.js
  ```
- [ ] Open the PDF and the PPTX once on the presenting laptop (the deck was checked without PowerPoint on the build
  machine; fonts are Cambria and Calibri).
- [ ] Every team member reads the report once; it is AI-assisted (disclosed in Appendix A) and each member must be
  able to defend every statement.

## Presentation day
- [ ] Start the Azure VM if deallocated; check `/health` shows `"model_loaded": true`; warm up with one figures crop.
- [ ] Demo inputs and order: `presenter_kit/DEMO_SCRIPT.md` with `presenter_kit/demo_inputs/`.
- [ ] Viva answers: `presenter_kit/VIVA_PREPARATION.md`; number checks: `presenter_kit/CLAIMS_VERIFICATION.md`.
- [ ] Afterwards deallocate the VM.

## How the files were made (reproducible, no model inference)
| Output | Command |
|---|---|
| Stress-test images | `.venv/Scripts/python.exe -X utf8 -I frontend/submission/build_stress_images.py <OUT>/stress_test_split` |
| Dataset zip | `python frontend/submission/build_dataset_package.py <OUT>` |
| Report and slide figures | `python frontend/submission/build_report_figures.py <OUT>/_build/figures` |
| Report PDF | `python frontend/submission/build_report_pdf.py <OUT> --authors ...` (source `REPORT.md`; two-column layout printed by headless Chrome; refuses a PDF that Chrome scaled down) |
| Report DOCX | `python frontend/submission/build_report_docx.py <OUT> --authors ...` (python-docx, from the HTML the PDF step writes to `<OUT>/_build/report.html`; checked by rendering with LibreOffice) |
| Presentation | `node frontend/submission/build_slides.cjs <OUT> --authors ...` (pptxgenjs) |
| Checks | `python scripts/guard.py --verify` (1,174 files match); `python frontend/submission/verify_claims.py` (40/40) |

## Statements to keep exact
ATHN is training-free preprocessing (no architecture change, no fine-tuning); the genuine-handwriting change is not
significant and not shown equivalent; `accept` is not authenticity; the beam score is not a confidence; synthetic
results are synthetic; not all misclassification errors are resolved; the decoder-alternative experiment was rejected
and stopped early.

## Known gaps (state openly if asked)
1. The only significant gain is on synthetic figures; no genuine handwritten cheques were evaluated; written amounts on
   synthetic cheques remain unreadable (0/87).
2. 126 of the 3,675 regenerated stress images (all blur) are not byte-identical to the images evaluated in M6 (same
   generator, parameters and seeds; likely CPU floating-point differences). They are marked in the dataset manifest;
   the reported results use the original images.
3. The deck was QA'd with a font-metric preview, not PowerPoint itself.
4. The report is set in Times New Roman (TeX Gyre Termes, used by the reference layout, is not installed) and printed
   by Chrome rather than LaTeX; the frozen figures keep their original font sizes, so some small labels (Figures 2 and
   6 in particular) are hard to read in print. An earlier build of the PDF was silently scaled to 84% by Chrome (body
   about 8.4 pt, 8 pages); the submitted PDF is true 10 pt and 11 pages.
5. The DOCX was checked in LibreOffice, not Microsoft Word: page breaks can fall slightly differently in Word, and
   LibreOffice shows the 𝒦 in Eq. 2 as a plain italic K rather than a script K. Some pages end with a gap where the
   next wide figure does not fit, as in LaTeX.
