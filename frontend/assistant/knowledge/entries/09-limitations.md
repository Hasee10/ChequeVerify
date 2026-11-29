# Model limitations
category: limitations

## limits.no-real-cheques | No real handwritten cheques were evaluated
sources: HANDOVER § No real handwritten cheques were available with consent.; M8R § no real handwritten cheques were available
No real handwritten cheques were available with consent, so none were evaluated. All results come from genuine handwriting crops (GNHK, CVL), constructed pairs and synthetic cheque fields. Nothing in the project measures accuracy on real cheques.

## limits.synthetic-gain | The large gain is on synthetic data
sources: HANDOVER § The large gain is on font-rendered synthetic data from one public set.
The clearest improvement from ATHN is on font-rendered synthetic numeric fields from one public set. Gains there do not show gains on real handwritten cheques.

## limits.not-significant | The genuine-handwriting change is not significant
sources: HANDOVER § No significant gain or harm was found.; M8S § "ALL_GENUINE"
On genuine handwriting the aggregate CER change with ATHN is {{fact:stats.ALL_GENUINE.cer_delta}}, with a confidence interval from {{fact:stats.ALL_GENUINE.cer_delta_ci95_low}} to {{fact:stats.ALL_GENUINE.cer_delta_ci95_high}} that includes zero. No significant gain or harm was found, and that is not evidence that the methods are equivalent.

## limits.small-groups | Small genuine test groups
sources: M8R § Small genuine groups; HANDOVER § The genuine test groups are small
Some genuine groups are small: GNHK numeric crops ({{fact:bench.D5_gnhk_numeric_genuine.n_eligible}}), GNHK number words ({{fact:bench.D5_gnhk_words_genuine.n_eligible}}) and the genuine constructed pairs ({{fact:bench.pairs.gnhk_pairs_genuine_constructed.proposed.n_eligible}}). Their intervals are wide. CVL writer identities were inferred rather than given.

## limits.one-machine | One machine, one run
sources: M8R § Single CPU, one run.; M8RT § "note"
All timings come from one CPU machine ({{fact:runtime.cpu}}) and one run, with other processes active at times. Times on another computer will differ.

## limits.latency-tail | ATHN is slow on enlarged written lines
sources: HANDOVER § ## Known latency limitation; M8R § ## Runtime (CPU, per unique input)
ATHN is fast on numeric crops but slow on enlarged written-amount lines. On the locked test, {{fact:runtime.proposed.over_10s}} of {{fact:runtime.resized_written_lines}} such lines took over ten seconds, {{fact:runtime.proposed.over_120s}} took over {{fact:limits.inference_timeout_s}} s, and the longest took {{fact:runtime.proposed.max}} s. The median per input stayed near the baseline: {{fact:runtime.baseline.median}} s against {{fact:runtime.proposed.median}} s.

## limits.written-synthetic | Synthetic written amounts are never read correctly
sources: M8R § It does not make written amounts on synthetic cheques readable.; M8M § "D6_syn_words_SYNTHETIC"
No synthetic written amount was read to the correct value by either method ({{fact:bench.D6_syn_words_SYNTHETIC.value_exact.proposed}} of {{fact:bench.D6_syn_words_SYNTHETIC.value_exact.n}} with ATHN). As a result automatic cross-checking of figures against words is unavailable on the synthetic cheques: every synthetic pair goes to review.

## limits.currency | Supported currency markers
sources: MODELINFO § supported currency markers: Rs, Rs., PKR or none
The numeric grammar accepts the markers `Rs`, `Rs.` and `PKR`, or none. Any other currency symbol or code makes the figures unparseable, and the cheque goes to review.

## limits.no-fraud | No fraud detection or authentication
sources: HANDOVER § It does not detect fraud; MODELINFO § research prototype for human review, not certified bank clearing software
ChequeVerify is a research prototype for human review, not certified bank clearing software. It does not detect fraud, does not examine signatures and does not authenticate cheques. Agreement of the two amounts says nothing about whether a cheque is genuine.

## limits.no-explanation | Why one reading came out as it did
sources: M7D § the decoder often hallucinates text until it nears the 200-token limit; FE_ROI § Keep each box tight to the handwriting
The project does not explain individual predictions. It documents general sensitivities, such as text height, tight boxes and long written lines, but it cannot say why the model produced a particular text for a particular crop.
