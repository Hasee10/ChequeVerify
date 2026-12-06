# ChequeVerify: Training-Free Adaptive Text-Height Normalisation for Handwritten Cheque Amount Recognition with a Frozen Self-Supervised HTR Model

*Report draft for the Computer Vision course project (FAST-NUCES, Fall 2026). AI-assisted draft prepared from the
project's frozen artifacts; the team must review, rewrite in its own words where needed, and be able to defend every
statement (see `THIRD_PARTY_NOTICES.md` for the AI-assistance disclosure). Every number is checked by
`verify_claims.py` against the frozen artifacts (40/40 on 6 Dec 2026; table in `CLAIMS_VERIFICATION.md`).*

*Team: [names, roll numbers] · Supervisor: [name] · Repository: [GitHub link], commit e19bff3*

---

## Abstract
Bank cheques carry the same amount twice: in figures and in words. A disagreement between the two is a common
reason for manual review. We build ChequeVerify, an end-to-end system that recognises both handwritten amounts with
LoGo-HTR, a recent self-supervised handwritten text recognition (HTR) model, converts each reading to a value with
strict grammars, and reports whether the values agree. We use the published LoGo-HTR checkpoint without any training.
A systematic evaluation of the frozen baseline on 251 development inputs and 3,675 controlled stress variants showed
that the dominant failure on cheque-like amount fields is scale: synthetic cheque figures carry text about 14 px tall,
far below the roughly 45 px of the genuine handwriting the model reads well, and a uniform enlargement that fixes them
damages genuine digits. We propose Adaptive Text-Height Normalisation (ATHN), a training-free preprocessing step that
estimates text height from connected ink components and rescales a crop only when that height lies outside a fixed
band. ATHN changes the model's input, not the model: no weights, layers or training are involved. On a locked test set
of 621 entries evaluated once, ATHN raised exact value recognition of synthetic numeric amounts from 0/77 to 17/77
(McNemar p = 1.53e-05) and lowered their character error rate (CER) from 1.0135 to 0.5993. On 439 genuine handwriting
items the CER change was −0.0153 (95% CI −0.0359 to 0.0023; 19 exact improvements against 10 regressions, p = 0.136),
which is not statistically significant. On 52 genuine constructed amount pairs, automatic decisions rose from 24 to
27 with no incorrect acceptance under either method. Written amounts on synthetic cheques remain unreadable (0/87 for
both methods). We deploy the system as a public web application and report post-hoc reliability work, including a
rejected attempt to use the decoder's alternative hypotheses.

## 1. Introduction and problem definition
### 1.1 Motivation
The courtesy amount (figures) and legal amount (words) on a cheque must agree. Checking them is tedious and
error-prone for people, and an automatic first pass can send agreeing cheques forward and route disagreements or
unreadable fields to a person.

### 1.2 Problem statement
Given an image of a cheque, or crops of its two amount fields, the system must:
1. locate (or accept user-drawn) regions for the figures and the words;
2. recognise the handwriting in each region;
3. convert each reading to a monetary value, refusing anything that is not a well-formed amount;
4. output `accept` (values equal), `flag` (values differ) or `review` (at least one value unavailable).

### 1.3 Scope and non-goals
The system checks amount consistency only. It does **not** verify signatures, detect forgery or alteration,
authenticate cheques, or detect fraud. `accept` means only that the two recognised values are equal; two equal
misreadings would also be accepted. The beam-search score is an uncalibrated log-probability and is never presented
as a confidence. No real cheques or bank data were used.

### 1.4 Contributions
1. A reproducible baseline: the published LoGo-HTR checkpoint (6,385,537 parameters) run unchanged on CPU, with a
   frozen protocol, hash-checked artifacts and a frozen-file guard (1,174 files).
2. A systematic failure analysis of the baseline on cheque-like amount fields (3,675 paired stress variants and 302
   diagnostic inputs) that isolates text height as the main failure for small cheque figures.
3. ATHN, a training-free, label-free adaptive preprocessing method, selected on development data under a protocol
   frozen before inference, and evaluated once on a locked test split with paired statistics.
