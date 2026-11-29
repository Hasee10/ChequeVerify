# Baseline versus ATHN
category: methods

## method.baseline | The baseline preparation
sources: MODELINFO § "preprocessing"; M8R § **Baseline:** upstream transform only.
The baseline sends the crop through the upstream LoGo-HTR test transform only: {{fact:model.preprocessing}}. It is the released model exactly as its authors run it.

## method.athn | ATHN, adaptive text-height normalisation
sources: M7D § ## Method; M7C § "method_config"
ATHN is a training-free step added before the unchanged model. It estimates the text height from the pixels. A crop whose text is between {{fact:athn.band_lo}} and {{fact:athn.band_hi}} px tall is left alone; any other crop is resized toward {{fact:athn.target}} px, with the scale limited to {{fact:athn.min_scale}}–{{fact:athn.max_scale}}. It uses no labels, field types or dataset names. The frozen configuration is called {{fact:athn.id}}.

## method.why-athn | Why ATHN exists
sources: HANDOVER § These showed that the baseline fails on synthetic cheque fields mainly because their text is too small; M7D § ## Problem it targets
The failure analysis found that the baseline fails on the synthetic cheque fields mainly because their text is too small: about {{fact:diagnosis.synthetic_text_height_px}} px tall, against about {{fact:diagnosis.genuine_text_height_px}} px for genuine handwriting. A fixed enlargement helped the small text but damaged genuine digits, so ATHN resizes only crops whose estimated height falls outside a band.

## method.unchanged | What ATHN does not change
sources: M7D § ## What did not change; HANDOVER § no change to its weights, preprocessing or beam search
The checkpoint, its weights, the upstream transform, the dictionary and the beam search (beam {{fact:model.beam_width}}, maximum length {{fact:model.max_length}}) are identical for both preparations. Only the input crop may be resized. Nothing was retrained.

## method.selection | How the configuration was chosen
sources: M7D § ## Selection (frozen protocol, dev only); M7C § "selection_used"
The ATHN settings were chosen on the development split under a selection protocol written before any run. The locked test split was not read during selection; it was used once, for the final comparison.

## method.rejected | Alternatives that were rejected
sources: HANDOVER § Rejected alternatives, recorded as negative results; M7D § ## Word segmentation (P2): rejected
Two alternatives were tried and rejected. A uniform enlargement of every crop harmed genuine text. Word segmentation of written amounts lowered the character error rate but still did not yield correct values, so it failed the frozen adoption rule.

## method.default-mode | Which preparation the backend uses by default
sources: MODELINFO § "default_mode"; M7C § "backend_default_rule"; DEMO § run full verifications in baseline mode
When a request names no mode the backend uses `{{fact:model.default_mode}}` (ATHN), a rule declared before the final evaluation. The workspace lets you choose either. For live demonstrations the demo guide recommends the baseline for full verifications, because ATHN can be very slow on enlarged written lines.

## method.which-is-better | Is ATHN better than the baseline?
sources: M8R § ## Interpretation; HANDOVER § How to read these:
It depends on the data. On the synthetic numeric fields ATHN clearly helps. On genuine handwriting the measured change is small and not statistically significant, which does not show that the two methods are equivalent. ATHN does not make synthetic written amounts readable, and it is much slower on enlarged written lines. See the research results for the exact values.
