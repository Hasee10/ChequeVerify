# ChequeVerify frontend (F1)

From the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5173/. Dashboard: http://127.0.0.1:5173/dashboard.
The backend runs separately on http://127.0.0.1:8000 using the existing environment:

```powershell
.\.venv\Scripts\python.exe -X utf8 -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Optionally set `VITE_API_BASE_URL` in the shell before Vite starts. The configured origin must be allowed by the backend's `CV_CORS_ORIGINS`. No secrets belong in Vite environment variables; all VITE values are public.

```powershell
npm run typecheck
npm test
npm run build
```

The frontend includes the introduction, responsive shell, typed API client, manual readiness refresh and live dashboard. `/verify` and `/recognize` show actual saved DEV responses and can rerun the fixed examples through the backend. `/benchmarks` presents the frozen saved metrics and supports a manual API refresh. Original response bytes, input copies and hashes live in `public/results/`; no automatic inference or application analytics. Custom upload and ROI editing remain unfinished. See [RESULTS_HANDOVER.md](RESULTS_HANDOVER.md).

API types use the backend code and saved responses. Health 503 is a valid health body; other errors are parsed defensively. JSON body request IDs are used because the frozen backend does not expose X-Request-ID through CORS. Header fallback remains best-effort. Contrary to a broad statement in FRONTEND_REQUIREMENTS, health/model-info/benchmark bodies do not themselves contain request_id; no such field is assumed.

See DESIGN_DIRECTION.md for implemented visual placements and resource limits, and VISUAL_CREDITS.md for third-party attribution. Source was created with Codex assistance; the student team should review and understand it.

## Visual correction (27 Nov 2026)

The original F1 light/document illustration has been replaced. The opening restores the original rigged animated hand and volumetric light from the credited reference, adapted locally with the project C/check geometry replacing its floating symbol. Its visible captions have been removed. Enter opens the local interactive tiled hero. Tiles remain aligned, rise and turn violet under the pointer, then settle flat on pointer leave. Below it are a workflow section, the MIT-licensed LeafThrough reader with six 1200 x 1600 PNG report pages and a generated text transcript, and genuine/synthetic research evidence. See ASSETS_AND_REPORT.md for logo, font and report sources. See DESIGN_DIRECTION.md and VISUAL_CREDITS.md.


## Approved identity and pixel relief (29 Nov 2026)

The layered verification emblem now shares one vector specification across SVG assets and the automatic Three.js opening. Navigation, four introduction slides, footer, leaflet, favicon and existing workspace branding use this identity. The explanatory relief retains one cell per original source pixel, with shallow intensity-proportional height, bounded drag/keyboard rotation and idle suspension. Page layouts, saved data and workspace functionality are preserved. See [BRAND_RELIEF_QA.md](BRAND_RELIEF_QA.md) and [ASSETS_AND_REPORT.md](ASSETS_AND_REPORT.md).
