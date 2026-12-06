<!-- Source of ChequeVerify_Report.pdf (two-column paper). Build:
     python frontend/submission/build_report_pdf.py OUT_DIR --authors "Name (roll no), ..."
     Figures: src="repo:<path>" (frozen artifacts) and src="build:<file>" (made by build_report_figures.py).
     class="wide" on a figure or table caption spans both columns. Every number is checked by verify_claims.py
     against the frozen artifacts. -->

# ChequeVerify: Training-Free Adaptive Text-Height Normalisation for Handwritten Cheque Amount Verification with a Frozen Self-Supervised HTR Model

## Abstract
Bank cheques carry the same amount twice, in figures and in words, and a disagreement between the two is a common
reason for manual review. We build ChequeVerify, an end-to-end system that recognises both handwritten amounts with
LoGo-HTR [1], a recent self-supervised handwritten text recognition (HTR) model, converts each reading to a value with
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

## 1. Introduction and Problem Definition
**Motivation.** The courtesy amount (figures) and the legal amount (words) on a cheque must agree. Checking them is
tedious and error-prone for people. An automatic first pass can send agreeing cheques forward and route disagreements
or unreadable fields to a person. Doing this with handwriting is hard: amounts are short, written in many styles,
surrounded by printed rules and boxes, and in our data often much smaller than the text that general HTR models are
trained on.

**Problem statement.** Given an image of a cheque, or crops of its two amount fields, the system must:
1. locate (or accept user-drawn) regions for the figures and the words;
2. recognise the handwriting in each region;
3. convert each reading to a monetary value, refusing anything that is not a well-formed amount;
4. output `accept` (values equal), `flag` (values differ) or `review` (at least one value unavailable).

**Scope and non-goals.** The system checks amount consistency only. It does **not** verify signatures, detect forgery
or alteration, authenticate cheques, or detect fraud. `accept` means only that the two recognised values are equal;
two equal misreadings would also be accepted. The beam-search score is an uncalibrated log-probability and is never
presented as a confidence. No real cheques or bank data were used.

**Contributions.**
1. A reproducible baseline: the published LoGo-HTR checkpoint (6,385,537 parameters) run unchanged on CPU, with a
   frozen protocol, hash-checked artifacts and a frozen-file guard (1,174 files).
2. A systematic failure analysis of the baseline on cheque-like amount fields (3,675 paired stress variants and 302
   diagnostic inputs) that isolates text height as the main failure for small cheque figures.
3. ATHN, a training-free, label-free adaptive preprocessing method, selected on development data under a protocol
   frozen before inference, and evaluated once on a locked test split with paired statistics.
4. An end-to-end application (FastAPI backend, React frontend, cloud deployment) with strict amount grammars, a
   conservative decision rule and input safeguards, plus a documented negative result for decoder-alternative
   selection.

## 2. Literature Review
**Handwritten text recognition.** Early HTR systems used hidden Markov models and hand-crafted features. Deep CNN–RNN
models trained with connectionist temporal classification replaced them, and attention-based encoder–decoders and
Transformers [12] now dominate word- and line-level recognition. Standard benchmarks include IAM [2], RIMES [3], the
in-the-wild GNHK dataset [4] and the line-level LAM benchmark [5]. Scene-text recognisers such as PARSeq [6] address
printed text in natural images rather than handwriting.

**Label efficiency and self-supervision.** Labelled handwriting is costly to collect. Semi-supervised approaches use
pseudo-labels or consistency regularisation. Self-supervised methods pretrain an encoder on unlabelled images and then
train a recogniser on fewer labels: SeqCLR [7] applies contrastive learning to sequences of frames, DiG [8] combines
discriminative (contrastive) and generative (masked reconstruction) objectives, and redundancy-reduction objectives
such as Barlow Twins [9] avoid negative pairs by decorrelating embedding dimensions.

**LoGo-HTR (assigned paper).** Mitra, Mondal and Jawahar [1] combine a local, patch-wise contrastive loss with a global
Barlow-Twins-style decorrelation loss to pretrain a DenseNet [10] encoder on unlabelled word images, then train a CoMER
[11] Transformer decoder for recognition. They release a large multi-domain dataset (SSL-HWD) and evaluate on IAM,
GNHK, RIMES and LAM. The paper targets label scarcity in general HTR; it does not address cheques, monetary grammars,
field localisation or the scale of text in form fields.

**Cheque amount recognition.** Cheque systems typically recognise the courtesy amount with digit-string recognisers
and the legal amount with lexicon-constrained word recognition, and compare the two. Handwritten digit-string data
such as the CVL Digit Strings [13] support the first task. Public genuine cheque datasets are scarce: the IDRBT cheque
dataset was unreachable during this project and other collections are access-restricted, which shaped our data
choices (Section 4).

**Positioning.** We do not retrain LoGo-HTR. We ask how far a frozen, general-purpose HTR model can be pushed toward
cheque amounts by input-side, training-free adaptation, and we measure where it still fails. This differs from
fine-tuning or domain adaptation, which change the model's weights with labelled or unlabelled target data.

