# Genuine amount samples: collection guide and pre-registered evaluation

Purpose: an independent test of the optional amount-word segmentation (RECOGNITION_RELIABILITY_AUDIT.md §9, fix 4)
on **new** genuine handwriting. The repository has none to test it on. The criteria below are fixed **now, before any
sample exists**; `ACCEPTANCE_CRITERIA.json` holds the same rules in machine form, and its SHA-256 is printed by
`evaluate_genuine.py` and must be quoted in the report.

## 1. What to collect (target 60–100 items, at least 4 writers)
Each writer fills one or two A4 sheets in their own handwriting (pen, normal size, no tracing). Use **only** fictional
amounts on plain paper or a blank specimen-cheque layout. No real cheques, names, account numbers or bank data.

| per writer (about 16–20 items) | count | examples |
|---|---|---|
| single-word written amount | 3 | `Twenty`, `Thousand`, `Five` |
| multi-word written amount, one line | 5 | `Five thousand only`, `Two thousand nine hundred and forty seven` |
| multi-word written amount, two lines | 2 | `Seven thousand two hundred` / `and sixty` |
| thousands and hundreds with "and" / "only" / "rupees" | (within the above) | `Rupees one thousand only` |
| figures | 4 | `2500`, `12,500`, `75,450.50`, `1` (include at least one single digit) |
| non-amount negative | 2 | a name, `Pay to the order of`, a date written in words |
| difficult image | 2 | a photo in poor light, slight blur or a tilted page, of an item above |

Pairs: at least 3 matching pairs per writer (figures and words of the same amount on the same sheet). Mismatching
pairs are constructed afterwards by pairing a writer's figures with a different amount's words; record them in the
manifest, never by editing images.

Vary the amounts between writers (choose them with dice or a random list before writing), so no amount dominates.

## 2. Capture and cropping
- Photograph each sheet flat with a phone (whole sheet, no zoom). Keep the original JPEG.
- Crop each item **before** running anything, with the field's whole handwriting and a small margin, into a PNG.
  Write the crop box in the manifest. One crop per field; a two-line amount is one crop with both lines.
- Do not re-crop after seeing a result. If a crop is wrong, mark it `excluded` with a reason; never delete it.

## 3. Ground truth (before any recognition)
Transcribe exactly what is written (case, spelling, line break as `/`) and the intended value. Two team members check
each transcription against the photo. A misspelt amount word is recorded as written (it should then fail).

## 4. Manifest (`manifest_template.csv`, one row per crop) and pairs (`pairs_template.csv`)
`id, file, writer, split, kind, ground_truth, gt_value, lines, condition, excluded`, and separately
`pair_id, numeric_id, written_id, label` (`match` or `mismatch`). A crop may appear in several pairs; both crops of
a pair come from the same split.
- `kind`: `written`, `numeric` or `negative`; `gt_value` empty for negatives.
- `split`: assigned **by writer** before evaluation. About a quarter of the writers are `dev` (may be inspected and
  used to fix bugs); the rest are `final` (not looked at until the final run). Never move a writer between splits.
- Commit the manifest's SHA-256 to the report before the final run.

## 5. Pre-registered acceptance criteria (final split, default mode ATHN; Baseline reported alongside)
The optional segmentation may be switched on in production only if **all** of these hold:

| id | criterion |
|---|---|
| C1 | No added wrong values: written items where segmentation yields a value different from `gt_value` while the strict pipeline gave no value = **0**. |
| C2 | No false amounts: non-amount negatives that receive a value from segmentation = **0**. |
| C3 | No added false agreements: mismatching pairs whose optional comparison says "agree" = **0**. |
| C4 | Benefit: exact written-value accuracy rises by **≥ 10 percentage points** over the strict pipeline on multi-word written items, with exact McNemar p < 0.05. |
| C5 | Latency: segmentation adds less than 5 ms per field (median). |

Reported regardless of the outcome: parse rate, exact amount accuracy, wrong conversions, false agreements,
accept/flag/review counts on pairs, latency (median and 90th percentile), each for Baseline and ATHN, strict and
strict + segmentation, with counts (not only percentages). The frozen research results are not changed by this
evaluation and are reported separately.

## 6. Running it
```
.venv\Scripts\python.exe -X utf8 frontend\experiments\recognition_reliability\evaluate_genuine.py <manifest.csv> --pairs <pairs.csv> --split dev
.venv\Scripts\python.exe -X utf8 frontend\experiments\recognition_reliability\evaluate_genuine.py <manifest.csv> --pairs <pairs.csv> --split final --criteria-sha <sha> --manifest-sha <sha> --pairs-sha <sha>
```
The run first checks the protocol (unique ids, writer-disjoint splits, valid pair references and labels that agree
with the ground-truth values, strict ground-truth amounts, files present) and the coverage of section 1 per writer
(negatives and mismatching pairs included). A final run refuses incomplete coverage, needs the three hashes printed
by the dev run and recorded before the final run, and never overwrites `genuine_predictions_final.json` or
`genuine_eval_final.json`. Predictions are recorded once; rescore offline with `--predictions <file>`. A failed model
call is recorded with its error and counted, never dropped. Money is compared as integer cents.
It runs the frozen engine locally (one model call at a time, `--threads` bounds CPU). Expect about 1–10 s per crop
with Baseline and up to a minute for long lines with ATHN on the development laptop.