4. An end-to-end application (FastAPI backend, React frontend, cloud deployment) with strict amount grammars, a
   conservative decision rule and input safeguards, plus a documented negative result for decoder-alternative
   selection.

## 2. Literature review
**Handwritten text recognition.** Early HTR systems used hidden Markov models and hand-crafted features. Deep
CNN–RNN models trained with CTC replaced them, and attention-based encoder–decoders and Transformers now dominate
word- and line-level recognition. Standard benchmarks include IAM (Marti and Bunke), RIMES, and the in-the-wild GNHK
dataset (Lee et al.). Scene-text recognisers such as PARSeq address printed text in natural images rather than
handwriting.

**Label efficiency.** Labelled handwriting is costly to collect. Semi-supervised approaches use pseudo-labels or
consistency regularisation; self-supervised methods (e.g. SeqCLR, DiG, and redundancy-reduction objectives such as
Barlow Twins) pretrain an encoder on unlabelled images and then train a recogniser on fewer labels.

**LoGo-HTR (selected paper).** Mitra, Mondal and Jawahar (WACV 2026) combine a local, patch-wise contrastive loss with a
global Barlow-Twins-style decorrelation loss to pretrain a DenseNet encoder on unlabelled word images, then train a
CoMER Transformer decoder for recognition. They release a large multi-domain dataset (SSL-HWD) and report strong
results on IAM, GNHK, RIMES and LAM. The paper targets label scarcity in general HTR; it does not address cheques,
monetary grammars or field localisation.

**Cheque amount recognition.** Prior cheque work typically recognises the courtesy amount with digit-string
recognisers and the legal amount with lexicon-constrained word recognition, and compares the two. Public genuine
cheque datasets are scarce; the IDRBT cheque dataset was unreachable during this project and other collections are
access-restricted, which shaped our data choices (Section 4).

**Positioning.** We do not retrain LoGo-HTR. We ask how far a frozen, general-purpose HTR model can be pushed toward
cheque amounts by input-side, training-free adaptation, and we measure where it still fails.

## 3. Baseline: the original LoGo-HTR method
### 3.1 Architecture (as published)
- **Encoder:** DenseNet with three dense blocks of 16 bottleneck layers, growth rate 24, compression 0.5, dropout 0.2.
- **Self-supervised pretraining:** two augmented views of each word image pass through the shared encoder.
  - *Local loss:* feature maps are split into a grid of patches (5×5), average-pooled, and corresponding patches across
    views are pulled together while other patches act as negatives (cross-entropy over cosine similarities with a
    temperature).
  - *Global loss:* projected embeddings (1024 → 512) are made invariant and decorrelated with a Barlow Twins
    cross-correlation objective.
  - The two losses are combined with weights 0.6 (local) and 0.4 (global).
- **Downstream recogniser:** the encoder's feature map is flattened into memory tokens with 2D positional encodings and
  decoded by a CoMER Transformer decoder (3 layers, width 256, 8 heads, coverage attention), which generates
  character sequences.
- **Size:** about 6.4M parameters as reported; we measured 6,385,537 on the released checkpoint.

### 3.2 Our baseline implementation
- Upstream code pinned at commit 9eaea5fe (`third_party/LoGoHTR`); released downstream checkpoint `25db3a51…`,
  hash-checked by `scripts/setup_env.py`; strict loading of all 673/673 keys; vocabulary `SSL_HWD_Dict.txt`.
- Inference exactly as upstream: RGB image → `ScaleToLimitRange` (width 16–1024, height 16–256) → tensor → bidirectional
  beam search (beam 10, maximum length 200, α = 1.0). CPU only, batch size 1, under `torch.inference_mode()`.
- No training, fine-tuning or weight change anywhere in the project. The upstream loader prints that parameters are
  "un-frozen (trainable)"; this only sets a flag at load time, no optimiser is ever created.
- Baseline = this pipeline with identity preprocessing (`mode=baseline`).