## 3. Baseline Methodology and System Architecture
<figure class="wide"><img src="build:fig_architecture.png" style="width:100%"><figcaption><b>Figure 1.</b> ChequeVerify
pipeline. The baseline and the proposed system differ only in the ATHN box; the recogniser, transform and decoding are
identical.</figcaption></figure>

### 3.1 LoGo-HTR as published
**Encoder.** A DenseNet [10] with three dense blocks of 16 bottleneck layers, growth rate 24, compression 0.5 and
dropout 0.2.

**Self-supervised pretraining.** Two augmented views of each word image pass through the shared encoder. The *local
loss* splits feature maps into a grid of patches (5×5), average-pools them, and pulls corresponding patches across
views together while other patches act as negatives (cross-entropy over cosine similarities with a temperature). The
*global loss* makes projected embeddings (1024 → 512) invariant and decorrelated with a Barlow Twins [9]
cross-correlation objective. The two losses are combined with fixed weights:

<div class="eq"><math display="block"><mrow><msub><mi>ℒ</mi><mtext>LoGo</mtext></msub><mo>=</mo><mn>0.6</mn><mspace width="0.2em"/><msub><mi>ℒ</mi><mtext>local</mtext></msub><mo>+</mo><mn>0.4</mn><mspace width="0.2em"/><msub><mi>ℒ</mi><mtext>global</mtext></msub></mrow></math><span class="eqno">(1)</span></div>

**Downstream recogniser.** The encoder's feature map is flattened into memory tokens with 2D positional encodings and
decoded by a CoMER [11] Transformer decoder (3 layers, width 256, 8 heads, coverage attention), which generates
character sequences. The paper reports about 6.4M parameters; we measured 6,385,537 on the released checkpoint. We use
only the released downstream checkpoint and do not run either training stage.

### 3.2 Our baseline implementation
The upstream code is pinned at commit 9eaea5fe; the released downstream checkpoint (`25db3a51…`) is hash-checked at
setup and loaded strictly (673/673 keys) with the vocabulary `SSL_HWD_Dict.txt`. Inference is exactly as upstream: RGB
image → `ScaleToLimitRange` (width 16–1024, height 16–256) → tensor → bidirectional beam search (beam 10, maximum
length 200, α = 1.0), on CPU with batch size 1 under `torch.inference_mode()`. There is no training, fine-tuning or
weight change anywhere in the project. The upstream loader prints that parameters are "un-frozen (trainable)"; this
only sets a flag at load time, and no optimiser is ever created. The baseline is this pipeline with identity
preprocessing (`mode=baseline`).

### 3.3 System architecture
Figure 1 shows the end-to-end pipeline. Each amount field is cropped, optionally preprocessed by ATHN (proposed mode
only), passed through the unchanged upstream transform and recogniser, and converted to a value by a strict grammar.
The two values feed a three-way decision rule.

### 3.4 Amount grammars and decision rule
**Figures.** An optional currency marker (`Rs`, `Rs.`, `PKR`), an integer without grouping or with international
(`75,450`) or South-Asian (`1,50,000`) grouping, an optional two-digit fraction and an optional `/-`. Anything else
(wrong grouping, other currencies, stray characters) returns no value.

**Words.** Units, tens, `hundred`, and Indian (crore, lakh, thousand) or international (million, thousand) scales used
in strictly decreasing order, with optional `rupees` at one end, optional `and … paisa` and optional `only`. There is
no spelling correction, fuzzy matching or segmentation: `fivethousandonly` returns no value.

**Decision.** `review` if either value is missing; otherwise `accept` if equal and `flag` if not. Values are compared
as exact decimals, and neither field is ever used to fill in the other. These rules deliberately trade coverage for
safety: an unparsable reading costs a human review, never a wrong `accept`.

## 4. Dataset Description
### 4.1 Standard sets
Table 1 lists the evaluation sets. Smaller sets used only for feasibility checks (9 crops handwritten by the team) are
not part of the evaluation and are not distributed.

### 4.2 Size and splits
The 872 validated entries (854 unique images; 612 genuine, 260 synthetic) were split by source group (GNHK page, CVL
writer, cheque) into **dev (251)** and **locked test (621)** before any experiment. The test split holds D1 160, D4
210, D5 69 (43 numeric, 26 words) and D6 182; 603 are recognition-eligible (18 blank synthetic fields are reported,
not scored). There are 216 amount pairs on test (52 GNHK constructed, 164 synthetic); 18 synthetic pairs without a
verified label are excluded from pair metrics.

### 4.3 Preparation and quality control
Crops come from dataset annotations (word polygons, field boxes); synthetic field boxes are fixed per template.
Ground-truth values are derived independently of the parsers, and blank fields are excluded from recognition
metrics. A duplicate audit (pixel hashes and ink overlap) of 227 candidates found no true duplicates across splits.
Known limitations: there are no genuine handwritten cheques; CVL contains only 10 distinct strings and inferred writer
ids; constructed pairs reuse crops; synthetic templates and fonts are shared across splits.

<p class="tcap wide"><b>Table 1.</b> Evaluation sets (frozen manifests).</p>

