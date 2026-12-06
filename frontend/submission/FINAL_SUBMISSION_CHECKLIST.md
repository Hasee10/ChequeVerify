# Final submission checklist (6 Dec 2026)

Tick each item yourselves before uploading. Items marked **team** cannot be done or checked from the repository.
Course portal: GCR. Formats required by the guidelines: code as .zip or GitHub link, dataset as files or link
(including the stress-test split), report as .pdf, presentation as .pptx. The guidelines say submissions close 3 days
after each due date (report due 3 Dec), with late penalties.

## Code (GitHub link or .zip)
- [ ] Final commit pushed to `origin/main` (after the team approves the FINAL-03 changes).
- [ ] `python scripts/guard.py --verify` prints `all 1174 frozen files match` on the submitted commit.
- [ ] A fresh clone runs `py -3.11 scripts/setup_env.py` to `SETUP COMPLETE` (last verified for the backend in M10-A).
- [ ] The zip, if used, excludes `.venv`, `frontend/node_modules`, `frontend/dist*`, `.env` files and the checkpoint
      (the setup script downloads and hash-checks it).

## Dataset (files or link)
- [ ] Submit `data/` manifests and the M4 data description (`artifacts/M4_FINAL/`), plus the stress-test protocol and
      outputs (`artifacts/M6/`). Large public datasets: give the pinned sources from `THIRD_PARTY_NOTICES.md` instead
      of re-uploading them.
- [ ] State clearly: synthetic cheques are font-rendered (Hugging Face set); no real cheques or bank data were used.

## Report (.pdf) — team
- [ ] Sections required by the guidelines §3.4 (abstract … references) are present.
- [ ] Every number matches `FINAL_RECOGNITION_REPORT.md` §1 (traced to `artifacts/M8`). No re-rounding.
- [ ] Wording rules: ATHN is preprocessing, not fine-tuning; genuine-handwriting change not significant (and not shown
      equivalent); `accept` ≠ authentic; beam score ≠ confidence; synthetic ≠ genuine.
- [ ] LoGo-HTR is cited (Mitra, Mondal, Jawahar, WACV 2026), and GNHK, CVL and the synthetic set are cited.
- [ ] No paragraph copied from the paper; AI assistance disclosed as in `THIRD_PARTY_NOTICES.md`.
- [ ] Optional FINAL-03 material, if mentioned, is reported as separate and unevaluated (segmentation BLOCKED on data;
      n-best check negative on dev). Do not add it to the ATHN results.

## Presentation (.pptx) and live demo — team
- [ ] 10–15 minutes: problem, baseline, limitations, ATHN, results, live demo, insights (§3.5).
- [ ] Rehearse `DEMO_SCRIPT.md` on the live site once on the day; Azure VM running and `/health` shows `model_loaded: true`.
- [ ] Each speaker can answer the questions in `VIVA_PREPARATION.md` §5 without notes.

## After the demo
- [ ] Deallocate the Azure VM (it bills about $0.10 per hour while running); the public site then shows the backend as
      unavailable and keeps the saved benchmark.
