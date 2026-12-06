# Presentation content (12–14 minutes + live demo)

Slide-by-slide content for the .pptx. Numbers are checked by `verify_claims.py` (40/40). Figure paths are relative to
the repository root. Keep the wording on slides short; the detail belongs in the speaker notes.
Suggested split: speaker A slides 1–4, speaker B 5–8, speaker C 9–12, all for Q&A.

---

### 1. ChequeVerify — training-free cheque amount verification with a frozen HTR model
- Team names, course, date
- One line: *Do the handwritten figures and words on a cheque agree?*

**Notes (30 s):** Introduce the problem in one sentence and say upfront what the system is not: no signature or fraud
detection; only amount consistency.

### 2. The problem
- Each cheque states the amount twice: figures and words
- Disagreement or illegibility → manual review
- Goal: read both, convert to values, output **accept / flag / review**
- Out of scope: authenticity, signatures, fraud

**Notes (45 s):** `accept` means the two recognised values are equal, nothing more. Two equal misreadings would also
accept; the conservative grammar is how we keep that rare.

### 3. Baseline: LoGo-HTR (Mitra, Mondal, Jawahar, WACV 2026)
- Diagram (draw as boxes):
  `word image → DenseNet encoder (SSL-pretrained: local patch contrastive + global Barlow Twins) → CoMER Transformer decoder → bidirectional beam search → text`
- Released checkpoint, **6,385,537 parameters**, run unchanged on CPU
- Pinned upstream code, hash-checked weights, strict load 673/673 keys

**Notes (60 s):** The paper's contribution is self-supervised pretraining to reduce labelling. We use their released
recogniser as-is. We never train it. Our baseline = their inference pipeline exactly.

### 4. Pipeline and data
- Diagram: `cheque or crops → field boxes (suggested, user-checked) → [ATHN] → LoGo-HTR → strict grammars → decision`
- 872 validated entries (612 genuine, 260 synthetic); dev 251 / locked test 621
- GNHK (words, numbers), CVL (digit strings), synthetic cheques (font-rendered)
- No real cheques or bank data

**Notes (45 s):** Explain dev vs locked test: everything was designed on dev; test was opened once.

### 5. Failure analysis (dev only)
- 3,675 paired stress variants + 302 diagnostic inputs
- Synthetic cheque fields: 0/72 exact; genuine handwriting read reasonably
- **Root cause: text height.** Synthetic figures ~14 px; model reads ~45 px well
- 4× enlargement fixes synthetic figures (0/8 → 5/8) but **hurts** genuine digits (4/8 → 1/8 at 2×)
- Figures: `artifacts/M6/figures/error_vs_geometry.png`, `artifacts/M6/figures/diagnostics.png`

**Notes (75 s):** This slide justifies the method. A fixed resize helps one group and hurts the other, so the fix must
adapt per crop. Other factors (contrast, blur) only matter at severe levels; rule-line removal did not help.

### 6. Our method: Adaptive Text-Height Normalisation (ATHN)
- Estimate text height: Otsu → remove long rules → character-like components → 80th percentile
- Inside **24–72 px** → unchanged; otherwise scale by **48 / height** (0.5–4.0×)
- Then the **unchanged** upstream transform, checkpoint and beam search
- **Training-free:** no weights, no layers, no labels, no fine-tuning; 1.3 ms median

**Notes (75 s):** Stress the distinction: LoGo-HTR is a training method; ATHN changes the input, not the model. Nothing
learned, nothing tuned on test.

### 7. Selecting ATHN on dev (frozen protocol)
| Config | D6 numeric (n = 35) | Genuine guardrails |
|---|---|---|
| Baseline | 0 | — |
| Uniform 2× | 7 | **fail** (GNHK 34→27, CVL 38→19) |
| **ATHN P1-A** | **18** | **pass** |

- Protocol hashed before inference; P1-A frozen before the test run
- Word segmentation variant rejected (1 correct value of 37)

**Notes (45 s):** The uniform-2× ablation is the key evidence that adaptivity matters.

### 8. Results on the locked test (run once)
- Synthetic figures exact values **0/77 → 17/77** (17 improved, 0 regressed; p = 1.5e-05)
- Synthetic figures CER **1.0135 → 0.5993** (95% CI of change −0.534 to −0.296)
- Genuine handwriting (439): CER change −0.015 [−0.036, 0.002]; 19 vs 10; **p = 0.136, not significant**
- Figures: `artifacts/M8/figures/test_cer_exact.png`, `artifacts/M8/figures/test_cer_delta_ci.png`

**Notes (75 s):** Be precise: significant on synthetic figures only. On genuine handwriting the direction is
favourable but not significant, and that is not proof that the methods are equivalent.

### 9. Verification decisions
| GNHK constructed pairs (52) | Accept / flag / review | Coverage | Incorrect accept |
|---|---|---|---|
| Baseline | 11 / 13 / 28 | 46.15% | 0 |
| ATHN | 12 / 15 / 25 | 51.92% | 0 |
- Synthetic pairs: all 146 labelled pairs → review (written amounts 0/87 for both)
- Figure: `artifacts/M8/figures/test_pair_decisions.png`

**Notes (60 s):** Three more automatic decisions, still zero wrong acceptances. On synthetic cheques the words never
parse, so the system abstains; a recall of 1.0 there comes from abstention, not detection.

### 10. Cost and trade-offs
- Median latency 0.251 → 0.294 s per input
- Tail: p95 1.04 → 19.0 s; 5 inputs over 120 s (max 419 s) — enlarged long written lines
- Figure: `artifacts/M8/figures/test_latency.png`

**Notes (40 s):** The cost lands where ATHN does not help (long written lines). A natural next step is ATHN for figures
only, which would be a new method needing fresh dev selection.

### 11. System and deployment
- Diagram: `Browser (React/Vite on Vercel) → HTTPS → nginx (TLS, rate limits, CORS) → FastAPI + frozen engine (Azure VM, CPU)`
- Workflows: full cheque with checkable boxes, two crops, single field, Baseline vs ATHN, benchmark, export
- Safeguards: single-field warning, invalid-box refusal before inference, failure diagnosis, 120 s timeout
- 1,174 frozen files hash-checked; one-command setup

**Notes (45 s):** Then switch to the live demo (DEMO_SCRIPT.md, about 6 minutes).

### 12. Limitations and what we tried that did not work
- Written / multi-word amounts on cheques remain unreadable; errors are **not** all resolved
- Space insertion (`Fivethousandonly` → 5000): built, **disabled**, awaiting genuine evaluation
- Decoder alternatives: 20 hypotheses → rule added 1 correct **and 1 wrong** value → **rejected**
- No genuine cheques; small genuine subsets

**Notes (60 s):** Present negative results plainly; they show the evaluation is honest. The correct value was among the
alternatives half the time, but with up to 17 competing valid amounts and no way to choose without the other field.

### 13. Conclusion
- A frozen general HTR model can serve cheque amount checking **without training** if its input scale is right
- ATHN: 0/77 → 17/77 on synthetic figures, no measurable harm on genuine handwriting, zero wrong acceptances on genuine pairs
- Next: consented genuine amount samples; ATHN for figures only; field detection

**Notes (30 s):** Thank, invite questions.

---
**Diagram tips:** draw the pipeline diagrams with simple boxes and arrows in PowerPoint; do not reuse the paper's
Figure 2 without citation. Use the M6/M8 PNGs as-is (they were checked against the JSON).