| Set | Source | Licence | Content |
|---|---|---|---|
| D1 | GNHK [4] test split (Hugging Face mirror, pinned revision) | CC-BY-4.0 | genuine handwritten English words |
| D4 | CVL Digit Strings [13] (Zenodo 1492173) | CC-BY-NC-4.0 | genuine handwritten digit strings (10 fixed strings, many writers) |
| D5 | GNHK [4] number words and numbers | CC-BY-4.0 | genuine numeric and amount-word crops; used to construct amount pairs |
| D6 | Hugging Face `arunchincheti/cheques_data` [14] (pinned) | Apache-2.0 declared | **synthetic**, font-rendered cheques; amount-field crops |

### 4.4 Challenging and failure-case subsets
**Curated hard cases.** Small font-rendered synthetic figures, multi-word synthetic written amounts, blank fields, and
genuine constructed matching and mismatching pairs.

**Stress-test split.** 3,675 paired variants of the 245 clean dev inputs under contrast, illumination, blur, noise and
low resolution at three severities (Figure 2), generated deterministically with a per-variant seed. The images are
included in the dataset package. When regenerated for submission with the frozen generator, 3,549 of 3,675 were
byte-identical to the evaluated images; the other 126 (all blur) differ in bytes, most likely from CPU-dependent
floating-point arithmetic in the Gaussian filter, and are marked in the package manifest. The results below were
computed on the original images.

<figure class="wide"><img src="repo:artifacts/M6/figures/severity3_legibility_grid.png" style="width:100%"><figcaption><b>Figure 2.</b>
Stress-test examples at the highest severity (clean, low resolution, blur, illumination, contrast, noise) for a GNHK
word, a CVL digit string, a synthetic figures field and a synthetic words field.</figcaption></figure>

**Diagnostic inputs.** 302 inputs for rescaling, rule-line removal and oracle word segmentation.

### 4.5 Ethics
Public datasets are used and redistributed under their licences, checked at the source on 6 Dec 2026: GNHK CC-BY-4.0
(official GoodNotes repository), CVL Digit Strings CC-BY-NC-4.0 (Zenodo/DataCite record; non-commercial only) and
`cheques_data` Apache-2.0 (declared on its Hugging Face card). GNHK and synthetic images are redistributed as crops of
the originals (a change, which the licences require us to state); CVL images are unchanged copies. No personal or bank
data appear. Samples handwritten by team members were used for feasibility checks only and are not distributed.
Synthetic data are labelled as synthetic everywhere.

## 5. Failure Analysis and Limitation Exploration
All analysis in this section uses development data only; the test split was not opened until Section 8.

### 5.1 Clean baseline
Genuine handwriting is read reasonably, but synthetic cheque fields fail almost completely (Table 2), and all 72
synthetic dev pairs go to review.

<p class="tcap"><b>Table 2.</b> Clean baseline on dev (exact transcription and CER).</p>

| Set (dev) | Exact | CER |
|---|---|---|
| D1 GNHK words | 34/80 | 0.305 |
| D4 CVL digits | 38/90 | 0.185 |
| D6 synthetic fields | 0/72 | 0.87–0.99 |

### 5.2 Where and why it fails
**Text height.** Inputs under 32 px tall (after the upstream transform) had CER 0.892; 64–127 px had 0.216
(Figure 3). Enlarging small synthetic figures 4× recovered 5/8 exactly (CER 0.91 → 0.41), but enlarging genuine CVL
digits hurt them (4/8 → 1/8 at 2×, 0/8 at 4×) and very large GNHK crops were also worse (Figure 4, left). The model
has an optimal text-height range; uniform rescaling cannot serve both groups.

<figure><img src="repo:artifacts/M6/figures/error_vs_geometry.png" style="width:100%"><figcaption><b>Figure 3.</b>
Per-sample CER on clean dev data against estimated ink height after the upstream transform (log scale). Most synthetic
fields (red, purple) lie below 20 px with CER near 1; genuine sets are read well at larger heights, and very tall GNHK
crops degrade again.</figcaption></figure>

**Image corruptions.** Only severe levels hurt genuine text, contrast most (D4 CVL ΔCER +0.290, 95% CI [0.12, 0.46]);
mild levels stayed within noise (Figure 5). Figure 6 shows the largest paired errors.

**Multi-word lines.** All 37 multi-word dev lines (synthetic written amounts) failed (CER 0.871). Oracle word crops
helped only together with enlargement (CER 0.46 at 2×), and automatic segmentation matched word counts on 0/8 lines
(Figure 4, centre).

**Rule lines.** Removing printed lines did not help, because it erases touching strokes (Figure 4, right).

**Domain.** Synthetic words stayed at 0/8 exact even with enlargement and oracle segmentation, consistent with a
font-domain gap that we cannot separate from scale with these data.

<figure class="wide"><img src="repo:artifacts/M6/figures/diagnostics.png" style="width:100%"><figcaption><b>Figure 4.</b>
Diagnostics (n = 8 per cell). Left: uniform 2× and 4× enlargement helps synthetic figures but hurts genuine D1 and D4.
Centre: multi-word lines improve only with oracle segmentation plus enlargement. Right: rule-line removal does not
help.</figcaption></figure>

