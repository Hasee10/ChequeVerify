# Research methodology
category: research

## research.model | The recognition model and paper
sources: HANDOVER § ## Paper and original model; MODELINFO § "parameter_count"
The recogniser is LoGo-HTR, the released downstream checkpoint from S. Mitra, A. Mondal and C. V. Jawahar, "Learning Beyond Labels: Self-Supervised Handwritten Text Recognition", WACV 2026. It has {{fact:model.parameter_count}} parameters, checkpoint `SHA-256` {{fact:model.checkpoint_sha256}}, upstream commit {{fact:model.upstream_commit}}. ChequeVerify uses it for inference only, on CPU, with no retraining.

## research.data-sources | Three data sources, six evaluation subsets
sources: M8R § ## Setup; M8M § "datasets"
The locked test split draws on three sources: GNHK (genuine handwriting, words and numbers), CVL (genuine handwritten digit strings) and one public set of font-rendered synthetic cheque fields. They form six evaluation subsets: GNHK words ({{fact:bench.D1_gnhk_words_genuine.n_eligible}}), CVL digit strings ({{fact:bench.D4_cvl_numeric_genuine.n_eligible}}), GNHK numeric crops ({{fact:bench.D5_gnhk_numeric_genuine.n_eligible}}), GNHK number words ({{fact:bench.D5_gnhk_words_genuine.n_eligible}}), synthetic numeric fields ({{fact:bench.D6_syn_numeric_SYNTHETIC.n_eligible}}) and synthetic written fields ({{fact:bench.D6_syn_words_SYNTHETIC.n_eligible}}). They are subsets of three sources, not six independent datasets.

## research.test-split | The locked test split
sources: M8R § Nothing was tuned after the test split was opened.; M8R § 603 entries are recognition-eligible.
The test split has {{fact:test.entries_total}} entries, of which {{fact:test.eligible_entries}} are scored; the {{fact:test.blank_fields}} blank synthetic fields are reported but not scored. Both preparations ran once on the same entries, and nothing was tuned after the split was opened.

## research.pairs | How amount pairs were built
sources: M8R § **Pairs:**
Verification was evaluated on {{fact:test.pairs_total}} amount pairs. The genuine pairs ({{fact:bench.pairs.gnhk_pairs_genuine_constructed.proposed.n_eligible}}) are constructed from GNHK crops: a figures crop and a words crop put together with a known relation, matching or different. The synthetic pairs come from synthetic cheques; {{fact:bench.pairs.syn_all_SYNTHETIC.proposed.unresolved}} of them have no verified label and are excluded from pair metrics, leaving {{fact:test.pairs_labelled}} labelled pairs in total.

## research.statistics | How uncertainty was measured
sources: M8R § **Statistics:**; M8S § "method"
Changes in aggregate CER and exact counts carry ninety-five percent confidence intervals from a cluster bootstrap over groups (a GNHK page, a CVL writer or a cheque). An exact McNemar test compares discordant items. No multiplicity correction is applied, so the p-values are descriptive.

## research.results-recognition | Headline recognition results
sources: M8M § "D6_syn_numeric_SYNTHETIC"; M8M § "D1_gnhk_words_genuine"; M8S § "ALL_GENUINE"
Synthetic numeric fields: CER {{fact:bench.D6_syn_numeric_SYNTHETIC.cer.baseline}} with the baseline and {{fact:bench.D6_syn_numeric_SYNTHETIC.cer.proposed}} with ATHN; correct values {{fact:bench.D6_syn_numeric_SYNTHETIC.value_exact.baseline}} and {{fact:bench.D6_syn_numeric_SYNTHETIC.value_exact.proposed}} of {{fact:bench.D6_syn_numeric_SYNTHETIC.value_exact.n}}. GNHK words: CER {{fact:bench.D1_gnhk_words_genuine.cer.baseline}} and {{fact:bench.D1_gnhk_words_genuine.cer.proposed}}; exact transcriptions {{fact:bench.D1_gnhk_words_genuine.exact.baseline}} and {{fact:bench.D1_gnhk_words_genuine.exact.proposed}} of {{fact:bench.D1_gnhk_words_genuine.n_eligible}}. All genuine handwriting together: CER change {{fact:stats.ALL_GENUINE.cer_delta}}, confidence interval {{fact:stats.ALL_GENUINE.cer_delta_ci95_low}} to {{fact:stats.ALL_GENUINE.cer_delta_ci95_high}}, which includes zero.

## research.results-pairs | Headline verification results
sources: M8M § "gnhk_pairs_genuine_constructed"; M8M § "syn_all_SYNTHETIC"
On the genuine constructed pairs the baseline decided accept {{fact:bench.pairs.gnhk_pairs_genuine_constructed.baseline.decisions.accept}}, flag {{fact:bench.pairs.gnhk_pairs_genuine_constructed.baseline.decisions.flag}} and review {{fact:bench.pairs.gnhk_pairs_genuine_constructed.baseline.decisions.review}}; ATHN decided accept {{fact:bench.pairs.gnhk_pairs_genuine_constructed.proposed.decisions.accept}}, flag {{fact:bench.pairs.gnhk_pairs_genuine_constructed.proposed.decisions.flag}} and review {{fact:bench.pairs.gnhk_pairs_genuine_constructed.proposed.decisions.review}}. Neither accepted a mismatched pair. Every synthetic pair went to review with both methods ({{fact:bench.pairs.syn_all_SYNTHETIC.proposed.decisions.review}} decisions), because no synthetic written amount was read to the correct value. That is a limitation, not a successful verification.

## research.saved-vs-research | Research results, saved captures and live results
sources: FE_BENCH § Saved API capture; FE_DASH § FROZEN RESEARCH · SEPARATE FROM YOUR SESSION
Three kinds of result appear in the workspace and are never mixed. Research results are frozen locked-test measurements. Saved captures are real API responses recorded once for the archived views. Live results are the requests you run in this tab; they change nothing in the research results.
