# Recognition reliability audit

Date: 2026-12-01. Deployed commit: `42896cf`. Status: **investigation only**. Nothing here is committed or deployed,
and no frozen file, checkpoint or reported number was changed (`scripts/guard.py --verify`: 1174 files match).

This file lives in `frontend/` because `CLAUDE.md` freezes every other Markdown file in the repository. The scripts and
raw outputs are in `frontend/experiments/recognition_reliability/`.

## 1. Summary
| | finding |
|---|---|
| Failure 1 (`SYN_0102_words.png`) | Three independent causes. (a) Full-cheque mode accepts a single field crop and applies cheque layout priors to it. (b) Those priors select a 10 × 11 px letter fragment as the figures and cut the words at the first line. (c) Even a correct crop of this synthetic, font-rendered, two-line field is unreadable by the frozen model: 0 of 87 such lines parsed in the frozen M8 test, and 0 of 37 fresh development lines parsed in any pipeline tested here. |
| Failure 2 (`sample_example9.jpeg`) | (a) and (b) as above: "only" sits where the priors expect figures. The model itself reads the genuine handwriting **correctly**: ATHN on the whole line gives `Fivethousandonly`. The line is rejected only because the output has **no spaces**, and the strict grammar refuses unspaced text by design. |
| Root cause of the missing spaces | LoGo-HTR's downstream decoder is trained on **word-level** images (paper, Fig. 2b: it "generate[s] a word-level sequence"). The checkpoint emitted the space token **0 times in 1,242 frozen predictions**. Upstream `vocab.py:25` also strips the dictionary's space line to `""`, so a space would decode as nothing anyway. |
| What genuinely helps | (1) An input check that stops cheque-layout suggestions on single-field images: 182 of 205 non-cheque images caught, 0 of 1,376 cheques flagged. (2) Frontend validation of box aspect ratio, which prevents an HTTP 500 from the upstream transform. (3) A candidate pipeline for genuine multi-word amounts: a unique, exact split of unspaced output into the 40-word amount vocabulary, which turns `Fivethousandonly` into `five thousand only` = 5000. It is unevaluated on independent genuine data, because none exists in the repository. |
| What does not help (measured) | Image-level word segmentation and line splitting: no extra parsed amount on 37 synthetic lines; small CER gains only. Automatic rejection of implausible figures boxes: it discards good boxes or valid single-digit amounts. |

## 2. Integrity constraints applied
- `SYN_0102` belongs to the **locked test split** (`amount_pairs.json`: `P_SYN_0102`, split `test`). It is used here only to reproduce the reported failure. No threshold or design choice was taken from it.
- `sample_example9.jpeg` (M3-B sample H09) was examined in M3-B and in ground-truth review. It is **not** independent evidence.
- Development data the research never used:
  - **SYN-fresh:** 120 synthetic template cheques from the train split of `arunchincheti/cheques_data`. The research used the HF *test* split; no source hash overlaps. They are split A, B and C (suggestion only) with seed 20261201.
  - **GNHK-unused:** 60 genuine handwritten lines (2–6 words) from the 45 GNHK test pages that appear in no research manifest, split A/B.
- The segmentation thresholds were fixed **before** any development recognition: `CHAR_GAP = 0.20·H`, `WORD_GAP = 0.40·H`, and any gap in between leaves the line unsplit. Three revisions (one shared ink mask, adaptive threshold, slant-tolerant rule removal) were made from the two reported genuine images and from development *geometry* only, before any development recognition, and are disclosed here.
- Only split A was run (about 2 h of CPU on this machine). Split B was **not** run, because no component showed a parse gain on A worth confirming. Any component taken forward must be confirmed on B and on new genuine data (§8).
- No LLM is involved in any recognition output. No expected value is used anywhere in a pipeline.

## 3. Reproduction (exact original images, unchanged browser suggestion code, frozen engine)
| sample | box | suggested box (px) | Baseline raw | ATHN raw | parsed |
|---|---|---|---|---|---|
| SYN_0102_words (280 × 62) | figures | 181,13 → 191,24 (10 × 11) | `a` | `d` | no |
| | words | 13,10 → 187,24 (first line, cut at x = 187) | `anamay` | `Twhousandintuderand` | no |
| sample_example9 (1600 × 351) | figures | 1112,142 → 1443,221 ("only") | `oner` | `oner` | no |
| | words | 195,81 → 1053,261 ("Five thousand") | `Fivethousand` | `Fivethousand` | no |