## 4. Datasets
### 4.1 Sources (frozen manifests, `artifacts/M4_FINAL/`)
| Set | Source | Licence | Content |
|---|---|---|---|
| D1 | GNHK test split (Hugging Face mirror, pinned revision) | CC-BY-4.0 | genuine handwritten English words |
| D4 | CVL Digit Strings (Zenodo 1492173) | CC-BY-NC-4.0 | genuine handwritten digit strings (10 fixed strings, many writers) |
| D5 | GNHK number words and numbers | CC-BY-4.0 | genuine numeric and amount-word crops; used to construct amount pairs |
| D6 | Hugging Face `arunchincheti/cheques_data` (pinned) | Apache-2.0 declared | synthetic, font-rendered cheques; amount-field crops |

Smaller sets used only for feasibility checks (M3-B: 9 crops handwritten by the team) are not part of the evaluation.

### 4.2 Size and splits
- 872 validated entries (854 unique images; 612 genuine, 260 synthetic), split by source group into **dev (251)** and
  **locked test (621)** before any experiment.
- Test: D1 160, D4 210, D5 69 (43 numeric, 26 words), D6 182; 603 recognition-eligible (18 blank synthetic fields are
  reported, not scored).
- Amount pairs on test: 216 (52 GNHK constructed, 164 synthetic; 18 synthetic pairs without a verified label are
  excluded from pair metrics).

### 4.3 Preparation and quality control
- Crops come from dataset annotations (word polygons, field boxes); synthetic field boxes are fixed per template.
- Ground-truth values are derived independently of the parsers; blank fields are excluded from recognition metrics.
- A duplicate audit (pixel hashes and ink overlap) of 227 candidates found no true duplicates across splits.
- Known limitations: no genuine handwritten cheques; CVL contains only 10 distinct strings and inferred writer ids;
  constructed pairs reuse crops; synthetic templates and fonts are shared across splits.

### 4.4 Stress-test data
3,675 paired variants of the 245 clean dev inputs under contrast, illumination, blur, noise and low resolution at three
severities, plus 302 diagnostic inputs (rescaling, rule-line removal, oracle word segmentation) (`artifacts/M6/`).

### 4.5 Ethics
Public datasets are used under their licences and cited. No personal or bank data appear. Samples handwritten by team members
were used for feasibility checks only and are not distributed. Synthetic data are labelled as synthetic everywhere.

## 5. Amount grammars and decision rule
- **Figures:** optional currency marker (`Rs`, `Rs.`, `PKR`), an integer without grouping or with international
  (`75,450`) or South-Asian (`1,50,000`) grouping, an optional two-digit fraction, optional `/-`. Anything else — wrong
  grouping, other currencies, stray characters — returns no value.
- **Words:** units, tens, `hundred`, Indian (crore, lakh, thousand) or international (million, thousand) scales used in
  strictly decreasing order, optional `rupees` at one end, optional `and … paisa`, optional `only`. No spelling
  correction, no fuzzy matching, no segmentation: `fivethousandonly` returns no value.
- **Decision:** `review` if either value is missing; otherwise `accept` if equal, `flag` if not. Values are compared
  as exact decimals. Neither field is ever used to fill in the other.

These rules deliberately trade coverage for safety: an unparsable reading costs a human review, never a wrong `accept`.

## 6. Baseline evaluation and systematic failure analysis (dev only)
### 6.1 Clean baseline (M5)
| Set (dev) | Exact | CER |
|---|---|---|
| D1 GNHK words | 34/80 | 0.305 |
| D4 CVL digits | 38/90 | 0.185 |
| D6 synthetic fields | 0/72 | 0.87–0.99 |

Genuine handwriting is read reasonably; synthetic cheque fields fail almost completely. All 72 synthetic dev pairs go
to review.

