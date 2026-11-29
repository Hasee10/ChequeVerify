# Application navigation
category: navigation

## nav.pages | The workspace pages and what each is for
sources: FE_APP § path="/dashboard"; FE_APP § path="/verify"; FE_APP § path="/recognize"; FE_APP § path="/benchmarks"
The workspace has four pages. Dashboard summarises this tab's live requests, the recognition engine and a frozen research snapshot. Cheque verification reads both amount fields of one cheque and compares them. Amount recognition reads a single amount field with the baseline, with ATHN, or with both. Research benchmarks shows the frozen locked-test results. The introduction page at the site root presents the project and links into the workspace.

## nav.header-status | Backend and model status in the header
sources: FE_LAYOUT § Check the backend connection again; API § `GET /health`
The header shows two indicators. The first says whether the browser can reach the backend; the second says whether the model is loaded and ready. The round arrow button checks both again. Live requests need both to be ready. When the backend is offline, live runs are disabled, while archived comparisons and research results stay available.

## nav.live-archived | Live lab and Archived comparisons
sources: FE_CAPTURED § Archived comparisons; FE_CAPTURED § params.has("example")
Cheque verification and Amount recognition each have two views. Live lab sends your input to the running backend and shows that response only. Archived comparisons shows a saved API capture recorded earlier from the same backend; those results are recorded, not live, and they are labelled with their capture time. Adding `?example=<id>` to either page's address opens the archived view.

## nav.dashboard | What the dashboard shows
sources: FE_DASH § Live session indicators; FE_DASH § Recognition engine; FE_DASH § Research snapshot
The four indicators at the top count live requests completed in this tab: requests, fields that parsed under the strict grammar (not accuracy), human-review decisions, and mean backend time. The Live Lab panel links to verification, recognition and the sample library. The engine panel shows the model, its status, parameter count, device, preparation modes and checkpoint, with a connection check and a model provenance drawer. Recent requests and the research snapshot are kept apart: the snapshot is frozen research, not your session.

## nav.benchmarks-tabs | The research benchmark tabs
sources: FE_BENCH § label: "Recognition"; FE_BENCH § label: "Decisions"; FE_BENCH § label: "Performance"; FE_BENCH § label: "Methodology"
Research benchmarks has four tabs. Recognition compares CER, WER and exact rates per evaluation subset on a shared scale. Decisions shows how amount pairs were decided and an outcome matrix. Performance charts timings from the saved capture, this tab and the historical evaluation separately. Methodology shows the study design, a pipeline diagram, the data sources and the limitations. The tabs are not addressable by URL.

## nav.sidebar | Sidebar and mobile navigation
sources: FE_LAYOUT § Collapse sidebar; FE_LAYOUT § Open navigation
On wide screens the sidebar can be collapsed to icons and expanded again with the button beside the logo. On narrow screens the sidebar is hidden and a menu button in the header opens the page list.
