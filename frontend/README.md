# ChequeVerify application

ChequeVerify reads the two handwritten amounts on a cheque (figures and words) with the frozen LoGo-HTR
model and reports whether they agree. Agreement compares values only: it is not proof that a cheque is
authentic, and the project does not detect fraud or check signatures.

## What runs where
| part | where | job |
|---|---|---|
| Website (`frontend/`) | Vite + React; Vercel in production | landing page; workspace with upload, box drawing, recognition, verification, dashboard and research console; Pip's chat panel |
| CV backend (`backend/`, frozen) | FastAPI on the laptop (`127.0.0.1:8000`), optionally exposed through an ngrok HTTPS tunnel | `/health`, `/api/model-info`, `/api/recognize`, `/api/verify`, `/api/benchmark`. Runs the LoGo-HTR checkpoint and ATHN on CPU. |
| Pip service (`frontend/api/pip.py`, `frontend/assistant/`) | Vercel Python function in production; `py -3.11 -m pipkb serve` locally on port 8100 | `POST /api/pip`: project-knowledge retrieval, Groq answer, validation and cited JSON. It never receives images. |

## What works
- **Inputs:** full-cheque upload (PNG or JPEG up to 8 MB, phone rotation applied). The figures and words
  boxes are **suggested automatically** when an image loads (and again with *Suggest boxes*); the user
  checks them, adjusts them (drag, move, resize, zoom, keyboard nudge) against exact crop previews, and
  presses Compare. Nothing runs until they do.