### 6.2 Where and why it fails (M6)
- **Text height.** Inputs under 32 px tall (after the upstream transform) had CER 0.892; 64–127 px had 0.216.
  Enlarging small synthetic figures 4× recovered 5/8 exactly (CER 0.91 → 0.41), but enlarging genuine CVL digits hurt
  them (4/8 → 1/8 at 2×, 0/8 at 4×) and very large GNHK crops were also worse. The model has an optimal text-height
  range; uniform rescaling cannot serve both groups.
- **Image corruptions.** Only severe levels hurt genuine text, contrast most (D4 CVL ΔCER +0.290, 95% CI [0.12, 0.46]);
  mild levels stayed within noise.
- **Multi-word lines.** All 37 multi-word dev lines (synthetic written amounts) failed (CER 0.871). Oracle word crops
  helped only together with enlargement (CER 0.46 at 2×), and automatic segmentation matched word counts on 0/8 lines.
- **Rule lines.** Removing printed lines did not help (it erases touching strokes).
- **Domain.** Synthetic words stayed at 0/8 exact even with enlargement and oracle segmentation, consistent with a
  font-domain gap that we cannot separate from scale with these data.

Figures: `artifacts/M6/figures/cer_vs_severity.png`, `degradation_heatmap.png`, `diagnostics.png`,
`error_categories.png`, `error_vs_geometry.png`, `examples_largest_paired_errors.png`.

**Diagnosis.** The most actionable failure is a mismatch between the text height in cheque fields and the height the
recogniser expects, and the fix must adapt per crop.

## 7. Proposed method: Adaptive Text-Height Normalisation (ATHN)
### 7.1 Algorithm
For each crop, before the unchanged LoGo-HTR pipeline:
1. **Estimate text height.** Otsu binarisation; remove long straight strokes (at least half the crop's width or
   height; printed rules); keep 8-connected components shaped like characters (area ≥ max(4, 10⁻⁴·h·w), height 3 px to
   0.95·h, width ≤ 0.9·w); take the 80th percentile of their heights. Near-uniform crops, extreme ink fractions or no
   surviving components give no estimate and the crop passes unchanged.
2. **Decide.** If the estimate lies in the band [24, 72] px, leave the crop unchanged.
3. **Resize.** Otherwise scale isotropically by 48 / estimate, clamped to [0.5, 4.0], capped so the result stays within
   the upstream size limits, every side ≥ 16 px, skipping changes under 5%. Cubic interpolation to enlarge, area to
   shrink.
4. **Recognise** with the unchanged upstream transform, checkpoint and beam search.

### 7.2 Why this is preprocessing, not model modification
ATHN has no learned parameters and uses no labels, field types or dataset names. It does not add layers, change the
architecture, update weights or fine-tune. Only the pixels given to the frozen model change. This distinguishes our
contribution sharply from the paper's: LoGo-HTR is a representation-learning and training method; ATHN is a
training-free input adaptation for deploying such a model in a new domain. Its median cost is 1.3 ms per crop.

### 7.3 Selection protocol (M7, dev only)
A selection protocol with a primary objective (exact synthetic numeric values), guardrails on genuine sets and a
success rule was hashed before any M7 inference. Candidates and ablations on all 251 dev entries:

| Config | Role | D1 exact / CER | D4 exact / CER | D6 numeric value-exact (n = 35) | Guardrails |
|---|---|---|---|---|---|
| B0 | baseline | 34 / 0.305 | 38 / 0.185 | 0 | reference |
| B1 | uniform 2× (ablation) | 27 / 0.446 | 19 / 0.290 | 7 | fail |
| **P1-A** | band 24–72, target 48 | **36 / 0.292** | **36 / 0.197** | **18** | **pass** |
| P1-B | band 32–64, target 48 | 34 / 0.292 | 34 / 0.206 | 18 | fail (D4) |
| P1-C | band 20–90, target 40 | 34 / 0.300 | 38 / 0.185 | 14 | pass |
| P1-D | enlarge only (ablation) | 34 / 0.321 | 36 / 0.197 | 18 | pass, not selectable |