All four reported outputs reproduce exactly (`results/reproduction_suggested_boxes.json`).

## 4. Ground truth vs raw model output on correct crops
| input | ground truth | Baseline | ATHN | strict parse | unique split + strict |
|---|---|---|---|---|---|
| SYN_0102 whole crop (frozen M8 values, reproduced) | Two Thousand Nine Hundred and Forty Seven | `imiminsimation` | `reququaverousintionsomuntenderantion` | no | no |
| SYN_0102, word segmentation | same | `2 a may ay any a camamange` | `E Two Thousand Dine Hundred and Forsevery` | no | no |
| H09 crop, whole line | Five thousand only | `Fivethousnandanty` | `Fivethousandonly` | no | **5000** (ATHN) |
| sample_example9, whole photo | Five thousand only | `Intiousantionly` | `Fivethousandonly` | no | **5000** (ATHN) |
| H09, word segmentation | Five thousand only | `Fiventhousand only` | `Fiventhousand only` | no | no |
| H09a / H09b / H09c, manual word crops (frozen M3-B) | Five / thousand / only | `Five` / `thousand` / `only` | — | (each word correct) | — |

Two observations:
- On the synthetic sample, segmentation moves ATHN from noise to mostly correct words, but `Dine` and the second line still fail. No pipeline produces a parseable value.
- On the genuine sample, the whole line is read character-perfectly by ATHN. The automatic segmenter doesn't split at the narrow "Five|thousand" gap, which the frozen ground-truth notes call "AMBIGUOUS spacing". The output `Fiventhousand` then gains a spurious `n`. Here the text-level split succeeds where image segmentation fails.

## 5. Root causes, classified
| category | failure 1 | failure 2 | code-level evidence |
|---|---|---|---|
| Input classification | **yes**: a 280 × 62 field crop was treated as a cheque | **yes**: a one-line photo was treated as a cheque | `ChequeRoiEditor.tsx:92-101` always calls `suggestFromBitmap`; there is no check that the image is a cheque. |
| Automatic box selection | **yes**: figures = the densest band in the right third; words region clipped at the figures box | **yes**: "only" lies in the figures prior | `fieldSuggest.ts:20-22` fixed priors (figures x ≥ 0.66, words y ≤ 0.68); `:157` takes the top band; `:163` stops words at the figures' left edge. On a 62 px tall crop, the words prior ends at y = 42 and drops "Forty Seven" (y ≈ 45–58). |
| Multiline handwriting | **yes** | no | The model is word-level (paper §3, Fig. 2b). Splitting lines alone changes nothing: dev-A lines vs whole, CER 0.718 vs 0.729 (ATHN). |
| Image resolution | **yes**: x-height about 7–10 px | no | M6 `error_vs_geometry`: synthetic errors sit below 20 px ink height. ATHN helps (dev-A CER 0.858 → 0.729) but never enough to parse. |
| Preprocessing | contributes | no | Upstream `ScaleToLimitRange` caps the height at 256 and the width at 1024 (`dataset.py:10-12`), so long lines are scaled by the width cap. It also **asserts** `1/64 ≤ h/w ≤ 17` (`transforms.py:22`), while the backend accepts boxes from 8 px (`app.py:37`): a 600 × 8 px box causes an AssertionError, which surfaces as HTTP 500 `internal_error`. Found when a dev line strip of h/w 0.0037 crashed the run. |
| Model decoding | **yes**: character errors on font text | no (characters correct) | Synthetic font text is outside the handwriting training distribution. Even oracle word crops at 2× gave 0/8 full lines in M6 DX-C. |
| Missing spaces | yes | **yes, the sole remaining cause** | Space token id 3 was emitted 0 times in 1,242 M8 predictions. Upstream `vocab.py:25` (`w = line.strip()`) maps the space line to `""`. Already noted in `smoke_inference.py:241`. M6 `error_categories`: D6 written missing_space = 37 of 37 dev lines. |
| Strict amount parsing | consequence, not cause | consequence | `eval_metrics.py:191-193` deliberately rejects unspaced text ("no ... segmentation"). This is correct behaviour for the frozen research and should stay. |

