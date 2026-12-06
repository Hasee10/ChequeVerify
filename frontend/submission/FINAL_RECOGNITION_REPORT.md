# Final recognition report (6 Dec 2026)

Two parts, kept apart on purpose:
1. **The research result** (frozen, M3–M8): LoGo-HTR baseline against ATHN on the locked test split. Every number
   below was checked on 6 Dec 2026 against the artifact named in brackets. Nothing was rerun or retuned.
2. **Training-free application work after the research** (RR-01, RR-02, FINAL-03): input safeguards, diagnosis,
   optional segmentation, the evaluation harness and one n-best experiment. None of this changes or adds to the ATHN
   results, and none of it trains or modifies the model.

## 1. Research result (frozen)
| Claim | Value | Source |
|---|---|---|
| Model parameters | 6,385,537 (strict load 673/673 keys) | `artifacts/M3_A/SUMMARY.json` |
| Validated dataset entries | 872 (854 unique images; 612 genuine, 260 synthetic) | `artifacts/M4_FINAL/SUMMARY.json` |
| Controlled stress variants | 3,675 paired variants + 302 diagnostic inputs (dev) | `artifacts/M6/` |
| Locked test entries | 621 (603 eligible; 18 blank synthetic fields not scored) | `artifacts/M8/FINAL_EVALUATION_REPORT.md` |
| Synthetic figures, exact value | 0/77 → 17/77 (17 improved, 0 regressed; McNemar p = 1.5e-05) | M8 |
| Synthetic figures, CER | 1.014 → 0.599 (reported to 4 d.p. as 1.0135 → 0.5993 in `artifacts/M10/SUMMARY.json`); change CI [−0.534, −0.296] | M8 |
| All genuine handwriting (439) | CER change −0.015 [−0.036, 0.002]; 19 exact improvements vs 10 regressions, McNemar p = 0.136 | M8 |
| GNHK constructed pairs (52), decision coverage | 24/52 = 46.15% → 27/52 = 51.92% (accept + flag); incorrect acceptance 0 in both | M8 table (percentages derived from the counts) |
| Synthetic written amounts | 0/87 exact value for both methods; all 146 labelled synthetic pairs → review | M8 |
| Latency | median 0.251 → 0.294 s; ATHN tail: 5 of 89 enlarged synthetic written lines > 120 s (max 419 s) | M8 |

Reading the result honestly:
- ATHN fixes the scale failure diagnosed in M6 (synthetic text ~14 px tall vs ~45 px genuine). The effect is large
  and significant on synthetic, font-rendered figures only.
- On genuine handwriting the direction is favourable but not statistically significant; this does not show the two
  methods are equivalent.
- Multi-word and multi-line written amounts remain the main limitation: the model is word-level and often returns
  words without spaces or garbled lines.
- Recognition accuracy (CER, exact text) and parsing accuracy (exact value under the strict grammars) are different
  measures; the tables above say which is which.

## 2. Failure categories after FINAL-03
| # | Category | Mitigation in the application | Evidence | State |
|---|---|---|---|---|
| 1 | Single-field image treated as a cheque | Shape check (≥ 3× wider than tall, or < 120 px tall) → warning, no automatic boxes, buttons to the right workflow | 0/1,376 cheques and 182/205 non-cheques flagged (unit test); live on the public site 6 Dec (290 × 30 crop warned, 0 boxes) | VERIFIED |
| 2 | Wrong automatic box | Boxes are suggestions; manual drawing; exact crop previews with pixel sizes; single-small-mark caution | live 6 Dec: synthetic cheque → 2 boxes and previews | VERIFIED (mitigation; suggestion itself not retuned) |
| 3 | Missing spaces in amount words | Diagnosis "spaces missing"; optional space-only segmentation, compiled out of production | §3 below | PARTIAL: evaluation BLOCKED |
| 4 | Wrong characters | None possible without changing the model; strict grammars send unparsable text to review | n-best check §4: no safe selection | Limitation |
| 5 | Missing decimal separators / punctuation | Strict numeric grammar refuses malformed amounts → review | frozen grammar tests | Limitation (by design, safe) |
| 6 | Multi-line amounts | One crop per field; M7 word segmentation rejected (CER 0.779 → 0.371 on dev, 1 correct value of 37) | M7 | Limitation |
| 7 | Wrong verification decisions | Strict parsing; `review` whenever either value is missing; never infer one field from the other | GNHK pairs: incorrect acceptance 0 (M8); live 6 Dec: accept / flag / review all correct on the three demo pairs | VERIFIED for the rule; misreadings still cause errors (e.g. 2 read as 7) |
| 8 | Excessive latency | 120 s timeout, bounded queue, "Stop waiting"; invalid crops refused before inference (also prevents the HTTP 500 the upstream aspect assertion caused) | backend timeout tests; live 6 Dec | VERIFIED |

