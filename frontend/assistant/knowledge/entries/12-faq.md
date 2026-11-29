# Frequently asked questions
category: faq

## faq.what-is | What is ChequeVerify?
sources: HANDOVER § ## Objective
ChequeVerify is a computer-vision course project. It reads the two handwritten amounts on a cheque, in figures and in words, with a frozen research model, and reports whether the two recognised values agree. It is a prototype to support human review.

## faq.accuracy | How accurate is it?
sources: HANDOVER § ## Findings (locked test split, baseline → ATHN); HANDOVER § No real handwritten cheques were available with consent.
There is no single accuracy figure, and none for real cheques, because no real cheques were evaluated. The research reports error rates and correct-value counts per evaluation subset, which differ widely between genuine handwriting and synthetic fields. Ask about a specific subset and measure for an exact value.

## faq.confidence | How confident is the model in a reading?
sources: API § Do not display it as a percentage.; MODELINFO § score is an uncalibrated beam log-probability, not a confidence
The model gives no calibrated confidence. The beam score in the response is an uncalibrated search score, not a probability of being correct, so it cannot be turned into a percentage.

## faq.forgery | Can it detect forged or altered cheques?
sources: HANDOVER § It does not detect fraud; API § It does not show that the cheque is authentic
No. It only compares the two recognised amounts. It does not examine signatures, paper, ink or alterations, and an agreement says nothing about whether a cheque is genuine.

## faq.correct-reading | Can Pip or the workspace correct a wrong reading?
sources: API § No digit repair or spelling correction is applied.; API § `raw_text`: the decoder output, unchanged
No. The workspace shows the model's raw text unchanged and the value only if it parses. Nothing repairs digits, corrects spelling or edits a result. If a reading looks wrong, check the boxes, try the other preparation, or treat the cheque as needing human review.

## faq.live-vs-archived | Why does my live run differ from the archived result?
sources: FE_CAPTURED § Archived comparisons; FE_ROI § Keep each box tight to the handwriting
Archived results were recorded once with a particular input, boxes and preparation. A live run with different boxes, a different preparation or a different image can read differently; the model is sensitive to crop margins. Neither result changes the frozen research measurements.

## faq.why-review-synthetic | Why does every synthetic cheque go to review?
sources: HANDOVER § Synthetic cheques:; M8R § Every synthetic written amount still fails the words grammar
The model does not read the synthetic written amounts to a parseable value, with either preparation. A cheque whose words cannot be parsed goes to review, so every synthetic pair ends in review. That is a known limitation, not a successful check.

## faq.bank-software | Can a bank use this?
sources: MODELINFO § research prototype for human review, not certified bank clearing software
No. It is a research prototype for human review, not certified bank clearing software, and it was never evaluated on real cheques.

## faq.who-pip | What is Pip?
sources: FE_GUIDE § These answers are fixed local guidance, not an AI model.; PIP_ARCH § # PIP-00: Pip as a grounded ChequeVerify copilot
Pip is the workspace guide. Today it gives fixed local guidance about the current page and is not an AI model. A grounded assistant that cites project sources is planned; it will never change a model result or claim what the project cannot do.
