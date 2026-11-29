# Documentation conflicts and knowledge gaps (PIP-01)

How conflicts are resolved: frozen artifacts and backend code (T0) win on numbers and behaviour; the
current frontend implementation wins on how the workspace behaves; status documents are never used for
numbers. Frozen documents are not edited. The knowledge base cites the winning source, and the facts
registry reads values only from T0 files.

## Conflicts

| id | where | conflict | resolution |
|---|---|---|---|
| C1 | `README.md` M9-B row | Says custom upload and ROI editing are pending. Both shipped in WS-01. | README excluded as a knowledge source. It is a status document the team may update. |
| C2 | `HANDOVER.md` milestone table | Lists M9-B frontend and M10-B integration as pending. | Not used for status. Workspace knowledge cites the frontend code. |
| C3 | `HANDOVER.md` | The findings table uses "GNHK words" for the 160-crop subset (D1). The limitations list says "GNHK words 26", meaning the 26-crop number-words subset (D5 words). | The facts registry uses subset ids and the workspace names ("GNHK words" = D1, "GNHK number words" = D5 words). The other names are kept as aliases in `facts.json` → `subsets`. |
| C4 | `DEMO_GUIDE.md`, `artifacts/M7/METHOD_DESCRIPTION.md` | Give slow ATHN written lines as "10 to 48 s" with a slowest of 360 s. These are **dev-split** observations. The locked test measured a 419 s maximum, with 5 lines over 120 s. | Pip cites the locked-test facts (`runtime.proposed.*`). The dev figures are not registered. |
| C5 | `FRONTEND_REQUIREMENTS.md` F.2 / F.4 | Asks for a manual retry button after `busy` / `inference_timeout`. The workspace instead explains the error and lets the user run again. | Knowledge describes the implemented behaviour: no automatic retry; the user runs again manually. |
| C6 | `PROJECT_CONTEXT.md` | Describes the rejected ProtoSig signature-verification candidate next to the chosen project. | Marked superseded. It is never indexed, so Pip cannot present signature checks as a feature. |
| C7 | `openapi.json` | Lists only 200 and 422 responses with FastAPI's default 422 body. | `API_CONTRACT.md` and `backend/app.py` are cited for error bodies and codes. |
| C8 | `artifacts/M3_B*`, `artifacts/M4_PILOT` | Earlier runs, corrected or superseded later. | Intermediate milestones (M3–M7 dev) are excluded. Only the M7 frozen configuration and M8 locked-test results are facts. |
| C9 | Benchmark explorer text (fixed in WS-01) | Earlier wording called the subsets "six datasets". | The knowledge base and the evaluation set (H2) state six subsets of three sources. |

## Gaps

| id | gap | effect on Pip | proposed handling |
|---|---|---|---|
| G1 | Per-prediction explanations do not exist. | Pip cannot say why one crop was misread. | `limits.no-explanation`; the evaluation includes D8. |
| G2 | The workspace user guide did not exist as prose. | The page behaviour was only in code. | Written as the navigation, verification, recognition, fields and privacy entries, each cited to the code it describes. |
| G3 | The paper notes (`research/paper2/paper2.md`) are private and mostly third-party text. | Pip can only answer from the citation and project summaries. | PIP-02 may index the team's own notes sections locally, never the extracted paper text, and never commit that index. |
| G4 | Confidence intervals are not served by `/api/benchmark`. | Pip has them only from `STATISTICAL_ANALYSIS.json`. | Registered as `stats.*` facts with their source. |
| G5 | Benchmark tabs are not addressable by URL. | Pip cannot deep-link to the Decisions tab. | The action registry highlights the tab list and names the tab. Adding URL tabs would be a later UI change. |
| G6 | There are no `data-pip-target` attributes yet. | Targets are located by their current accessible names. | The tests fail if a label changes. PIP-05 adds stable attributes. |