## 6. Supported input assumptions (paper and upstream code)
- Training input: **word images**. SSL-HWD has 10 M word-level images, and the downstream decoder generates a word-level sequence (paper p. 3–4).
- Transform: RGB, scaled into 16–1024 px wide and 16–256 px tall, with aspect ratio h/w between 1/64 and 17 (assertion).
- Vocabulary: 94 printable characters plus pad, sos and eos. Space exists in the dictionary file but is stripped on load.
- Consequence: **a multi-word line can at best come back as concatenated words.** No wrapper can make the frozen model produce spaces. Any spacing must come from segmentation, either of the image (before the model) or of the text (after it).

## 7. Controlled experiments on development data
### 7.1 Input check: is this image a whole cheque?
Rule (pixels only): an image whose aspect ratio is ≥ 3.0, or whose oriented height is < 120 px, is a single field, not a cheque.

| set | n | flagged as single field |
|---|---|---|
| synthetic cheques (train parquet, suggestion dev + held-out) | 1,370 | **0** |
| constructed specimen cheques | 6 | **0** |
| non-cheque images: field crops, CVL and GNHK words, M3-B photos, GNHK pages, presentation crops | 205 | **182** (both reported images included) |

The 23 missed are mostly near-square single-word crops and full GNHK pages.
Limitation: every positive cheque here is synthetic (aspect 2.0) or a specimen (2.37). Phone photos with background margins are untested, so the rule should **warn and offer the crop modes**, not block.

### 7.2 Figures-box plausibility
Evaluated against the existing usable labels in `samples/field_suggestion_eval.json` (dev = even index, held-out = odd).

| rule | dev: rejected (usable lost) | held-out: rejected (usable lost) | specimens wrongly rejected |
|---|---|---|---|
| fewer than 2 ink components | 3 (0) | 6 (0) | 2 of 6 (the figures "1") |
| same text line as the words (overlap ≥ 0.6, gap < 1.5 line heights) | 34 (**30**) | 27 (**22**) | 0 |
| single component shorter than 0.5× the words box | 1 (0) | 1 (0) | 2 of 6 |

Conclusion: geometry cannot reliably tell "only" or a fragment from real figures without hurting valid boxes or single-digit amounts. **Not recommended** as an automatic rejection. The input check (7.1) already removes both reported cases.

### 7.3 Multiline and word segmentation wrappers (dev-A; frozen model, Baseline and ATHN unchanged)
Synthetic written lines (n = 37; 7 are two-line crops):

| pipeline | CER | CER ignoring spaces | parsed | correct value | wrong value |
|---|---|---|---|---|---|
| whole crop, Baseline (frozen) | 0.858 | 0.836 | 0 | 0 | 0 |
| whole crop, ATHN (frozen) | 0.729 | 0.711 | 0 | 0 | 0 |
| per line, Baseline | 0.855 | 0.836 | 0 | 0 | 0 |
| per line, ATHN | 0.718 | 0.704 | 0 | 0 | 0 |
| per word, Baseline | 1.151 | 1.217 | 0 | 0 | 0 |
| per word, ATHN | **0.589** | **0.586** | 0 | 0 | 0 |

Adding the unique text split changed nothing (0 parsed in every row). Segmentation refused 23 of 44 lines as ambiguous, and matched the true word count on only 3 of 37 crops.

Genuine GNHK lines (n = 30, general text, not amounts):

| pipeline | CER | WER | exact lines | false amount parses with the text split |
|---|---|---|---|---|
| whole line, Baseline | 0.529 | 1.000 | 0 | 0 |
| whole line, ATHN | 0.490 | 1.000 | 0 | 0 |
| per word, Baseline | 0.481 | 0.917 | 1 | 0 |
| per word, ATHN | **0.455** | **0.912** | 1 | 0 |

