# Cheque verification workflows
category: verification

## verify.overview | What cheque verification does
sources: HANDOVER § ## Objective; API § ### `POST /api/verify`
A cheque states its amount twice, in figures and in words. Verification reads both handwritten fields with the frozen model, converts each reading to a value under a strict grammar, and compares the two values. The result is one of three decisions: the amounts agree, the amounts differ, or the cheque needs human review because a field could not be read. It is a prototype to support human review, not bank software.

## verify.input-modes | Three ways to provide the input
sources: FE_LAB § label: "Full cheque"; FE_LAB § label: "Two field crops"; FE_LAB § label: "Sample library"; API § Send exactly one of two input forms
Full cheque: upload one cheque image; a box is suggested around each amount field, and you check, adjust or redraw both. If the image looks like a single field rather than a cheque (much wider than tall, or very short), no boxes are suggested and the workspace offers Amount recognition or Two field crops instead; you can still draw both boxes yourself. Two field crops: upload a separate image for the figures and for the words. Sample library: choose one of the recorded constructed sheets and send it with its saved boxes. All three call the same verification endpoint; the full-cheque mode sends the image with your two boxes, and the crops mode sends the two images.

## verify.steps | The steps and when Compare is enabled
sources: FE_LAB § Verification steps; FE_LAB § Draw both boxes: the amount in figures and the amount in words.
The step tracker shows the progression: upload a cheque, draw both fields (boxes placed by the suggestion count), compare amounts. Compare amounts stays disabled until the inputs are valid and the backend and model are ready; the message under the controls says what is still missing, such as an image, a box, or a box that is too small.

## verify.decisions | The three decisions
sources: API § | `accept` | both values parse and are equal |; API § | `flag` | both values parse and differ |; API § | `review` | either value is `null`
Amounts agree (`accept`) means both fields parsed and their values are equal. Amounts differ (`flag`) means both parsed and the values are different. Needs human review (`review`) means at least one field did not parse, for example because the text was misread, the currency is unsupported, or the text is malformed.

## verify.reasons | Reason codes on a decision
sources: ENGINE § def decision_reasons; API § `reasons` (a list of strings)
Each decision lists its reasons as code plus explanation. The codes are {{fact:api.reason_codes}}. `values_agree` accompanies an agreement; `values_disagree` shows the two values that differ; the two `_unparseable` codes say which field failed the strict grammar. A review can carry both unparseable reasons at once.

## verify.result-panel | Reading the verification result
sources: FE_LAB § Server crop boxes (pixels):; FE_LAB § Request details and original JSON; API § The response has `decision`
The result shows the decision and its reasons, then one card per field with the parsed value, the raw model text and the timings. Below are the preparation mode, the total backend time and the request id. Request details holds the server's pixel crop boxes, compared with the boxes you drew, and the original JSON. The response can be downloaded as JSON.

## verify.accept-not-authenticity | What agreement does and does not mean
sources: API § `accept` only means the two recognised values agree; MODELINFO § it is not proof of authenticity
Amounts agree only means the two recognised values are equal. It does not show that the cheque is authentic, that it was not altered, or even that recognition was correct: both fields could be misread to the same wrong value. The project does not detect fraud, and a human must review every result.

## verify.sample-sheets | The recorded sample sheets
sources: FE_LAB § Recorded sheet; FR § Labelled demo inputs
The sample library offers three constructed sheets: matching amounts and different amounts built from genuine handwriting crops, and an unreadable-words sheet built from synthetic input. They are composite examples made to demonstrate each outcome. They are not real cheques and not evidence of accuracy.
