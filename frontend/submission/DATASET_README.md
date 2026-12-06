# ChequeVerify dataset package

Dataset submission for the Computer Vision course project (guidelines §3.2). Built by
`frontend/submission/build_dataset_package.py` from the frozen repository (commit e19bff3); nothing in it was edited by
hand. `CHECKSUMS.sha256` lists every file.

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

## 4. Stress-test (failure-case) split
- 3,675 paired variants of the 245 recognition-eligible dev entries: contrast, illumination, blur, noise and low
  resolution at three severities. Parents are in the dev part of the folders above.
- The variants are deterministic: each uses the seed `sha256("{sample_id}|{corruption}|{level}|20261126")[:8]`
  (`evaluation_design/stress/stress_corrupt.py`). Regenerate them with the project setup and
  `.venv\Scripts\python.exe -X utf8 -I scripts\m6_prepare.py`; the protocol, commands and per-variant results are in
  `evaluation_design/M6/`.
- 302 diagnostic inputs (rescaling, rule-line removal, oracle word crops) are described in the same folder.

## 5. Edge cases curated to expose baseline limitations
- Small, font-rendered synthetic amounts (text about 14 px tall), the failure ATHN targets.
- Multi-word written amounts on synthetic cheques (all fail; documented limitation).
- Genuine digit strings with repeated digits and grouping commas (CVL), amount words in the wild (GNHK).
- Blank fields, constructed matching and mismatching pairs, and severe corruptions.

## 6. Ethical and legal notes
- No real cheques, bank data or personal data. Synthetic data are labelled synthetic everywhere.
- Public datasets are redistributed here under their licences for non-commercial academic assessment, with
  attribution; CVL is non-commercial only. Cite the sources above when using the data.
- Limitations: no genuine handwritten cheques (IDRBT unreachable, ORAND-CAR access-restricted); CVL has 10 fixed
  strings and inferred writer ids; constructed pairs reuse crops; synthetic templates and fonts are shared across splits.
