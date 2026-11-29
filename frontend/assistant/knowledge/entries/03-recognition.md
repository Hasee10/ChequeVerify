# Amount recognition workflows
category: recognition

## recognize.overview | What amount recognition does
sources: API § ### `POST /api/recognize`; API § `raw_text`: the decoder output, unchanged
Amount recognition reads one amount field. You give a crop, its field type (figures or words) and a preparation. The response shows the raw model text exactly as decoded, the parsed value if the text satisfies the strict grammar, the parse status, the preparation applied and the measured times. Nothing in the raw text is corrected.

## recognize.samples | The development sample library
sources: FE_SAMPLES § export const labSamples; FE_DASH § Constructed DEV examples, not accuracy evidence.
The sample library holds a handful of development crops, each labelled as genuine handwriting or synthetic and as a numeric or written field. Choosing one sets the field type for you. They exist to try the workflow; they were picked to illustrate behaviour and are not evidence of accuracy.

## recognize.compare-both | Comparing baseline and ATHN on the same crop
sources: FE_LAB § Compare both sends identical bytes, one method after the other.; FE_LAB § Baseline and ATHN compared
Compare both methods sends the identical image bytes twice, first with the baseline and then with ATHN, one after the other. The result shows a card for each and a summary row that states only what the two responses say: whether the raw texts are the same, whether the parsed values agree, and the two total times.

## recognize.field-type | Field type and the two grammars
sources: API § Parsing follows strict grammars; API § No digit repair or spelling correction is applied.
Field type selects the grammar used to parse the raw text. Figures accept ASCII digits with an optional `Rs`, `Rs.` or `PKR` marker, international or South Asian grouping, exactly two decimals when a fraction is present, and an optional trailing `/-`. Words accept an English amount with optional "Rupees", "Only" and "and … Paisa". Anything else is reported as not parsed; there is no digit repair or spelling correction.

## recognize.upload-crop | Recognising your own crop
sources: FE_LAB § label: "Upload a crop"; FE_LAB § Field crop
Choose Upload a crop, select a PNG or JPEG of one amount field, set the field type and the preparation, then run recognition. Crop tightly around the handwriting. The image is sent to the local backend only and is not stored by the workspace.

## recognize.download | Downloading a response
sources: FE_LAB § chequeverify-recognition.json; FE_LAB § chequeverify-verification.json
After a live run, Download JSON saves the response exactly as the backend returned it. Changing the input or the preparation clears the result, so a download always belongs to the input currently shown.
