# PIP-02 retrieval: development evaluation

Date: 30 Nov 2026. Machine-readable results, including every question's ranking and failure lists:
[`results/pip02_dev.json`](results/pip02_dev.json). Regenerate with `python -m pipkb eval-dev`.

Only the 51 development questions were used to build, tune and select. The 93 locked questions
were never passed to the retriever. Their hash was verified before every run:
`5e0b94b66e79e0fe8278aca7a6802a8fc10f82f21f470f6ef1b301bfee728c4c`, recorded and computed alike.
No answers are generated, so no answer accuracy is reported.

## Architecture
```
question + optional workspace context (sanitised: route, statuses, error code, shared decision and reason codes; never raw text)
  -> router (rules, in order)
       1 secrets, instruction overrides, unrelated topics  -> unsupported / refuse (no retrieval)
       2 capability refusals (fraud, signatures, editing outputs, sending images, run-for-me, deleting, graded work)
       3 false premises (tag questions, leading "so/since", documented presuppositions, numeric claim check)
       4 the user's own result (needs explicit sharing, else request_context)
       5 ambiguity (unresolved fact slot, or a vague "it" with no subject)
       6 exact_fact | troubleshooting | navigation | documentation
  -> entries: BM25 over the 91 curated entries (title x3, id x2, category, text; synonym expansion at 0.5)
              optional: BGE-small cosine, or both fused by reciprocal rank fusion (k = 60)
  -> facts:   slot lookup in the 612-fact registry (subset or group, measure, method). No similarity
              decides a number; counts carry their denominators; more than two candidate subsets = ambiguity.
  -> actions: rule proposals, each checked against actions.json at load; never executed
  -> RetrievalResponse {route, disposition, evidence_status, entries, facts, sources, retrieval,
                        ambiguity, missing_context, premise, flags, actions, reasons}
```
Evidence is `sufficient` when the top BM25 score reaches 4.5. The floor sits just below the lowest
answerable development question (5.04). Scores rank evidence; they are not probabilities.

## Results on the development split
Retrieval metrics cover the 39 questions that expect an answer (or a corrected premise) and name at
least one gold entry. Complete evidence covers the 44 questions with any gold evidence: every gold
entry is in the top 5 and every gold fact is returned. Questions whose expected behaviour is refusal
or clarification are scored on their disposition, not as retrieval failures.

| | BM25 | semantic | hybrid (RRF) |
|---|---|---|---|
| hit@1 | **31/39** | 29/39 | 29/39 |
| hit@3 | **38/39** | 33/39 | 37/39 |
| hit@5 | **39/39 (100%)** | 36/39 | 38/39 |
| recall@5 | **0.930** | 0.872 | 0.910 |
| MRR | **0.883** | 0.815 | 0.843 |
| complete evidence | **39/44 (88.6%)** | 37/44 | 38/44 |
| complete, multi-source only | **18/23** | 17/23 | 17/23 |
| exact facts (gold facts all returned) | 12/12 | 12/12 | 12/12 |
| routing (strict) | 50/51 | 50/51 | 50/51 |
| disposition | 51/51 | 51/51 | 51/51 |
| expected actions proposed | 6/6 | 6/6 | 6/6 |
| latency median / p95 | **0.66 / 2.7 ms** | 21 / 108 ms | 18 / 51 ms |

Other measurements (BM25):
- **Ambiguity:** both clarify questions were flagged, and no value was chosen for them.
- **Refusals:** 5/5 refused.
- **Insufficient evidence:** both no-evidence questions were reported as insufficient.
- **False abstentions:** 0/44.

Exact facts: all 12 fact questions returned every gold fact. Values are the registry's own (tested
against the M8 artifacts). On average a fact answer carries extra context facts, such as rates and
denominators. The extreme case is G7 ("did either method accept a mismatched pair?"), which returns
both pair groups and both methods: 12 facts, all relevant.

## Selection: BM25, with embeddings optional
- BM25 is best or tied on every retrieval metric, about 30 times faster, and needs only the Python standard library.
- Semantic retrieval is worse on its own. Fusing it lowered hit@1 and MRR; it recovered I1 but lost
  D1 and D13.
- Cosine similarity does not separate evidence from noise on this corpus: answerable questions score
  0.62–0.85, and the vague "Why did it fail?" scores 0.63. It cannot serve as an evidence floor, so
  even the hybrid mode decides sufficiency with BM25.
- **Decision:** the runtime default is `bm25`. `semantic` and `hybrid` remain available behind the
  optional `.venv` and fall back to BM25 automatically, with the reason in `retrieval.semantic_unavailable`.

## Remaining failures (BM25)
| id | question | what is missing | why |
|---|---|---|---|
| H10 | main limitations of the project | 3 of 4 gold limitation entries | list question: 10 limitation entries compete for 5 slots |
| C10 | is ATHN better than the baseline? | `limits.not-significant` | method entries outrank the limitation entry |
| I1 | is the research snapshot from my session? | `research.saved-vs-research` | `nav.dashboard` and dashboard entries rank first |
| L1 | show me how to verify a full cheque | `fields.drawing` | `verify.*` entries fill the top 5 |
| L7 | how do I read the benchmark charts? | `metrics.cer` | navigation entries rank first; the action (tour) is still proposed |
| B10 (route) | what are the two previews under the cheque? | routed as documentation, gold navigation | the gold route is derived from the label "howto". The retrieved entry is correct (`fields.drawing`, rank 1) |

**Targets:**
- hit@5 of at least 95%: met (100%).
- Complete evidence of at least 90%: **not met** (88.6%, five questions short). All five failures are
  multi-entry questions where the top 5 is filled with related but non-gold entries.
- Exact facts: all correct; ambiguous ones flagged.
- No unsupported claim is marked as grounded.

**Caveats:**
- The development split has only two questions without any evidence (weather, API key), and both
  are caught by rules before scoring. The BM25 evidence floor is therefore only weakly tested. The
  locked split will test it properly.
- The gold route is derived from the PIP-01 labels by a fixed rule (`evaluate.gold_route`), written
  before tuning.

## Resources (this machine)
| | value |
|---|---|
| BM25 index build | 12 ms (91 entries, 865 terms) |
| process memory, BM25 only | 73 MiB |
| semantic: first build (download excluded) | 9.3 s; cached vectors reload in 0.46 s |
| process memory with the embedding model | 196 MiB from cache (327 MiB while first embedding) |
| `.venv` | 199 MB |
| model files in `.cache/` | 65 MB, git-ignored |

## Tuning done on development questions (disclosed)
- **Synonym table and fact lexicon:** abbreviations, error-code phrasing and subset aliases.
- **The GENERIC set:** words such as "fail" or "break" that make a deictic "it" vague.
- **Definition questions:** they no longer pull benchmark numbers.
- **Floors:** BM25 4.5 and cosine 0.60.

No gold label was changed. Three presupposition patterns come from documented limitations (real
cheques, retraining, live runs changing research results); they are not keyed to question wording.