<figure class="wide"><img src="repo:artifacts/M6/figures/degradation_heatmap.png" style="width:100%"><figcaption><b>Figure 5.</b>
Paired CER change against the clean input for each corruption and severity on dev (3,675 variants). Severe blur and
contrast loss hurt genuine words and digits; mild levels have little effect.</figcaption></figure>

<figure><img src="repo:artifacts/M6/figures/examples_largest_paired_errors.png" style="width:100%"><figcaption><b>Figure 6.</b>
Visual failure examples: the largest paired errors under stress (left clean, right corrupted, with ground truth and
baseline prediction). Even clean synthetic word lines are misread.</figcaption></figure>

**Diagnosis.** The most actionable failure is a mismatch between the text height in cheque fields and the height the
recogniser expects, and the fix must adapt per crop.

## 6. Proposed Solution and System Improvement: Adaptive Text-Height Normalisation (ATHN)
### 6.1 Technical rationale
Section 5 shows that the frozen recogniser has a preferred text-height range and that cheque figures fall far below
it, while genuine handwriting is mostly inside it. A fixed enlargement repairs one group and damages the other, so the
correction must be decided per crop from the image itself. ATHN estimates text height without labels and rescales
only crops whose estimate lies outside a band around the preferred range.

### 6.2 Algorithm
For each crop, before the unchanged LoGo-HTR pipeline:
1. **Estimate text height.** Otsu [15] binarisation; remove long straight strokes (at least half the crop's width or
   height; printed rules); keep 8-connected components shaped like characters (area ≥ max(4, 10⁻⁴·h·w), height 3 px
   to 0.95·h, width ≤ 0.9·w); take the 80th percentile of their heights (Eq. 2). Near-uniform crops, extreme ink
   fractions or no surviving components give no estimate and the crop passes unchanged.
2. **Decide.** If the estimate lies in the band [24, 72] px, leave the crop unchanged.
3. **Resize.** Otherwise scale isotropically by 48 / estimate, clamped to [0.5, 4.0] (Eq. 3), capped so the result
   stays within the upstream size limits, every side ≥ 16 px, skipping changes under 5%. Cubic interpolation to
   enlarge, area to shrink.
4. **Recognise** with the unchanged upstream transform, checkpoint and beam search.

<div class="eq"><math display="block"><mrow><mover><mi>h</mi><mo>^</mo></mover><mo>=</mo><msub><mi>P</mi><mn>80</mn></msub><mo>(</mo><mo>{</mo><msub><mi>h</mi><mi>k</mi></msub><mo>:</mo><mi>k</mi><mo>∈</mo><mi>𝒦</mi><mo>}</mo><mo>)</mo></mrow></math><span class="eqno">(2)</span></div>

