# Evaluation metrics
category: metrics

## metrics.cer | Character error rate (CER)
sources: FR § ### E.1 Datasets (`datasets`); M8R § Relative CER reduction
CER counts the character substitutions, deletions and insertions needed to turn the model's text into the reference, divided by the number of reference characters. Lower is better. Because insertions count, CER can exceed one (above one hundred percent) when the model adds many wrong characters, as the baseline did on the synthetic numeric fields.

## metrics.wer | Word error rate (WER)
sources: M8R § WER, base → ATHN:
WER is the same idea at the level of words: word substitutions, deletions and insertions divided by the number of reference words. Lower is better. A single wrong character makes a whole word wrong, so WER is usually higher than CER.

## metrics.exact | Exact transcription
sources: M8M § "exact_rate"; M8R § exact base → ATHN
An exact transcription means the model's text matches the reference completely. The exact rate is the number of exact transcriptions divided by the eligible items of that subset. Higher is better.

## metrics.value-exact | Correct value
sources: M8R § **Amount values** (strict grammar, Decimal comparison):; FR § value exact
A correct value means the text parsed under the strict amount grammar and the parsed decimal equals the reference value. It differs from exact transcription: a reading can match the value without matching every character, and a parseable reading can still be the wrong amount.

## metrics.parse-not-accuracy | Parsed is not the same as correct
sources: FE_DASH § Strict parse, not accuracy; API § `parse_status`: `parsed` or `unparseable`
A field that parses only satisfied the grammar; the value may still be wrong. The dashboard's fields-parsed counter therefore measures how often readings were well-formed in this tab, not how often they were right. Live requests have no ground truth, so the workspace never reports an accuracy for them.

## metrics.decisions | Decision metrics
sources: M8R § ## Amount-pair verification; FR § ### E.2 Pair decisions (`pairs`)
For amount pairs with a known relation: incorrect acceptance is the share of mismatched pairs that were accepted; incorrect rejection is the share of matching pairs that were flagged; the review rate is the share sent to review; decision coverage is the share decided automatically. A high recall for flag-or-review can simply come from sending everything to review, which is what happened on the synthetic pairs.

## metrics.intervals | Confidence intervals and significance
sources: M8R § **Statistics:**; HANDOVER § That is not proof that the two methods are equivalent
A confidence interval gives the range of changes consistent with the data. When it includes zero, as it does for genuine handwriting, the evaluation found no significant gain or harm. That does not prove the methods are equivalent; no equivalence or non-inferiority test was done.

## metrics.beam-score | The beam score is not a confidence
sources: API § It is not a calibrated confidence.; MODELINFO § score is an uncalibrated beam log-probability, not a confidence
Each reading carries `beam_log_probability`, the decoder's score for its chosen text. It is not calibrated and is not a confidence or a probability of being correct. It must never be shown as a percentage, and Pip does not translate it into one.