Segmentation found the exact word count on 10 of 30 lines, refused 16 as ambiguous, and over-split 1.

Interpretation:
- Image word segmentation measurably lowers CER on both kinds of data (synthetic 0.729 → 0.589; genuine 0.490 → 0.455, ATHN). But on synthetic amounts the gain never reaches a fully correct line, which matches M6 DX-C.
- The text-level split produced **no false amount parses** on 30 genuine non-amount lines × 6 pipelines, and no wrong values on synthetic data. It needs correctly read characters, which happens on genuine handwriting (H09) and not on synthetic font text.
- Per-word Baseline gets *worse*: tiny synthetic words at native resolution degrade further, which is why ATHN and segmentation must be used together.

## 8. Required evaluation methodology before adopting anything
1. **New genuine data, frozen before evaluation.** The repository contains no unexamined genuine multi-word amount: the 45 unused GNHK pages contain only the amount word "and". Collect consented samples, for example 5+ writers × 20 written amounts plus the matching figures, on paper or specimen cheques with no bank data. Record the ground truth before running anything, and split by writer into dev and test.
2. Compare each optional pipeline against the frozen Baseline and ATHN on the same crops, and report:
   - parse rate, correct-value rate and **wrong-value rate** (the safety metric);
   - accept, flag and review counts, and CER/WER;
   - a paired test on correct values (McNemar), with intervals.
3. Confirm on SYN-fresh split B and on GNHK-unused split B. Never on the locked test split, and never on `SYN_0102` or the M3-B photos (examined).
4. Acceptance criteria, set in advance:
   - wrong-value rate not higher than the frozen pipeline's;
   - no new false accepts on constructed mismatch pairs;
   - zero false amount parses on non-amount text.
5. Report any optional pipeline separately, labelled "optional post-processing, not part of the frozen research". The frozen M8 numbers stay as reported.

## 9. Proposed fixes, prioritized
| # | fix | where | expected benefit | risk |
|---|---|---|---|---|
| 1 | Input check before suggesting boxes: aspect ≥ 3 or height < 120 px shows "This looks like a single field, not a whole cheque" with buttons for *Two field crops* or *Upload a crop*; no suggestion is placed | `ChequeRoiEditor.tsx`, `fieldSuggest.ts` | Removes both reported failure modes (182/205 non-cheques caught, 0/1,376 cheques flagged). Pure UX, model untouched. | Untested on real phone photos, so warn rather than block. |
| 2 | Box validation before sending: refuse a box with h/w < 1/64 or > 17, with a clear message | `ChequeRoiEditor.tsx` / `LiveLab.tsx` | Prevents the HTTP 500 from the upstream assertion | None; it mirrors an existing model constraint. |
| 3 | Clearer messaging: an unparseable written amount whose raw text is letters only (e.g. `Fivethousandonly`) gets the explanation "the model reads one word at a time and returns no spaces; crop each word or check it yourself" | result card | Honest explanation for genuine multi-word inputs | None. |
| 4 | **Optional, separately evaluated:** unique exact split of unspaced written output into the closed amount vocabulary, then the unchanged strict grammar. Shown side by side with the strict result and labelled as optional. | frontend post-processing of the backend's raw text, or a separate wrapper; backend and `eval_metrics.py` unchanged | Turns correctly read genuine lines such as `Fivethousandonly` into a value (5000) | Could turn a misread such as `fivethousandone` into a wrong value. It must pass §8 on new genuine data first. The decision stays *review* unless both fields parse; no field is ever inferred from the other. |
| 5 | Optional per-word recognition with ATHN | wrapper calling the unchanged `/api/recognize` per word | CER −0.03 to −0.14 on dev-A | No parse gain measured; 50 % of lines refused as ambiguous; more model calls. Do not ship unless §8 shows a parse gain. |
| — | Not recommended: automatic figures-box rejection (7.2); loosening the strict grammar; fuzzy or spell-corrected amounts; inferring a missing field | — | — | False accepts; breaks the research claims. |

