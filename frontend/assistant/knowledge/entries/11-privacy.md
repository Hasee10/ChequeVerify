# Privacy and data handling
category: privacy

## privacy.images | Uploaded images are not kept
sources: API § Images are processed in memory and dropped when the response is sent.; FR § Do not store uploaded images
The backend processes each image in memory and drops it when the response is sent. The workspace does not store uploaded images in the browser either, and sends them only to the local backend.

## privacy.session | What the workspace remembers
sources: FE_SESSION § sessionStorage.setItem(key, JSON.stringify(runs)); FE_DASH § Uploaded images are not saved.
The workspace keeps the response metadata of this tab's live requests in the tab's session storage, which the browser clears when the tab closes. No images are kept. Clear session history on the dashboard removes them earlier.

## privacy.export | What Export session contains
sources: FE_DASH § chequeverify-session.json; FE_DASH § Export session
Export session downloads a JSON file with this tab's live request records: kind, input label, preparation, response fields and timings. It contains no images. It does include recognised text and amounts, so treat the file as you would the inputs.

## privacy.logs | What the server logs
sources: API § Logs hold only request id, path, status and latency.; HANDOVER § never image content or recognised text
Server logs hold the request id, path, status and timing only, never image content or recognised text.

## privacy.no-accounts | No accounts and no database
sources: PIP_ARCH § with no sign-in; FR § ### F.8 Privacy
The workspace runs as a guest on your own machine. There is no sign-in, no user account and no database; nothing about you is stored on a server.

## privacy.pip | What Pip knows and sends
sources: FE_GUIDE § These answers are fixed local guidance, not an AI model.; PIP_ARCH § ## 10. Privacy and security
Pip currently answers with fixed local guidance and sends nothing anywhere. A future version may use a language model through a local server. Under the approved plan, it never sends images or file names, and it shares a result's values only after you choose to share them.

## privacy.real-data | Real cheques and personal details
sources: DEMO § Do not use real cheques or anyone's banking details.; FR § Demo inputs must be synthetic or consented.
Do not use real cheques, account numbers or anyone's banking details with this prototype. Use synthetic or consented images only.