## 3. Optional amount-word segmentation (A2)
What it does: for a written field whose raw text does not parse, insert spaces so that the text matches the frozen
strict grammar, and accept the result only if exactly **one** interpretation is valid. Example from a genuine
student crop (H09, ATHN): raw `Fivethousandonly` → shown as `Five thousand only` → 5000.00.

Checked on 6 Dec:
- Inserts spaces only. FINAL-03 fixed one deviation: the normalised text used to be lowercased (`five thousand only`);
  it now keeps the raw letters exactly, so only spaces differ (Python and TypeScript, regenerated 4,700-string fixture,
  0 ambiguous, test asserts same letters and same case).
- Ambiguous splits are rejected; raw output is kept; the backend value and decision are never changed; figures are
  never segmented or inferred from the words.
- The optional comparison now uses integer cents (`decimalToCents`); before, `Number("0.29") * 100` gave
  28.999999999999996 and could have reported a false "differ".
- Production build contains no segmentation code (build-time flag `VITE_AMOUNT_SEGMENTATION` off).

Independent evaluation: **BLOCKED**. No new genuine samples have been collected (searched 6 Dec: only the 3-crop smoke
manifest exists). Development evidence so far (RR-01, dev split A): 0 added parsed values on 37 synthetic lines,
0 false amount parses on 30 GNHK lines. The feature stays disabled until the pre-registered criteria (unchanged,
SHA-256 `30f80a5c…10ca4`) pass on a writer-disjoint final split.

Evaluation harness, hardened in FINAL-03 (`frontend/experiments/recognition_reliability/evalcore.py`,
`evaluate_genuine.py`, 19 tests in `test_evalcore.py`):
- pairs file required; unknown or wrong-kind pair ids, cross-split pairs and labels that contradict the ground-truth
  values are errors; pairs using excluded crops are listed, not silently dropped;
- duplicate ids are errors; splits must be writer-disjoint; ground truth must be a strict amount;
- coverage per writer from the collection guide (negatives and mismatching pairs mandatory); a final run refuses
  incomplete coverage, and a missing category can never count as a passed safety criterion (C2, C3 need data);
- money compared as integer cents via the frozen grammar (no `float`);
- every failed model call is recorded with its error and counted; a missing prediction is an error;
- predictions are recorded once and can be rescored offline (`--predictions`), so no duplicate model calls;
- final evidence files are created exclusively and never overwritten; criteria, manifest, pairs, image-set and
  script hashes are recorded; a final run needs the pre-recorded criteria, manifest and pairs hashes;
- metrics: CER, WER, exact text, exact value, parse rate, wrong conversions, false agreements, incorrect
  disagreements, human-review rate, decision coverage, latency median/p90/p95/max, segmentation overhead, McNemar.

## 4. One bounded experiment: the decoder's own alternatives (A3)
Question: the upstream bidirectional beam search rescored 20 hypotheses and returns only the best. Can a strict-grammar
filter over those genuine alternatives recover values safely, without looking at the other field?

Method (`frontend/experiments/recognition_reliability/nbest.py`): a wrapper repeats the upstream steps with the same
upstream functions and returns all 20 hypotheses; nothing frozen changed. Faithfulness: its best hypothesis equalled
the deployed engine's output on 40/40 figure crops. Pre-registered rule: keep top-1 if it parses; otherwise take the
single distinct strict value among the 20, if there is exactly one. Stop rule: any added wrong value, or no added
correct value, keeps the stable pipeline. Data: dev split A of fresh synthetic cheques (never used by the research),
ATHN mode.

| Field | n | top-1 exact / wrong | rule exact / wrong | added exact / wrong | GT among the 20 |
|---|---|---|---|---|---|
| Figures | 40 | 8 / 17 | 9 / 18 | +1 / +1 | 20 |
| Words | 10 (run stopped, see below) | 0 / 0 | 0 / 0 | 0 / 0 | 0 (no hypothesis parsed at all) |

Results: `results/e5_nbest_devA_numeric.json`, `results/e5_nbest_devA_written_partial.json`.

Verdict: **stop; keep the stable pipeline.** The rule added one wrong value for each correct one. The ground truth is
among the alternatives for half of the figure crops, but 18 of those 20 crops have 3–17 different valid amounts in
their beam (median 11.5 over the 20), so picking one would need information the system must not use (the other field) or a confidence the
beam score is not. Grammatical validity is not evidence of correctness here.

Deviation, stated openly: the planned run covered words and figures for all 40 cheques. Long written lines under ATHN
made it far slower than budgeted (about 10 cheques in 45 minutes, partly because each crop was decoded twice for the
faithfulness check), so it was stopped at 10 cheques, a time-based decision taken before any summary was computed,
and figures were rerun alone for all 40. The written-field faithfulness check was not logged for those 10 rows.

## 5. A4 multi-line wrapper
Not repeated. RR-01 already ran line and word wrappers on 37 synthetic and 30 GNHK dev lines: written-line CER fell
(GNHK, ATHN: whole line 0.490 → word wrapper 0.455) but no additional amount parsed. No genuine multi-line amount samples exist to test further.
Limitation documented; stopped as instructed.