P1-A was selected and frozen (commit f836129) before the test split was opened. The ablations show that adaptivity is
what protects genuine text (B1), and that shrinking oversized GNHK crops is where the D1 gain comes from (P1-D).
A word-segmentation variant (P2) lowered written-line CER from 0.779 to 0.371 but produced 1 correct value of 37 and
was rejected by the frozen rule.

## 8. Experimental design (M8)
- Both methods run once on the same 621 locked test entries; nothing tuned afterwards.
- Metrics: failure-aware CER and WER (a failed call counts as an empty prediction; none failed), exact transcription,
  exact value under the strict grammars, pair decisions, latency per unique input.
- Statistics: cluster bootstrap over source groups (GNHK page, CVL writer, cheque; 10,000 resamples, seed 20261126) for
  95% intervals of CER and exact-count changes; exact two-sided McNemar tests on discordant items. No multiplicity
  correction; p-values are descriptive.

## 9. Results
### 9.1 Recognition (locked test)
| Subset (eligible n) | CER base → ATHN | ΔCER [95% CI] | Exact base → ATHN | Improved / regressed | McNemar p |
|---|---|---|---|---|---|
| D1 GNHK words (160) | 0.296 → 0.252 | −0.044 [−0.095, 0.005] | 73 → 78 | 11 / 6 | 0.332 |
| D4 CVL digits (210) | 0.141 → 0.143 | +0.002 [−0.003, 0.009] | 97 → 97 | 2 / 2 | 1.0 |
| D5 GNHK numbers (43) | 0.412 → 0.353 | −0.059 [−0.160, 0.035] | 27 → 30 | 4 / 1 | 0.375 |
| D5 GNHK words (26) | 0.242 → 0.221 | −0.021 [−0.109, 0.132] | 11 → 12 | 2 / 1 | 1.0 |
| **D6 synthetic numeric (77)** | **1.014 → 0.599** | **−0.414 [−0.534, −0.296]** | **0 → 17** | **17 / 0** | **1.5e-05** |
| D6 synthetic written (87) | 0.923 → 0.827 | −0.095 [−0.210, 0.043] | 0 → 0 | 0 / 0 | 1.0 |
| All genuine (439) | | −0.015 [−0.036, 0.002] | | 19 / 10 | 0.136 |

Exact *values* under the strict grammars: synthetic numeric 0/77 → 17/77 (parseable 5 → 49); D4 97/210 both;
D5 numbers 27/43 → 30/43; D5 words 15/26 → 16/26; synthetic written 0/87 both. CER above 1.0 is possible because
insertions count.

Figures: `artifacts/M8/figures/test_cer_exact.png`, `test_cer_delta_ci.png`.

### 9.2 Amount verification
| Subset | Method | Accept / flag / review | Incorrect acceptance | Incorrect rejection | Decision coverage |
|---|---|---|---|---|---|
| GNHK constructed (52) | Baseline | 11 / 13 / 28 | 0.000 | 0.115 | 46.15% |
| GNHK constructed (52) | ATHN | 12 / 15 / 25 | 0.000 | 0.077 | 51.92% |
| Synthetic labelled (146) | both | 0 / 0 / 146 | 0.000 | 0.000 | 0% |

Over all 198 labelled pairs, correct automatic decisions improved for 6 pairs and regressed for 2 (McNemar p = 0.289).
On synthetic pairs, a flag-or-review recall of 1.0 is produced by routing everything to review, not by detection.
Figure: `artifacts/M8/figures/test_pair_decisions.png`.

### 9.3 Runtime
Median latency per input 0.251 s → 0.294 s; p95 1.04 s → 19.0 s. ATHN resized 290 of 621 inputs. The tail comes from
enlarged synthetic written lines, where the decoder generates long hallucinated sequences: 5 inputs exceeded 120 s
(maximum 419 s). Figure: `artifacts/M8/figures/test_latency.png`.

### 9.4 Qualitative examples (live system, recorded)
- Synthetic figures `9453`: baseline reads `cass` (no value); ATHN enlarges the crop and reads `9453`. For a similar
  crop (`5659`) the live response reports an estimated text height of 13 px and a scale of 3.69.
