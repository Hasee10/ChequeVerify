# Troubleshooting and error explanations
category: troubleshooting

## trouble.offline | Backend offline
sources: FE_LAYOUT § Check the backend connection again; SETUP § ## Troubleshooting; HANDOVER § ## Start the backend
The header says the backend is offline when the browser cannot reach it: the server is not running, it runs on another address, or its CORS setting does not allow this page's origin. Start the backend as described in the setup guide, then press the recheck button in the header. Archived comparisons and research results keep working while it is offline.

## trouble.cors | A CORS error in the browser console
sources: SETUP § Browser shows a CORS error; HANDOVER § Set `CV_CORS_ORIGINS` for other origins.
If the browser console reports a CORS error, the backend was started without this page's origin in `CV_CORS_ORIGINS`. Add the origin and restart the server. This is a server setting; the workspace cannot change it.

## trouble.model-unavailable | Model unavailable
sources: API § `model_unavailable`; SETUP § `/health` returns 503
`model_unavailable` (`503`) means the backend is running but the checkpoint is missing or failed its hash check, or the upstream code is missing. The header then shows the model as not ready. Fix the setup and restart; the workspace cannot load the model itself.

## trouble.busy | The server is busy
sources: API § no inference slot freed within `CV_QUEUE_TIMEOUT_S`; SETUP § One inference slot
`busy` (`503`) means no inference slot became free in time. The backend runs {{fact:limits.max_concurrency}} model call at a time and waits at most {{fact:limits.queue_timeout_s}} s for a slot; an earlier request, possibly one that already timed out, may still be running. Wait for it to finish and try again manually. Nothing retries automatically.

## trouble.timeout | Inference timed out
sources: API § `inference_timeout`; HANDOVER § At the deadline the server answers 504
`inference_timeout` (`504`) means one recognition took longer than {{fact:limits.inference_timeout_s}} s. The server answers at the deadline, but the model call cannot be interrupted: it keeps running and holds the slot until it finishes, so the next request may get `busy`. This mostly happens with ATHN on long written lines; the baseline is much faster there.

## trouble.stop-waiting | Stop waiting
sources: FE_LAB § Stopped waiting. A model call that had already started may still finish on the server.; API § Cancelling a request on the client does not stop a model call that has already started.
Stop waiting ends the browser's wait for a response. It cannot stop a model call that has already started on the server, which may still finish and keep the server busy for a while. The elapsed time shown while waiting is measured in the browser.

## trouble.too-large | File or image too large
sources: API § `file_too_large`, `image_too_large`; APP § MAX_BYTES = 
`file_too_large` and `image_too_large` (`413`) mean the file is over {{fact:limits.max_upload_mib}} MiB, or the image is over {{fact:limits.max_image_side_px}} px on a side or {{fact:limits.max_image_pixels}} pixels in total. Reduce the image, or crop to the cheque, and try again.

## trouble.wrong-type | Wrong file type or mismatched content
sources: API § `unsupported_media_type`, `content_mismatch`; FE_LAB § Choose a PNG or JPEG image.
The workspace asks for a PNG or JPEG before sending anything. If a file still reaches the server with the wrong type, it answers `unsupported_media_type` (`415`); if the bytes do not match the declared type, for example a renamed file, it answers `content_mismatch` (`415`).

## trouble.validation | Input validation errors
sources: API § `undecodable_image`, `image_too_small`, `invalid_roi`, `roi_too_small`, `invalid_parameter`, `invalid_input_combination`, `invalid_request`
Code `422` covers input problems: `undecodable_image` (the file could not be decoded), `image_too_small` (a side below the minimum), `invalid_roi` (a box that is not four ordered values between zero and one), `roi_too_small` (a box below the minimum after scaling), `invalid_parameter` (an unknown mode or field type), `invalid_input_combination` (both or neither input forms) and `invalid_request` (missing fields). The workspace prevents most of these before sending.

## trouble.slow | A request takes a long time
sources: SETUP § Requests in `proposed` mode take 30 s or more; DEMO § ## Latency rules for a live audience
ATHN can take a long time on enlarged written-amount lines, while the baseline answers quickly. If a written field is slow, choose Baseline. The workspace shows the elapsed time while waiting and never retries on its own.

## trouble.benchmark-unavailable | Research results unavailable
sources: API § it answers `404 benchmark_unavailable` if the file is missing; FE_BENCH § Refresh from backend
`benchmark_unavailable` (`404`) means the backend could not find its saved metrics file. The research page keeps showing the saved capture of the same results, so the page still works; only the refresh from the backend fails.

## trouble.internal | Unexpected server error
sources: API § `internal_error`
`internal_error` (`500`) is an unexpected server failure. The response leaks no details; the request id in the error lets the team find the matching log line, which holds no image or recognised text.