## 10. Implementation plan (after your approval)
1. Fixes 1–3 (frontend only, about half a day): unit tests for the input check and box validation against `results/input_check_features.json`, the existing `field_suggestion_eval` pipeline, and a browser check with both reported images. Redeploy Vercel only; the Azure backend is unchanged.
2. Collect the genuine amount set (§8.1) with the team. Freeze its manifest.
3. Evaluate fix 4 (and optionally 5) per §8, using the scripts in `frontend/experiments/recognition_reliability/` (`run_dev.py`, `metrics.py`). Write up the result whichever way it goes.
4. Only if the criteria in §8.4 pass: add fix 4 as an optional, labelled result in the UI. Present it in the report as post-processing evaluated separately from the frozen research.

## 10a. RR-02 implementation status (2026-12-01, uncommitted)
| item | status | evidence |
|---|---|---|
| Single-field warning (fix 1) | done: no automatic boxes on such images; buttons for Amount recognition and Two field crops; manual drawing and *Suggest boxes* still work | `src/lib/inputCheck.ts`; test reproduces 0/1,376 cheques and 182/205 non-cheques flagged; browser check on both reported images |
| Crop-shape validation (fix 2) | done for cheque boxes, uploaded field crops and the recognition upload; a bad box is reported as soon as it is drawn | browser: a 1504 × 12 px box is refused with a message and Compare is disabled |
| Figures-box caution | done as a note only ("a single small mark: fine for one digit, otherwise redraw"); no box is ever removed | suggestions identical to before on all 1,376 evaluation cheques |
| Failure diagnosis (fix 3) | done: empty output (crop), letters in figures (wrong region or misread), strict format rejection, amount words without spaces, not an amount | `src/lib/fieldDiagnosis.ts` |
| Optional segmentation (fix 4) | built, **off in production** (`VITE_AMOUNT_SEGMENTATION=on` only in evaluation builds; the production bundle contains none of its text). Raw text, backend value and decision are unchanged; the optional comparison appears only when the figures parsed | `src/lib/amountWords.ts`: strict grammar port matches the frozen Python on 4,700 strings; segmentation matches the Python twin on all of them; spaces are the only change |
| Independent evaluation kit | ready, no data yet | `experiments/recognition_reliability/COLLECTION_GUIDE.md`, `ACCEPTANCE_CRITERIA.json` (SHA-256 `30f80a5c…10ca4`), `evaluate_genuine.py` (refuses the final run without that hash) |

## 11. Reproducing these results
From `D:\CV_proj\CV_Proj`. Scripts are in `frontend/experiments/recognition_reliability/` and take that folder as their first argument. Generated data goes to `frontend/.demo-data/rr/` (git-ignored).
```
frontend/.venv-data/Scripts/python frontend/experiments/recognition_reliability/build_dev.py
.venv/Scripts/python -X utf8 frontend/experiments/recognition_reliability/run_dev.py frontend/experiments/recognition_reliability A frontend/.demo-data/rr/devA.json
py -3.11 -X utf8 frontend/experiments/recognition_reliability/metrics.py frontend/experiments/recognition_reliability frontend/.demo-data/rr/devA.json
```
The harness imports `backend.engine.Engine` read-only and calls `recognize()` exactly as the API does.

## 12. FINAL-03 follow-up (2026-12-06)
Full write-up: `submission/FINAL_RECOGNITION_REPORT.md`.
- Evaluation harness hardened (`experiments/recognition_reliability/evalcore.py`, 19 tests): mandatory pairs and
  negatives, per-writer coverage, writer-disjoint splits, pair and duplicate-id checks, integer-cent ground truth,
  failed calls recorded, one-time predictions with offline rescoring, no overwrite of final evidence, full metric set.
  `ACCEPTANCE_CRITERIA.json` is unchanged (SHA-256 `30f80a5c…10ca4`).
- Optional comparison compares integer cents; segmentation keeps the raw letters' case (only spaces differ).
- Genuine-sample evaluation of segmentation: BLOCKED (no new samples). Feature stays disabled.
- E5 n-best experiment (dev split A, ATHN): figures 40 crops, rule +1 correct / +1 wrong → stopped; words 10 crops,
  no hypothesis parsed. Stable pipeline kept.
