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
| 4 | Presentation (.pptx), **official** | `D:\CV_proj\submission_package\ChequeVerify_Presentation_Final.pptx` (15 slides, 16:9) | About 9 min of slides plus a 4.5-min live demo; speaker notes on every slide (speaker, timing, what to say, disclosures, a likely question, transition); slide 14 is the demo, slide 15 has the recorded backup if the demo fails. Approved for release on 6 Dec 2026, subject to the team's visual check in PowerPoint. |
| — | Presentation companions (not for GCR unless asked) | `ChequeVerify_Presentation_Final.pdf`, `ChequeVerify_Slide_Previews\slide_01.png`…`slide_15.png` (1920×1080) and `ChequeVerify_Slide_Overview.png` in the same folder | LibreOffice renders of the official deck, for review and as a fallback if PowerPoint is unavailable. |
| — | Superseded deck (do not upload) | `ChequeVerify_Presentation.pptx` | The earlier deck, kept only as a backup. |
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
  ```
  The official deck has the names built in; see "Presentation build" below to rebuild it.
- [ ] Open the PDF and `ChequeVerify_Presentation_Final.pptx` once in PowerPoint on the presenting laptop (the deck
  was checked with LibreOffice renders, not PowerPoint; the font is Calibri throughout).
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
| Presentation (official) | `build_slide_assets.py`, then `build_slides_final.cjs`; see "Presentation build" below |
| Presentation (superseded) | `node frontend/submission/build_slides.cjs <OUT> --authors ...` (pptxgenjs) |
| Checks | `python scripts/guard.py --verify` (1,174 files match); `python frontend/submission/verify_claims.py` (40/40) |

### Presentation build
No model is loaded and no inference runs. Every image in the deck is a pixel copy of a tracked file, an ATHN output from
the frozen `scripts/athn.py` with `artifacts/M7/FROZEN_CONFIG.json`, or a recorded screenshot. A clean rebuild on
6 Dec 2026 matched the released deck: the images are pixel-identical, and the only differences are random section ids,
timestamps and build paths.
```
.venv/Scripts/python.exe -X utf8 frontend/submission/build_slide_assets.py D:/CV_proj/submission_package
NODE_PATH=D:/CV_proj/submission_package/_build/node/node_modules node frontend/submission/build_slides_final.cjs D:/CV_proj/submission_package --theme-script <pptx skill>/scripts/apply_theme.js
```
- **Python** (the project venv, `requirements-inference.txt`): `opencv-python-headless`, `pillow` and the frozen
  `scripts/athn.py`. Writes `<OUT>/_build/slide_assets/` (30 PNGs plus `assets.json`).
- **Node** (built and checked with v24.14) and `pptxgenjs` 3.12.0, installed outside the repository:
  `npm install --prefix D:/CV_proj/submission_package/_build/node pptxgenjs@3.12.0`.
- **Theme:** `apply_theme.js` from the Anthropic PPTX skill (external, not in the repository). It writes the deck's
  colour theme. Without `--theme-script`, scheme colours fall back to the Office default palette.
- **Tracked inputs:**
  - `frontend/samples/presentation/` (specimen cheque, demo pairs, ATHN cases);
  - `data/public/gnhk/subset/GNHK_eng_EU_243_w017.png`;
  - `data/benchmarks/cvl_numeric/CVL_135579_0002_10.png`;
  - `data/benchmarks/syn_cheques/SYN_0000_num.png` and `SYN_0001_words.png`;
  - `artifacts/M6/figures/examples_largest_paired_errors.png` and `artifacts/M6/CLEAN_FAILURE_ANALYSIS.json`;
  - `artifacts/M7/FROZEN_CONFIG.json`.
- **Untracked input:** six screenshots of the production site recorded on 6 Dec 2026 in
  `frontend/.demo-data/rr/browser-prod/` (git-ignored; about 1 MB): `0_dashboard.png`, `5_mismatch.png`,
  `6_review.png`, `7_full_cheque_boxes.png`, `final_2_athn.png` and `final_3_match.png`. Slide 13 needs them;
  pass `--shots DIR` if they are elsewhere. Without them, `build_slides_final.cjs` stops with an error.
- **Rendering for QA** (optional): LibreOffice (`soffice --headless --convert-to pdf`), then `pypdfium2` at scale 2
  for the 1920×1080 previews.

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
3. The official deck was checked with LibreOffice renders, slide by slide at full resolution, not in PowerPoint
   itself; line breaks can differ slightly in PowerPoint. Aptos is not installed on the build machine, so the deck
   uses Calibri.
4. The report is set in Times New Roman (TeX Gyre Termes, used by the reference layout, is not installed) and printed
   by Chrome rather than LaTeX; the frozen figures keep their original font sizes, so some small labels (Figures 2 and
   6 in particular) are hard to read in print. An earlier build of the PDF was silently scaled to 84% by Chrome (body
   about 8.4 pt, 8 pages); the submitted PDF is true 10 pt and 11 pages.
5. The DOCX was checked in LibreOffice, not Microsoft Word: page breaks can fall slightly differently in Word, and
   LibreOffice shows the 𝒦 in Eq. 2 as a plain italic K rather than a script K. Some pages end with a gap where the
   next wide figure does not fit, as in LaTeX.
