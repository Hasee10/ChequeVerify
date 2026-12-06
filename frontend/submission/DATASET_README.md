# ChequeVerify dataset package

Dataset submission for the Computer Vision course project (guidelines §3.2). Built on 6 Dec 2026 by
`frontend/submission/build_dataset_package.py` from the frozen repository (data unchanged since the M4 freeze), with the
stress-test images from `frontend/submission/build_stress_images.py`; nothing in it was edited by hand. `CHECKSUMS.sha256` lists every file.

## 1. Sources and licences
| Set | Folder | Source | Licence | Genuine? |
|---|---|---|---|---|
| D1 GNHK words | `data/public/gnhk/subset/` | GNHK test split, Hugging Face mirror `staghado/GNHK-Dataset@eaa67d39` (Lee, Chung, Lee, ICDAR 2021) | CC-BY-4.0 | genuine handwriting |
| D5 GNHK numbers and number words | `data/benchmarks/gnhk_pairs/` | same GNHK pages | CC-BY-4.0 | genuine handwriting |
| D4 CVL digit strings | `data/benchmarks/cvl_numeric/` | CVL Digit Strings, Zenodo record 1492173 (`cvl-strings-train.zip`, md5 123167109ed2ef554913bd0a9f4d74ba) | CC-BY-NC-4.0 (non-commercial) | genuine handwriting |
| D6 synthetic cheque fields | `data/benchmarks/syn_cheques/` | Hugging Face `arunchincheti/cheques_data@cd990264`, test split | Apache-2.0 declared; template provenance undocumented | **synthetic, font-rendered** |
| Demo sheets | `data/demo/` | constructed composites of GNHK dev crops on a white page | CC-BY-4.0 (GNHK) | constructed, not cheques |

Not included, on purpose:
- photos handwritten by team members (`data/handwritten_examples/`, M3-B feasibility only; private handwriting);
- the raw GNHK download cache (273 MB; reproducible from the pinned mirror);
- SSL-HWD smoke samples and the collection templates (not part of the evaluation);
- model weights (the released LoGo-HTR checkpoint is downloaded and hash-checked by `scripts/setup_env.py`);
- credentials, environment files, dependencies and build output.

## 2. Size, format and splits
- 872 validated entries, 854 unique images (612 genuine, 260 synthetic). PNG crops, RGB; ground truth and metadata in
  each folder's `manifest.json` (JSON, UTF-8).
- Splits are fixed by source group (GNHK page, CVL writer, cheque) and frozen: **dev 251** (design and failure analysis
  only) and **test 621** (evaluated once, in M8).
- Per set (dev / test): D1 80 / 160, D4 90 / 210, D5 3 / 69, D6 78 / 182. 18 blank synthetic test fields are excluded
  from recognition metrics.
- Amount pairs (`data/benchmarks/amount_pairs.json`): 290 in total (119 match, 147 mismatch, 24 unresolved); on test,
  52 GNHK constructed pairs and 164 synthetic pairs (18 unresolved).
- Manifest SHA-256 values are recorded in `evaluation_design/M4_FINAL/SUMMARY.json` (`frozen_manifests_sha256`).

## 3. Preprocessing
- Crops are cut from the source annotations (GNHK word polygons; CVL string images as provided; synthetic field boxes
  fixed per template) and saved without enhancement.
- Ground-truth values are derived independently of the recognition parsers; blank fields are flagged, not scored.
- A duplicate audit (pixel hashes and ink overlap) of 227 candidate pairs found 0 true duplicates and no source image
  shared across splits (`data/benchmarks/duplicate_review.json`).
- At recognition time the baseline applies only the upstream transform; the improved method adds ATHN (see the report).

## 4. Stress-test (failure-case) split — `data/stress_test_split/`
- 3,675 PNG images: paired corruptions of the 245 recognition-eligible dev entries (contrast, illumination, blur,
  noise, low resolution; three severities each). `manifest.json` lists parent, corruption, level, parameter, seed,
  ground truth and SHA-256 for every image.
- Regenerated on 6 Dec 2026 with the frozen generator unchanged (`evaluation_design/stress/stress_corrupt.py`; seed
  `sha256("{sample_id}|{corruption}|{level}|20261126")[:8]`) by `frontend/submission/build_stress_images.py`. No model
  was run.
- **3,549 of 3,675 images are byte-identical** to the images the baseline was evaluated on in M6 (checked against the
  `input_sha256` recorded in `evaluation_design/M6/STRESS_RESULTS.json`). The other **126 are all blur variants**: same
  generator, parameters and seeds, but their bytes differ from the evaluated ones. OpenCV is the pinned version
  (5.1.0); disabling its optimisations and threading did not change this, so a CPU-dependent floating-point
  difference in the Gaussian filter is the likely cause (not confirmed). Each affected image is marked
  `"matches_m6_evaluated_image": false` in the manifest. The M6 results were computed on the original images.
- The protocol, commands, per-variant predictions and metrics are in `evaluation_design/M6/`. The 302 diagnostic
  inputs are described there and are not included as images.

## 5. Edge cases curated to expose baseline limitations
- Small, font-rendered synthetic amounts (text about 14 px tall), the failure ATHN targets.
- Multi-word written amounts on synthetic cheques (all fail; documented limitation).
- Genuine digit strings with repeated digits and grouping commas (CVL), amount words in the wild (GNHK).
- Blank fields, constructed matching and mismatching pairs, and severe corruptions.

## 6. Ethical and legal notes
- No real cheques, bank data or personal data. Synthetic data are labelled synthetic everywhere.
- Public datasets are redistributed here under their licences for non-commercial academic assessment, with
  attribution; CVL is non-commercial only. Cite the sources above when using the data.
- Licences checked at the source on 6 Dec 2026:
  - GNHK: CC-BY-4.0, stated in the official README at https://github.com/GoodNotes/GNHK-dataset (the Hugging Face
    mirror has no card of its own). Licence: https://creativecommons.org/licenses/by/4.0/
  - CVL Digit Strings: CC-BY-NC-4.0, in the record for doi:10.5281/zenodo.1492173 (Diem, Fiel, Garz, Keglevic,
    Kleber, Sablatnig). Licence: https://creativecommons.org/licenses/by-nc/4.0/
  - `arunchincheti/cheques_data`: Apache-2.0, declared on its Hugging Face card at revision cd990264. Licence:
    https://www.apache.org/licenses/LICENSE-2.0. The origin of its cheque templates is not documented.
- Changes made: GNHK images are crops of the original page photos (word-annotation boxes), saved as PNG. Synthetic
  cheque fields are crops of the published cheque images. CVL images are byte-identical copies of the original files
  (a subset). The constructed demo sheets compose GNHK crops on a white page. No image content was edited.
- Limitations: no genuine handwritten cheques (IDRBT unreachable, ORAND-CAR access-restricted); CVL has 10 fixed
  strings and inferred writer ids; constructed pairs reuse crops; synthetic templates and fonts are shared across splits.
