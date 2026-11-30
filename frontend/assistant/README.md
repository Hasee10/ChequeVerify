# Pip assistant: knowledge, retrieval and cited answers

Server-side code and data for Pip, the workspace guide. It provides:
- the knowledge base (PIP-01);
- BM25 retrieval (PIP-02);
- cited Groq answers through `POST /api/pip`, with validation, a local fallback, workspace context,
  follow-up history and clickable guidance actions.

Nothing here is bundled into the browser app, and the Vite dev server refuses to serve this folder. The
original plan is in `../docs/PIP_ARCHITECTURE.md`.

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
| `pipkb/` | Extraction, rendering, validation and retrieval (standard library only; `semantic.py` is optional) | code |
| `eval/PIP02_REPORT.md`, `eval/results/pip02_dev.json` | Retrieval evaluation on the development split | report; `eval-dev` |
| `requirements-semantic.txt` | Pinned packages for the optional semantic retrieval | hand |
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

## Retrieval (PIP-02)
`pipkb.retrieve.Retriever` turns a question and an optional workspace context into a typed
`RetrievalResponse`, containing:
- the route and disposition;
- the evidence status;
- the top 5 entries, with their sources;
- exact facts, with provenance and denominators;
- any ambiguity or missing context;
- premise checks;
- proposed actions.

It generates no text and executes nothing. Design, results and remaining failures are in
[`eval/PIP02_REPORT.md`](eval/PIP02_REPORT.md).

- **Default:** BM25, standard library only, works offline.
- **Optional:** `semantic` and `hybrid` with BGE-small through fastembed in `.venv`. They fall back to BM25 when the
  packages or model files are missing.

```powershell
py -3.11 -m venv .venv
```
```powershell
.venv\Scripts\python -m pip install -r requirements-semantic.txt
```
```powershell
.venv\Scripts\python -m pipkb fetch-model
```
```powershell
.venv\Scripts\python -m pipkb eval-dev
```
Model files and cached vectors live in `.cache/`, and the packages in `.venv/`; both are git-ignored. After
`fetch-model`, loading runs with `HF_HUB_OFFLINE=1` and never contacts the network.

## Cited answers: `/api/pip` (Groq)
`pipkb.answer.respond` runs retrieval, then asks Groq (`openai/gpt-oss-120b`, falling back once to
`openai/gpt-oss-20b` on a rate limit). It then validates the answer and returns JSON:
- `answer`, with `[S#]`/`[F#]` markers;
- `mode` (`groq` or `local`) and `model`;
- `route`, `disposition` and `evidence_status`;
- the cited `sources` (entry, title, path, section) and the cited `facts` (exact value, unit, provenance `kind`, source);
- proposed `actions`, `ambiguity` and `missing_context`;
- `validation` (passed, or the fallback reason);
- `latency_ms`.

**Validation:**
- Every number must come from the evidence.
- Citations must refer to the evidence provided.
- Claims of authenticity, fraud detection, confidence or automatic field detection are rejected.

Any failure, a missing key or a Groq error returns a deterministic local answer from the same evidence.
Secrets, off-topic, ambiguous and missing-context questions never reach the model.

- **Production:** Vercel runs `frontend/api/pip.py` (standard library). `vercel.json` bundles only
  `assistant/{pipkb,knowledge,facts,actions}`. Set `GROQ_API_KEY` (and optionally `GROQ_MODEL`,
  `GROQ_FALLBACK_MODEL`) in the Vercel project. The browser never sees the key.
- **Local:** run `py -3.11 -m pipkb serve` (port 8100) with `GROQ_API_KEY` set in that shell, then
  `npm run dev`. Vite proxies `/api/pip` to it.
- **Groq limits** measured on this key: 8,000 tokens per minute per model, and an answer uses about
  1,000–2,000 tokens. Beyond that Pip answers locally and says so.

## Later milestones
The service in PIP-02 to PIP-04 gets its own virtual environment in `.venv/` (git-ignored) and its own
`requirements.txt`. It reads `GROQ_API_KEY` from its environment only, never from a file in this repository.
