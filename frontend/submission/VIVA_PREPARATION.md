# Viva preparation

Short answers the team should be able to give in its own words. Numbers come from the frozen artifacts named in
brackets; do not round them differently.

## 1. What is the project?
ChequeVerify reads the two handwritten amounts on a cheque, the figures and the words, with a frozen handwriting
recogniser, converts each to a value with strict grammars, and reports `accept` (equal), `flag` (different) or `review`
(one value could not be read). It is a discrepancy check. It does not authenticate cheques, verify signatures or detect
fraud.

## 2. Original method vs our contribution
| | LoGo-HTR (the paper, unchanged) | Ours |
|---|---|---|
| What | Word-level handwritten text recogniser trained with self-supervised pretraining; transformer decoder with bidirectional beam search (beam 10) | ATHN, a preprocessing step before the unchanged model; application, strict amount grammars, decision rule, evaluation |
| Weights | Published checkpoint `25db3a51…`, 6,385,537 parameters [M3_A] | None changed. No training, fine-tuning or added layers |
| Where | `third_party/LoGoHTR` (pinned commit 9eaea5fe) | `scripts/athn.py`, `backend/`, `frontend/` |

**ATHN in one breath:** estimate the text height from connected ink components (80th percentile, after removing long
printed rules); if it is outside 24–72 px, resize the crop by 48 / height (scale clamped 0.5–4.0, upstream size limits
respected); otherwise leave it untouched. It has no learned parameters and uses no labels or field types [M7].

**Why it is preprocessing, not fine-tuning:** no gradient, no loss, no weight update. The model's input changes, the
model does not. (The upstream loader prints "parameters are un-frozen (trainable)"; that message only sets a flag at
load time. Inference runs under `torch.inference_mode()` with no optimiser.)

## 3. Why ATHN? (failure analysis → fix)
M6 tested 3,675 paired stress variants [M6]. Synthetic numeric amounts failed completely (0/35 on dev) because their
text is about 14 px tall where the model sees genuine text near 45 px. Enlarging them 4× recovered 5 of 8, but enlarging
everything 2× hurt genuine CVL digits (4/8 → 1/8). So the resize must be adaptive: ATHN resizes only when the measured
height is outside the band. Selected on dev only, frozen before the test run (commit f836129).

## 4. Results (locked test, run once, 621 entries) [M8]
- Synthetic figures: exact value 0/77 → 17/77; CER 1.014 → 0.599 (95% CI of change −0.534 to −0.296; McNemar p = 1.5e-05).
- Genuine handwriting (439 items): CER change −0.015 (95% CI −0.036 to 0.002); 19 exact improvements vs 10 regressions,
  McNemar p = 0.136. **Not statistically significant**, and that does **not** show the two methods are equivalent.
- GNHK constructed pairs (52): automatic decisions 24 → 27 (coverage 46.15% → 51.92%); incorrect acceptance 0 in both.
- Synthetic written amounts: 0/87 for both methods; all 146 labelled synthetic pairs go to review.
- Cost: median latency 0.251 → 0.294 s, but a heavy tail: 5 enlarged synthetic written lines took over 120 s.

Keep separate: **recognition accuracy** (CER, exact text) vs **parsing accuracy** (exact monetary value under the strict
grammar). A reading can be close in CER and still give no value, e.g. `Fivethousandonly` has no spaces.

## 5. Likely questions
- **Is the 17/77 gain real?** On synthetic font-rendered data, yes (17 improved, 0 regressed). It shows the scale
  failure is fixed; it does not show real-cheque accuracy.
- **Why not fine-tune?** Out of scope by the project rules (frozen checkpoint, no training data of real cheques, CPU only).
  ATHN shows how far a training-free input fix goes.
- **Is the beam score a confidence?** No. It is an uncalibrated log-probability, used only to rank hypotheses.
- **Why strict grammars?** A lenient parser could turn a misreading into a wrong amount and a false `accept`. Strictness
  sends uncertain cases to review: 0 incorrect acceptances on the 52 GNHK pairs.
- **What about multi-word written amounts?** The model is word-level; long lines often come out without spaces or
  garbled. A word-segmentation wrapper (M7 P2) lowered written-line CER 0.779 → 0.371 on dev but gave 1 correct value of
  37, so it was rejected by the frozen rule. A space-insertion module now exists only as an optional, disabled feature
  awaiting independent genuine evaluation (see `FINAL_RECOGNITION_REPORT.md`).