- Genuine CVL digits `136075`: both methods correct.
- Genuine CVL digits `120398`: baseline `100398`, ATHN `20998` — both wrong; ATHN is not better everywhere.
- Genuine pair `2` / `two`: the `2` read as `7` produces a false `flag` (a recognition error, not a rule error).

## 10. Statistical interpretation
- The synthetic numeric gain is large, consistent (17 improvements, 0 regressions) and its CER interval excludes zero.
  It shows that ATHN removes the scale failure diagnosed in M6.
- On genuine handwriting every interval includes zero. The data are consistent with "no measurable harm, possibly a
  small gain"; they do **not** demonstrate an improvement, and non-significance does **not** show that the methods are
  equivalent.
- With no multiplicity correction and several subsets, individual p-values should be read descriptively.

## 11. Application architecture and deployment
- **Backend (frozen):** FastAPI service wrapping one engine (`backend/engine.py`) that serves both modes; endpoints
  `GET /health`, `GET /api/model-info`, `POST /api/recognize`, `POST /api/verify`, `GET /api/benchmark` (saved M8
  results only). Bounded concurrency, capped queue wait, 120 s request timeout (a running beam search cannot be
  interrupted, so it keeps its slot). Unit, real-checkpoint integration and evaluation-audit tests (54) pass.
- **Frontend:** React, TypeScript and Vite. Workflows: full cheque (suggested amount boxes the user checks and redraws,
  with exact crop previews), two field crops, single-field recognition with a Baseline-vs-ATHN comparison, research
  benchmark, session export, and Pip, an assistant that answers only from cited project sources.
- **Deployment:** the frozen backend runs on an Azure VM (Standard D2as v4) behind nginx with HTTPS (Let's Encrypt),
  rate limits, CORS and origin checks, managed by systemd; the frontend is hosted on Vercel and calls the backend over
  HTTPS. Production acceptance was run with fresh inference (6 Dec 2026, 14 checks).
- **Reproducibility:** `scripts/setup_env.py` builds the environment, fetches and hash-checks upstream code and
  checkpoint, and runs the tests; `scripts/guard.py` verifies 1,174 frozen files against SHA-256 values.

## 12. Recognition reliability work after the research (separate from ATHN results)
These investigations came after the locked evaluation. They do not change or add to the results in Section 9.
- **Input safeguards.** Single-field images uploaded as whole cheques produced nonsensical automatic boxes. A shape
  rule (≥ 3× wider than tall, or < 120 px tall) now shows a warning instead; on the project's images it flagged 0/1,376
  cheques and 182/205 non-cheque inputs. Boxes outside the model's aspect-ratio limit (1/64 to 17), which crashed the
  upstream transform with an HTTP 500, are refused before inference.
- **Failure diagnosis.** Unparsed fields are labelled as a likely crop problem, letters in a figures field, a format
  rejection, missing spaces, or not an amount.
- **Missing spaces.** The model is word-level, so multi-word amounts often come back as `Fivethousandonly`. A
  space-insertion module accepts a reading only if exactly one segmentation forms a valid amount, never changes a
  letter, and never alters the backend's value or decision. On development data it added no parsed values (0 of 37
  synthetic lines) and no false amounts (0 of 30 GNHK lines). It is disabled in production; its pre-registered
  evaluation on new genuine samples (C1–C5, including zero added wrong values and a ≥ 10-point gain with p < 0.05) has
  not been possible because no new samples were collected.
- **Decoder alternatives (rejected).** The bidirectional beam search scores 20 hypotheses and returns one. We
  retrieved all 20 without modifying the model (best hypothesis identical to the deployed output on 40/40 crops) and
  tested a pre-registered rule: if the top reading does not parse, use the single valid amount among the alternatives.
  On 40 synthetic dev figure crops it added one correct and one wrong value (top-1 8 correct / 17 wrong → 9 / 18), so
  it was rejected. The correct value appeared among the alternatives for 20 crops, but 18 of those had 3–17 different
  valid amounts to choose from; selecting among them would require the other field or a calibrated confidence, both of
  which the design forbids. The run was stopped after 10 cheques because of time (written lines were slow); no written
  alternative parsed in those 10.