- **Field suggestion** (`src/lib/fieldSuggest.ts`) runs in the browser and is not the recognition model or
  a learned detector: a layout prior for CTS-2010-style cheques plus the image's own ink (adaptive
  threshold, printed rules removed, text bands). Measured in `samples/field_suggestion_eval.json`
  (usable = covers at least 85 % of the reference box's ink with IoU at least 0.3): on synthetic cheques
  tuned on the even-numbered half, both boxes were usable on 435 of 685 dev images and 412 of 685 held-out
  images; per template it works well on Canara and ICICI, moderately on AXIS and poorly on HSBC; all 6
  constructed specimens were usable. It has not been measured on real cheques.
- **Other modes:** two separate field crops, the recorded sample sheets, and single-field recognition
  with Baseline, ATHN or both on identical bytes.
- **Results:** raw model text, strict parsed value, parse status, timings and request id. Decisions are
  amounts agree, amounts differ, or human review, with reason codes. Every result can be downloaded as JSON.
- **Dashboard:** live session KPIs, recent activity, the all-activity drawer and session export. Metadata
  is kept in this tab only; no images are stored.
- **Archived comparisons:** saved API captures, always labelled as recorded, never shown as live.
- **Research benchmarks:** the frozen locked-test results, in four tabs.
- **Pip** (the 3D guide), with:
  - cited answers from the curated knowledge base;
  - exact research values rendered from the facts registry with subset, method, unit, denominator and provenance;
  - follow-up questions;
  - clickable guidance actions (navigate, highlight a control, open a drawer, step-by-step tours);
  - an explicit **Share this result** that sends only the decision and reason codes;
  - a privacy choice between cited AI answers and local guidance only.

## Start locally (Windows, from the repository root)
First-time backend setup (creates `.venv`, fetches and hash-checks the checkpoint, ends with `SETUP COMPLETE`):
```powershell
py -3.11 scripts/setup_env.py
```
1. CV backend:
```powershell
$env:CV_CORS_ORIGINS="http://127.0.0.1:5173,http://localhost:5173,https://cheque-verify-beta.vercel.app"; .venv\Scripts\python.exe -X utf8 -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```
2. Website:
```powershell
cd frontend; npm ci; npm run dev
```
3. Pip service (optional; without it Pip gives local guidance). Set `GROQ_API_KEY` in that terminal only:
```powershell
cd frontend\assistant; $env:GROQ_API_KEY="<your key>"; py -3.11 -m pipkb serve
```
Open http://127.0.0.1:5173/dashboard. The header shows whether the backend is connected and the model is
ready. Checks:
```powershell
cd frontend; npm test; npm run typecheck; npm run build
```
```powershell
cd frontend\assistant; py -3.11 -m unittest discover -s tests -t .
```

The checkpoint is LoGo-HTR's released downstream model (SHA-256 `25db3a51f70a…c432`, 6,385,537 parameters).
`scripts/setup_env.py` downloads it and verifies the hash; `SETUP_GUIDE.md` gives the manual steps.

## Production (Vercel + tunnel)
The Vercel project's root directory is `frontend` (`vercel.json` there configures the Pip function and SPA routing).

| variable | where | purpose |
|---|---|---|
| `GROQ_API_KEY` | Vercel (server only) | Pip's Groq key. Never put it in a `VITE_` variable, code or Git. |
| `GROQ_MODEL` | Vercel, optional | default `openai/gpt-oss-120b` |
| `GROQ_FALLBACK_MODEL` | Vercel, optional | default `openai/gpt-oss-20b`; used once on a rate limit, only if time remains |
| `VITE_API_BASE_URL` | Vercel (public, build time) | the HTTPS address of the CV backend, for example the ngrok domain |
| `CV_CORS_ORIGINS` | laptop backend | must include the deployed site's origin |

The CV model cannot run inside a Vercel function (the checkpoint and PyTorch are too large), so live
recognition on the public site needs the laptop backend reachable over HTTPS:
1. Start the backend with `CV_CORS_ORIGINS` including `https://cheque-verify-beta.vercel.app`.
2. Run `ngrok http 8000 --url=<your-free-static-domain>`. The client adds ngrok's `ngrok-skip-browser-warning`
   header automatically when the address is an ngrok domain.
3. Set `VITE_API_BASE_URL=https://<your-free-static-domain>` in Vercel and redeploy (it is read at build time).

**Current deployment:** these steps are optional and are not set up. The public site serves the landing page
and Pip; the workspace and the research console (which loads `/api/benchmark`) report the backend as
unreachable there, so live recognition, verification and the benchmark are demonstrated from the laptop (`npm run dev` with the backend on `127.0.0.1:8000`). The
full flow was tested once through a temporary ngrok address (`recordings/acceptance/`, git-ignored).

Image uploads go straight from the browser to the backend, never through the Pip function.

**Abuse limits that stay in force:**
- 8 MB per file, 6000 px per side and 24 MP in total;
- one model call at a time, a 30 s queue wait, and a 120 s inference timeout (504);
- 16 KB request bodies and 1,000-character questions on `/api/pip`.

Pip's per-process rate limit (20 per minute) does not hold across Vercel instances. Use Vercel's
firewall rate-limit rules where your plan provides them, and treat the public deployment as an
authorised demonstration for synthetic or consented images only, with no authentication.

## Samples for demonstrations
`frontend/samples/presentation/` contains recommended cases (correct readings, Baseline vs ATHN, agree,
differ, review, and failures) with a how-to table. Everything else in `frontend/samples/` is described in
its README. The files are synthetic or consented; none is a real cheque.

## Privacy
- **Uploads:** processed in memory by the backend and never stored. Server logs hold request id, path,
  status and timing only.
- **Session data:** response metadata lives in the tab's session storage, with no images.
- **Pip:** receives the question, the page's status codes and recent questions, and only after you choose
  cited AI answers. A result's decision and reason codes are sent only after **Share this result**.
  Questions that look like they contain account numbers, IFSC codes, card numbers, credentials, emails or
  phone numbers are never forwarded to Groq.

## Limitations
- No real handwritten cheques were evaluated.
- Recognition of fresh handwriting is unreliable: digits are often misread, and words lose spaces or
  letters, so they fail the strict grammar.
- Synthetic written amounts are never read correctly, so every synthetic cheque goes to human review.
- The genuine-handwriting change from ATHN is not statistically significant.
- ATHN can take minutes on long written lines.
- Suggested field boxes are often wrong on unfamiliar layouts (see above) and must always be checked.
- The beam score is not a confidence.
- See `frontend/samples/live_results.json` and `frontend/assistant/eval/` for measured results.

## Research provenance
The research engine, ATHN (config P1-A) and the locked-test results are frozen; see `HANDOVER.md` and
`artifacts/M8/FINAL_EVALUATION_REPORT.md`. The recogniser comes from S. Mitra, A. Mondal and C. V.
Jawahar, "Learning Beyond Labels: Self-Supervised Handwritten Text Recognition", WACV 2026. The datasets
and their licences are listed in the root `README.md` and `frontend/samples/README.md`.

API types follow the backend code and saved responses. JSON body request ids are used because the frozen
backend does not expose `X-Request-ID` through CORS. See DESIGN_DIRECTION.md and VISUAL_CREDITS.md for the
visual design and attribution. The source was written with AI assistance (Codex, Claude); the student
team should review and understand it.

## History

### Visual correction (27 Nov 2026)

The original F1 light/document illustration has been replaced. The opening restores the original rigged animated hand and volumetric light from the credited reference, adapted locally with the project C/check geometry replacing its floating symbol. Its visible captions have been removed. Enter opens the local interactive tiled hero. Tiles remain aligned, rise and turn violet under the pointer, then settle flat on pointer leave. Below it are a workflow section, the MIT-licensed LeafThrough reader with six 1200 x 1600 PNG report pages and a generated text transcript, and genuine/synthetic research evidence. See ASSETS_AND_REPORT.md for logo, font and report sources. See DESIGN_DIRECTION.md and VISUAL_CREDITS.md.


### Approved identity and pixel relief (29 Nov 2026)

The layered verification emblem now shares one vector specification across SVG assets and the automatic Three.js opening. Navigation, four introduction slides, footer, leaflet, favicon and existing workspace branding use this identity. The explanatory relief retains one cell per original source pixel, with shallow intensity-proportional height, bounded drag/keyboard rotation and idle suspension. Page layouts, saved data and workspace functionality are preserved. See [BRAND_RELIEF_QA.md](BRAND_RELIEF_QA.md) and [ASSETS_AND_REPORT.md](ASSETS_AND_REPORT.md).
