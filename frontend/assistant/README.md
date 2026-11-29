# Pip assistant: knowledge foundation (PIP-01)

Server-side material for Pip, the workspace guide. Nothing here is bundled into the browser app. The
Vite dev server refuses to serve this folder (`server.fs.deny` in `frontend/vite.config.ts`). There is
no model call, no Groq connection, no embedding and no chat UI yet; see `../docs/PIP_ARCHITECTURE.md`
for the plan.

## Layout
| path | what | edited by |
|---|---|---|
| `knowledge/sources.json` | Allowlist of source files with tier and status: authoritative, superseded or excluded, with reasons | hand |
| `knowledge/entries/*.md` | Curated entries in 12 categories. Each has an id, title, sources with a section anchor, and text | hand |
| `knowledge/conflicts.md` | Documentation conflicts, how each was resolved, and known gaps | hand |
| `knowledge/knowledge.json` | Rendered entries with fact values filled in | generated |
| `facts/facts.json` | Exact-facts registry extracted from frozen artifacts and backend code | generated |
| `actions/actions.json` | Allowlist of routes, URL parameters, controls, drawers and tours Pip may propose | hand |
| `eval/questions.jsonl`, `eval/fixtures.json` | Evaluation questions with evidence, and context fixtures | hand |
| `eval/locked.sha256` | Hash of the locked evaluation split | `python -m pipkb lock-eval` |
| `pipkb/` | Extraction, rendering and validation (standard library only) | code |
| `tests/` | Validation tests | code |

## Rules the tests enforce
- Every entry cites at least one authoritative source and a section anchor that occurs verbatim in that file.
- Entries contain no typed numbers: values appear as `{{fact:<id>}}` and are rendered from the registry.
- Every registered value is read from its file (JSON pointer or a parsed sentence), and cross-checked against `HANDOVER.md`, `API_CONTRACT.md` and the M8 report.
- Fact kinds keep provenance apart: `research_frozen`, `documented`, `model_info`, `backend_config` and `saved_capture`. Live results never enter the registry.
- Actions only navigate, highlight, open a drawer or start a tour, always after a click. Every route, query parameter and control label must exist in the frontend source.
- The locked evaluation split cannot change silently, and no scores are stored.
- No secrets, personal data, images or `.env` files appear in this folder.

## Commands (from `frontend/assistant`, Python 3.11 or later, no packages needed)
```powershell
py -3.11 -m pipkb build
```
```powershell
py -3.11 -m pipkb check
```
```powershell
py -3.11 -m unittest discover -s tests -t .
```
Run `build` after editing an entry or when a source artifact changes. Run `check` and the tests before committing.

## Later milestones
The service in PIP-02 to PIP-04 gets its own virtual environment in `.venv/` (git-ignored) and its own
`requirements.txt`. It reads `GROQ_API_KEY` from its environment only, never from a file in this repository.