## 13. Limitations
- The only significant gain is on font-rendered synthetic figures; no genuine handwritten cheques were available.
- Written amounts on synthetic cheques remain unreadable (0/87), so automatic verification there is unavailable.
- Wrong characters, multi-word and multi-line amounts, and missing decimal separators are not fixed; the system routes
  them to review or, if both fields are misread consistently, can still be wrong.
- Not all misclassification errors are resolved: automatic field boxes can be wrong (users must check them), and a
  misread digit can still cause a false `flag`.
- ATHN's latency tail on enlarged long lines (up to 419 s on CPU).
- Small genuine subsets (D5: 43 and 26 items) give wide intervals; CVL writer ids are inferred; one CPU, one run.
- The training data of the checkpoint are not fully known; domain overlap cannot be ruled out or confirmed.

## 14. Future work
- Evaluate on consented genuine handwritten amounts collected under the existing protocol (writer-disjoint splits,
  negatives, mismatching pairs), including the disabled space-insertion module.
- Apply ATHN to numeric fields only, which would avoid the latency tail (a new method requiring fresh dev selection).
- A field detector for arbitrary cheque layouts.
- With permitted training, adapt the decoder to amount vocabulary and multi-word lines.

## 15. Conclusion
A frozen, general-purpose self-supervised HTR model can be deployed for cheque amount consistency checking without any
training, provided its input matches the scale it expects. ATHN, a training-free adaptive rescaling, removes the scale
failure on small cheque figures (0/77 → 17/77 exact values on locked synthetic test data) without measurable harm on
genuine handwriting, and the strict grammars keep incorrect acceptances at zero on the genuine pairs we could test.
Written amounts and multi-word lines remain the main open problem.

## References
1. S. Mitra, A. Mondal, C. V. Jawahar. Learning Beyond Labels: Self-Supervised Handwritten Text Recognition. WACV 2026,
   pp. 6653–6663.
2. W. Zhao, L. Gao. CoMER: Modeling Coverage for Transformer-Based Handwritten Mathematical Expression Recognition.
   ECCV 2022.
3. J. Zbontar, L. Jing, I. Misra, Y. LeCun, S. Deny. Barlow Twins: Self-Supervised Learning via Redundancy Reduction.
   ICML 2021.
4. G. Huang, Z. Liu, L. van der Maaten, K. Q. Weinberger. Densely Connected Convolutional Networks. CVPR 2017.
5. A. Vaswani et al. Attention Is All You Need. NeurIPS 2017.
6. A. W. C. Lee, J. Chung, M. Lee. GNHK: A Dataset for English Handwriting in the Wild. ICDAR 2021.
7. U.-V. Marti, H. Bunke. The IAM-database: an English sentence database for offline handwriting recognition.
   IJDAR 5, 2002.
8. M. Diem et al. ICFHR 2014 Competition on Handwritten Digit String Recognition in Challenging Datasets (HDSRC 2014).
   ICFHR 2014. Data: CVL Digit Strings, Zenodo record 1492173.
9. `arunchincheti/cheques_data`, Hugging Face dataset (synthetic cheques), pinned revision cd990264.
10. N. Otsu. A Threshold Selection Method from Gray-Level Histograms. IEEE Trans. SMC 9(1), 1979.
11. Q. McNemar. Note on the sampling error of the difference between correlated proportions or percentages.
    Psychometrika 12(2), 1947.
12. B. Efron, R. J. Tibshirani. An Introduction to the Bootstrap. Chapman & Hall, 1993.
13. D. Bautista, R. Atienza. Scene Text Recognition with Permuted Autoregressive Sequence Models (PARSeq). ECCV 2022.

*Before submission: check each reference's exact title, authors and pages against the source, and add any reference
used in the literature review that is not listed (e.g. SeqCLR, DiG, RIMES, LAM, as cited in the LoGo-HTR paper).*