- **Did you look at the test set while developing?** No. Dev/test split frozen in M4; ATHN frozen before M8; M8 run once.
- **Could the alternative beam hypotheses fix errors?** We checked (6 Dec, dev only): the decoder's 20 hypotheses
  often contain several different valid amounts, and picking one without using the other field is not possible
  reliably. Result in `FINAL_RECOGNITION_REPORT.md` §4.
- **What does `accept` prove?** Only that the two recognised values are equal. Two equal misreadings would also accept.
- **Architecture?** React/Vite frontend (Vercel) → HTTPS → nginx (rate limits, CORS) → FastAPI + frozen engine on an
  Azure D2as_v4 VM, one model call at a time per slot, 120 s timeout.

## 6. Failure categories (and what the application does)
| Category | Mitigation | Status |
|---|---|---|
| Single field uploaded as a whole cheque | warning, no automatic boxes, buttons to the right workflow | live |
| Wrong automatic box | boxes are suggestions; manual redraw; exact crop previews | live |
| Thin / invalid box | refused before inference (aspect 1/64–17, ≥ 8 px) | live |
| Missing spaces in words | diagnosis "spaces missing"; optional segmentation, disabled | evaluation pending |
| Wrong characters | none (model limitation); shown honestly, review when unparsable | limitation |
| Missing decimal separators | strict grammar refuses → review | limitation |
| Multi-line amounts | limitation; one crop per field | limitation |
| Slow inference | 120 s timeout, bounded queue | live |

## 7. More technical questions (FINAL-04)
**Q: Which part of LoGo-HTR is the paper's contribution, and which part did you use?** The paper contributes
self-supervised pretraining (local patch contrastive + global Barlow Twins losses) for a DenseNet encoder, followed by a
CoMER decoder trained with labels. We used only the released, already-trained recogniser for inference.

**Q: Why 24–72 px and 48 px?** Genuine text the model reads well sits near 45 px; synthetic figures near 14 px. Three
candidate bands were derived from dev text-height statistics and compared under a frozen protocol; P1-A (24–72,
target 48) had the best primary objective (18/35) while passing the genuine guardrails. Nothing was chosen on test.

**Q: Why the 80th percentile of component heights?** Characters vary in height (ascenders, digits vs lowercase); a
high percentile tracks the main character height while ignoring small specks and broken strokes. It is a fixed design
choice, not a learned value.

**Q: How do you know ATHN does not hurt genuine handwriting?** We do not claim it never does: on test, 10 genuine items
regressed and 19 improved, and CVL digits were level (97 → 97). The aggregate interval includes zero. The guardrails
on dev and the identity path (290 of 621 test crops were resized; the rest pass through unchanged and their predictions match the baseline exactly) limit
the risk.

**Q: Why is CER above 1.0 for synthetic figures?** CER counts insertions; a short ground truth read as a long string
gives more edits than reference characters.

**Q: What is the cluster bootstrap for?** Items from the same page, writer or cheque are correlated. Resampling whole
clusters (10,000 times) gives honest intervals; resampling items would make them too narrow.

**Q: Why McNemar?** Both methods are run on the same items, so the comparison is paired; McNemar uses only the
discordant items (improved vs regressed). We used the exact binomial form because counts are small.

**Q: Why not combine both fields to correct each other?** It would make agreement circular: a system that picks the
words reading matching the figures will always "agree". The two fields must be read independently.

**Q: The alternative-hypothesis experiment found the right answer half the time. Why reject it?** Because the right
answer was one of up to 17 valid amounts in the beam, and the rule had no legitimate way to choose: it added one wrong
value for each correct one. A false value in a verification system is worse than a review.

**Q: Why is space insertion disabled if it read `Fivethousandonly` correctly?** One example is not evidence. Its
acceptance criteria (no added wrong values, no false amounts on non-amounts, no added false agreements, ≥ 10-point gain
with p < 0.05, < 5 ms overhead) were fixed in advance and need new genuine samples that do not yet exist.

**Q: Did any of the post-research work change the reported results?** No. Sections 9–10 of the report are the M8 run,
unchanged. The reliability work is reported separately.

**Q: What happens if the backend is down during the demo?** The site shows that live requests are unavailable and keeps
the saved benchmark; the backend can also be started locally (DEMO_SCRIPT.md).

**Q: How is reproducibility ensured?** Pinned upstream commit and checkpoint hash, frozen manifests, protocols hashed
before inference, one-command setup, and a guard that checks 1,174 frozen files against SHA-256 values.