<div class="eq"><math display="block"><mrow><mi>s</mi><mo>=</mo><mrow><mo>{</mo><mtable columnalign="left"><mtr><mtd><mn>1</mn><mo>,</mo></mtd><mtd><mn>24</mn><mo>≤</mo><mover><mi>h</mi><mo>^</mo></mover><mo>≤</mo><mn>72</mn></mtd></mtr><mtr><mtd><mi>clip</mi><mo>(</mo><mn>48</mn><mo>/</mo><mover><mi>h</mi><mo>^</mo></mover><mo>,</mo><mspace width="0.2em"/><mn>0.5</mn><mo>,</mo><mspace width="0.2em"/><mn>4.0</mn><mo>)</mo><mo>,</mo></mtd><mtd><mtext>otherwise</mtext></mtd></mtr></mtable></mrow></mrow></math><span class="eqno">(3)</span></div>

Here 𝒦 is the set of character-like components and h<sub>k</sub> their bounding-box heights. The final scale is then
limited by the upstream caps (height ≤ 256 px, width ≤ 1024 px) and the 16 px minimum side.

### 6.3 Training-free preprocessing, not fine-tuning
ATHN has no learned parameters and uses no labels, field types or dataset names. It does not add layers, change the
architecture, update weights or fine-tune; only the pixels given to the frozen model change. Table 3 sets out the
distinction from fine-tuning, which matters for interpreting the results. LoGo-HTR is a representation-learning and
training method; ATHN is a training-free input adaptation for deploying such a model in a new domain. Its median cost
is 1.3 ms per crop.

<p class="tcap"><b>Table 3.</b> ATHN compared with fine-tuning.</p>

| | ATHN (this work) | Fine-tuning / domain adaptation |
|---|---|---|
| Model weights | unchanged (hash-checked checkpoint) | updated |
| Labelled target data | none | required (or pseudo-labels) |
| Training compute | none | GPU training |
| What changes | input pixels (resize only) | the model |
| Reversible per request | yes (baseline mode = identity) | no |

### 6.4 Selection protocol and ablations (dev only)
A selection protocol with a primary objective (exact synthetic numeric values), guardrails on genuine sets and a
success rule was hashed before any selection run. Table 4 lists the candidates and ablations on all 251 dev entries.
P1-A was selected and frozen (commit f836129) before the test split was opened. The ablations show that adaptivity is
what protects genuine text (B1), and that shrinking oversized GNHK crops is where the D1 gain comes from (P1-D). A
word-segmentation variant (P2) lowered written-line CER from 0.779 to 0.371 but produced 1 correct value of 37 and was
rejected by the frozen rule.

## 7. Implementation Details
**Environment.** Python 3.11, PyTorch on CPU and OpenCV, with pinned requirements. A setup script builds the virtual
environment, fetches and hash-checks the upstream code and checkpoint, and runs the tests. A guard script verifies
1,174 frozen files against SHA-256 values, and a pre-commit hook refuses changes to them.

**ATHN.** Under 50 lines of OpenCV/NumPy (Otsu threshold, morphological opening for rule lines, connected components,
`cv2.resize`). The frozen configuration is stored as JSON and loaded by the backend.

<p class="tcap wide"><b>Table 4.</b> ATHN candidates and ablations on dev. Bold: selected configuration.</p>

| Config | Role | D1 exact / CER | D4 exact / CER | D6 numeric value-exact (n = 35) | Guardrails |
|---|---|---|---|---|---|
| B0 | baseline | 34 / 0.305 | 38 / 0.185 | 0 | reference |
| B1 | uniform 2× (ablation) | 27 / 0.446 | 19 / 0.290 | 7 | fail |
| **P1-A** | band 24–72, target 48 | **36 / 0.292** | **36 / 0.197** | **18** | **pass** |
| P1-B | band 32–64, target 48 | 34 / 0.292 | 34 / 0.206 | 18 | fail (D4) |
| P1-C | band 20–90, target 40 | 34 / 0.300 | 38 / 0.185 | 14 | pass |
| P1-D | enlarge only (ablation) | 34 / 0.321 | 36 / 0.197 | 18 | pass, not selectable |

**Backend.** A FastAPI service wraps one engine that serves both modes, with endpoints `GET /health`,
`GET /api/model-info`, `POST /api/recognize`, `POST /api/verify` and `GET /api/benchmark` (saved test results only).
It has bounded concurrency, a capped queue wait and a 120 s request timeout (a running beam search cannot be
interrupted, so it keeps its slot). Unit, real-checkpoint integration and evaluation-audit tests (54) pass.

**Frontend.** React, TypeScript and Vite. Workflows: full cheque (suggested amount boxes the user checks and redraws,
with exact crop previews), two field crops, single-field recognition with a Baseline-vs-ATHN comparison, research
benchmark, session export, and an assistant that answers only from cited project sources.

**Deployment.** The frozen backend runs on an Azure VM (Standard D2as v4) behind nginx with HTTPS (Let's Encrypt),
rate limits, CORS and origin checks, managed by systemd; the frontend is hosted on Vercel and calls the backend over
HTTPS. Production acceptance was run with fresh inference (6 Dec 2026, 14 checks).

**Evaluation code.** Frozen metric code (failure-aware CER/WER, strict value parsers), a cluster bootstrap and an
exact McNemar test; every reported number is re-checked against the saved results by a script (40/40 match).

## 8. Experiments, Comparative Evaluation and Results
### 8.1 Design
Both methods run once on the same 621 locked test entries; nothing was tuned afterwards. **Metrics:** failure-aware
CER (Eq. 4) and WER (a failed call counts as an empty prediction; none failed), exact transcription, exact value under
the strict grammars, pair decisions, and latency per unique input. **Statistics:** a cluster bootstrap over source
groups (GNHK page, CVL writer, cheque; 10,000 resamples, seed 20261126) [17] gives 95% intervals of CER and
exact-count changes, and exact two-sided McNemar tests [16] are applied to discordant items (Eq. 5). There is no
multiplicity correction; p-values are descriptive.

<div class="eq"><math display="block"><mrow><mtext>CER</mtext><mo>=</mo><mfrac><mrow><munder><mo>∑</mo><mi>i</mi></munder><mi>d</mi><mo>(</mo><msub><mover><mi>y</mi><mo>^</mo></mover><mi>i</mi></msub><mo>,</mo><msub><mi>y</mi><mi>i</mi></msub><mo>)</mo></mrow><mrow><munder><mo>∑</mo><mi>i</mi></munder><mo stretchy="false" lspace="0.1em" rspace="0">|</mo><msub><mi>y</mi><mi>i</mi></msub><mo stretchy="false" lspace="0" rspace="0.1em">|</mo></mrow></mfrac></mrow></math><span class="eqno">(4)</span></div>

<div class="eq"><math display="block"><mrow><mi>p</mi><mo>=</mo><mo>min</mo><mrow><mo>(</mo><mn>1</mn><mo>,</mo><mspace width="0.3em"/><mn>2</mn><munderover><mo>∑</mo><mrow><mi>k</mi><mo>=</mo><mn>0</mn></mrow><mrow><mo>min</mo><mo>(</mo><mi>b</mi><mo>,</mo><mi>c</mi><mo>)</mo></mrow></munderover><mrow><mo>(</mo><mfrac linethickness="0"><mrow><mi>b</mi><mo>+</mo><mi>c</mi></mrow><mi>k</mi></mfrac><mo>)</mo></mrow><msup><mn>2</mn><mrow><mo>−</mo><mo>(</mo><mi>b</mi><mo>+</mo><mi>c</mi><mo>)</mo></mrow></msup><mo>)</mo></mrow></mrow></math><span class="eqno">(5)</span></div>

In Eq. 4, d is the character edit distance between prediction ŷ<sub>i</sub> and ground truth y<sub>i</sub>; insertions
count, so CER can exceed 1. In Eq. 5, b and c are the numbers of items improved and regressed by ATHN.

### 8.2 Recognition (locked test)
Table 5 and Figures 7–8 give the comparison. Exact *values* under the strict grammars: synthetic numeric 0/77 → 17/77
(parseable 5 → 49); D4 97/210 both; D5 numbers 27/43 → 30/43; D5 words 15/26 → 16/26; synthetic written 0/87 both.

<p class="tcap wide"><b>Table 5.</b> Baseline vs ATHN on the locked test split. ΔCER = ATHN − baseline with 95% cluster-bootstrap CI.</p>

| Subset (eligible n) | CER base → ATHN | ΔCER [95% CI] | Exact base → ATHN | Improved / regressed | McNemar p |
|---|---|---|---|---|---|
| D1 GNHK words (160) | 0.296 → 0.252 | −0.044 [−0.095, 0.005] | 73 → 78 | 11 / 6 | 0.332 |
| D4 CVL digits (210) | 0.141 → 0.143 | +0.002 [−0.003, 0.009] | 97 → 97 | 2 / 2 | 1.0 |
| D5 GNHK numbers (43) | 0.412 → 0.353 | −0.059 [−0.160, 0.035] | 27 → 30 | 4 / 1 | 0.375 |
| D5 GNHK words (26) | 0.242 → 0.221 | −0.021 [−0.109, 0.132] | 11 → 12 | 2 / 1 | 1.0 |
| **D6 synthetic numeric (77)** | **1.014 → 0.599** | **−0.414 [−0.534, −0.296]** | **0 → 17** | **17 / 0** | **1.5e-05** |
| D6 synthetic written (87) | 0.923 → 0.827 | −0.095 [−0.210, 0.043] | 0 → 0 | 0 / 0 | 1.0 |
| All genuine (439) | | −0.015 [−0.036, 0.002] | | 19 / 10 | 0.136 |

<figure class="wide"><img src="repo:artifacts/M8/figures/test_cer_exact.png" style="width:90%"><figcaption><b>Figure 7.</b>
Aggregate failure-aware CER (left) and exact-match rate (right) per subset on the locked test split, baseline vs
ATHN.</figcaption></figure>

<figure><img src="repo:artifacts/M8/figures/test_cer_delta_ci.png" style="width:100%"><figcaption><b>Figure 8.</b>
Paired CER change (ATHN − baseline) with 95% cluster-bootstrap intervals. Only the synthetic numeric interval excludes
zero.</figcaption></figure>

### 8.3 Qualitative comparison
Figure 9 shows selected demonstration crops before and after ATHN with the outputs recorded from the deployed system.
They illustrate behaviour, including a failure; they are not evaluation evidence, and the synthetic crops are not
real cheques.

### 8.4 Amount verification
Table 6 and Figure 10 give the pair decisions. Over all 198 labelled pairs, correct automatic decisions improved for 6
pairs and regressed for 2 (McNemar p = 0.289). On synthetic pairs, a flag-or-review recall of 1.0 is produced by
routing everything to review, not by detection.

<p class="tcap wide"><b>Table 6.</b> Pair decisions on the locked test split.</p>

| Subset | Method | Accept / flag / review | Incorrect acceptance | Incorrect rejection | Decision coverage |
|---|---|---|---|---|---|
| GNHK constructed (52) | Baseline | 11 / 13 / 28 | 0.000 | 0.115 | 46.15% |
| GNHK constructed (52) | ATHN | 12 / 15 / 25 | 0.000 | 0.077 | 51.92% |
| Synthetic labelled (146) | both | 0 / 0 / 146 | 0.000 | 0.000 | 0% |

### 8.5 Runtime
Median latency per input rose from 0.251 s to 0.294 s, and p95 from 1.04 s to 19.0 s (Figure 11). ATHN resized 290 of
621 inputs. The tail comes from enlarged synthetic written lines, where the decoder generates long hallucinated
sequences: 5 inputs exceeded 120 s (maximum 419 s).

## 9. Discussion, Trade-offs and Remaining Limitations
### 9.1 Statistical interpretation
The synthetic numeric gain is large and consistent (17 improvements, 0 regressions), and its CER interval excludes
zero; ATHN removes the scale failure diagnosed in Section 5. On genuine handwriting every interval includes zero. The
data are consistent with no measurable harm and possibly a small gain; they do **not** demonstrate an improvement, and
non-significance does **not** show that the methods are equivalent; p-values are descriptive (Section 8.1).

<figure class="wide"><img src="build:fig_qualitative.png" style="width:76%"><figcaption><b>Figure 9.</b> Before/after
examples (recorded outputs of the deployed system). Rows 1–2: small synthetic figures are enlarged about 3–4× and
become readable. Row 3: a genuine CVL string inside the band is left unchanged and read correctly by both. Row 4: a
genuine string is shrunk and both methods misread it (ATHN is not better everywhere).</figcaption></figure>

<figure class="wide"><img src="repo:artifacts/M8/figures/test_pair_decisions.png" style="width:92%"><figcaption><b>Figure 10.</b>
Amount-pair decisions on the locked test split. Genuine constructed pairs gain automatic decisions; all synthetic
pairs remain in review because their written amounts are unreadable.</figcaption></figure>

<figure><img src="repo:artifacts/M8/figures/test_latency.png" style="width:100%"><figcaption><b>Figure 11.</b>
Latency per unique test input on CPU (log scale). The median barely changes; the long tail under ATHN comes from
enlarged multi-word lines.</figcaption></figure>

### 9.2 Trade-offs
**Coverage vs safety.** Strict grammars and the three-way rule keep incorrect acceptance at zero on the genuine pairs
but send many pairs to review.

**Accuracy vs latency.** ATHN costs about 1.3 ms per crop, but enlarging long multi-word lines lets the decoder produce
long sequences, which creates the latency tail.

**No training vs ceiling.** Keeping the model frozen makes the method cheap, reversible and auditable, but it cannot
fix errors that need new knowledge, such as reading multi-word synthetic amounts.

### 9.3 Reliability work after the locked evaluation
These investigations came after the locked evaluation and do not change or add to the results in Section 8.

**Input safeguards.** Single-field images uploaded as whole cheques produced nonsensical automatic boxes. A shape rule
(≥ 3× wider than tall, or < 120 px tall) now shows a warning instead; on the project's images it flagged 0/1,376
cheques and 182/205 non-cheque inputs. Boxes outside the model's aspect-ratio limit (1/64 to 17), which crashed the
upstream transform with an HTTP 500, are refused before inference.

**Missing spaces.** The model is word-level, so multi-word amounts often come back as `Fivethousandonly`. A
space-insertion module accepts a reading only if exactly one segmentation forms a valid amount and never changes a
letter. On development data it added no parsed values (0 of 37 synthetic lines) and no false amounts (0 of 30 GNHK
lines). It is disabled in production; its pre-registered evaluation on new genuine samples has not been possible
because no new samples were collected.

**Decoder alternatives (rejected).** The bidirectional beam search scores 20 hypotheses and returns one. We retrieved
all 20 without modifying the model (best hypothesis identical to the deployed output on 40/40 crops) and tested a
pre-registered rule: if the top reading does not parse, use the single valid amount among the alternatives. On 40
synthetic dev figure crops it added one correct and one wrong value (top-1 8 correct / 17 wrong → 9 / 18), so it was
rejected. The correct value appeared among the alternatives for 20 crops, but 18 of those had 3–17 different valid
amounts to choose from; selecting among them would require the other field or a calibrated confidence, both of which
the design forbids. The run was stopped after 10 cheques because of time (written lines were slow); no written
alternative parsed in those 10.

### 9.4 Remaining limitations
- The only significant gain is on font-rendered synthetic figures; no genuine handwritten cheques were available.
- Written amounts on synthetic cheques remain unreadable (0/87), so automatic verification there is unavailable.
- Wrong characters, multi-word and multi-line amounts, and missing decimal separators are not fixed; the system routes
  them to review or, if both fields are misread consistently, can still be wrong.
- Not all misclassification errors are resolved: automatic field boxes can be wrong (users must check them), and a
  misread digit can still cause a false `flag` (for example, a genuine `2` / `two` pair flagged because the `2` was read
  as `7`).
- ATHN has a latency tail on enlarged long lines (up to 419 s on CPU).
- Small genuine subsets (D5: 43 and 26 items) give wide intervals; CVL writer ids are inferred; one CPU, one run.
- The training data of the checkpoint are not fully known; domain overlap cannot be ruled out or confirmed.

## 10. Conclusion and Future Work
A frozen, general-purpose self-supervised HTR model can be deployed for cheque amount consistency checking without
any training, provided its input matches the scale it expects. ATHN, a training-free adaptive rescaling, removes the
scale failure on small cheque figures (0/77 → 17/77 exact values on locked synthetic test data) without measurable
harm on genuine handwriting, and the strict grammars keep incorrect acceptances at zero on the genuine pairs we could
test. Written amounts and multi-word lines remain the main open problem.

**Future work.** (i) Evaluate on consented genuine handwritten amounts collected under the existing protocol
(writer-disjoint splits, negatives, mismatching pairs), including the disabled space-insertion module. (ii) Apply
ATHN to numeric fields only, which would avoid the latency tail (a new method requiring fresh dev selection). (iii) A
field detector for arbitrary cheque layouts. (iv) Where training is permitted, adapt the decoder to amount vocabulary
and multi-word lines.

## References
<ol class="refs">
<li>S. Mitra, A. Mondal, C. V. Jawahar. Learning Beyond Labels: Self-Supervised Handwritten Text Recognition. In <i>Proc. IEEE/CVF Winter Conference on Applications of Computer Vision (WACV)</i>, 2026, pp. 6653–6663.</li>
<li>U.-V. Marti, H. Bunke. The IAM-database: an English sentence database for offline handwriting recognition. <i>International Journal on Document Analysis and Recognition (IJDAR)</i>, 5(1):39–46, 2002.</li>
<li>E. Grosicki, H. El-Abed. ICDAR 2011 – French handwriting recognition competition. In <i>Proc. International Conference on Document Analysis and Recognition (ICDAR)</i>, 2011, pp. 1459–1463.</li>
<li>A. W. C. Lee, J. Chung, M. Lee. GNHK: A dataset for English handwriting in the wild. In <i>Proc. ICDAR</i>, 2021, pp. 399–412.</li>
<li>S. Cascianelli, V. Pippi, M. Maarand, M. Cornia, L. Baraldi, C. Kermorvant, R. Cucchiara. The LAM dataset: A novel benchmark for line-level handwritten text recognition. In <i>Proc. International Conference on Pattern Recognition (ICPR)</i>, 2022.</li>
<li>D. Bautista, R. Atienza. Scene text recognition with permuted autoregressive sequence models. In <i>Proc. European Conference on Computer Vision (ECCV)</i>, 2022, pp. 178–196.</li>
<li>A. Aberdam, R. Litman, S. Tsiper, O. Anschel, R. Slossberg, S. Mazor, R. Manmatha, P. Perona. Sequence-to-sequence contrastive learning for text recognition. In <i>Proc. IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)</i>, 2021, pp. 15302–15312.</li>
<li>M. Yang, M. Liao, P. Lu, J. Wang, S. Zhu, H. Luo, Q. Tian, X. Bai. Reading and writing: Discriminative and generative modeling for self-supervised text recognition. In <i>Proc. 30th ACM International Conference on Multimedia</i>, 2022, pp. 4214–4223.</li>
<li>J. Zbontar, L. Jing, I. Misra, Y. LeCun, S. Deny. Barlow Twins: Self-supervised learning via redundancy reduction. In <i>Proc. International Conference on Machine Learning (ICML)</i>, 2021, pp. 12310–12320.</li>
<li>G. Huang, Z. Liu, L. van der Maaten, K. Q. Weinberger. Densely connected convolutional networks. In <i>Proc. CVPR</i>, 2017.</li>
<li>W. Zhao, L. Gao. CoMER: Modeling coverage for Transformer-based handwritten mathematical expression recognition. In <i>Proc. ECCV</i>, 2022, pp. 392–408.</li>
<li>A. Vaswani, N. Shazeer, N. Parmar, J. Uszkoreit, L. Jones, A. N. Gomez, Ł. Kaiser, I. Polosukhin. Attention is all you need. In <i>Advances in Neural Information Processing Systems (NeurIPS)</i>, 2017.</li>
<li>M. Diem, S. Fiel, A. Garz, M. Keglevic, F. Kleber, R. Sablatnig. ICDAR 2013 competition on handwritten digit recognition (HDRC 2013). In <i>Proc. ICDAR</i>, 2013, pp. 1454–1459. Data: CVL Digit Strings, Zenodo, doi:10.5281/zenodo.1492173 (CC-BY-NC-4.0).</li>
<li>arunchincheti/cheques_data. Synthetic cheque dataset, Hugging Face Hub, revision cd990264 (Apache-2.0 declared).</li>
<li>N. Otsu. A threshold selection method from gray-level histograms. <i>IEEE Transactions on Systems, Man, and Cybernetics</i>, 9(1):62–66, 1979. doi:10.1109/TSMC.1979.4310076.</li>
<li>Q. McNemar. Note on the sampling error of the difference between correlated proportions or percentages. <i>Psychometrika</i>, 12(2):153–157, 1947. doi:10.1007/BF02295996.</li>
<li>B. Efron, R. J. Tibshirani. <i>An Introduction to the Bootstrap</i>. Chapman &amp; Hall, New York, 1993. ISBN 0-412-04231-2.</li>
</ol>

## Appendix A. Reproducibility and Disclosure
**Code and data.** https://github.com/Hasee10/ChequeVerify (baseline and proposed modes in one engine;
`mode=baseline` is the unchanged upstream pipeline); live system https://cheque-verify-beta.vercel.app;
`ChequeVerify_dataset.zip` (evaluation sets, manifests, stress-test split with its generator and manifest, checksums,
dataset README).

**Integrity.** Research results were frozen before the application work; 1,174 frozen files are verified by SHA-256,
and every number in this report is re-checked against the saved results (40/40).

**AI assistance.** The course instructor permits AI assistance. An AI coding assistant (Claude) was used for code,
analysis scripts and drafting; the team reviewed the work and is responsible for every statement. The LoGo-HTR paper's
text is not reproduced here.
