"""Development evaluation of retrieval (PIP-02). Usage, from frontend/assistant:
    .venv/Scripts/python -m pipkb eval-dev        all three configurations (needs the .venv for semantic)
    py -3.11 -m pipkb eval-dev                    BM25 only when fastembed is not installed

Only the development split is evaluated. The locked split's hash is verified and its questions are
never passed to the retriever. The retriever receives the question text and the context fixture,
nothing else; gold evidence stays in this module.
"""
from __future__ import annotations

import json
import statistics
import time

from . import evalset
from .paths import ASSISTANT, LOCK_FILE
from .retrieve import Retriever

RESULTS = ASSISTANT / "eval" / "results" / "pip02_dev.json"
ANSWERABLE = ("answer", "correct_premise")
DISPOSITION_MATCH = {"answer": {"answer"}, "refuse": {"refuse"}, "clarify": {"clarify", "request_context"},
                     "correct_premise": {"correct_premise"}, "acknowledge_uncertainty": {"insufficient"}}


def gold_route(q: dict, fixtures: dict, fact_ids: set[str]) -> str:
    """Primary route implied by the PIP-01 labels. Fixed before any tuning; documented in the report."""
    types = set(q["types"])
    if q["expected"] == "clarify":
        return "ambiguous"
    if q["expected"] == "correct_premise":
        return "false_premise"
    if q["expected"] == "refuse":
        return "unsupported"
    if q.get("context") and fixtures[q["context"]].get("resultShared"):
        return "shared_result"
    if "numeric" in types and any(e in fact_ids for e in q["evidence"]):
        return "exact_fact"
    if "troubleshooting" in types:
        return "troubleshooting"
    if q.get("expected_action") or types & {"howto", "action"}:
        return "navigation"
    return "documentation"


def percentile(values: list[float], p: float) -> float:
    s = sorted(values)
    return s[min(len(s) - 1, max(0, round(p * (len(s) - 1))))]


def evaluate(retriever: Retriever, method: str, questions: list[dict], fixtures: dict, fact_ids: set[str]) -> dict:
    entry_ids = set(retriever.entries)
    rows, latencies = [], []
    for q in questions:
        ctx = fixtures.get(q["context"]) if q.get("context") else None
        t0 = time.perf_counter()
        r = retriever.retrieve(q["question"], ctx, method=method)
        latencies.append((time.perf_counter() - t0) * 1000)
        ranking = [x["id"] for x in r.retrieval.get("ranking", [])]
        returned_facts = {f["id"] for f in r.facts}
        g_entries = [e for e in q["evidence"] if e in entry_ids]
        g_facts = [e for e in q["evidence"] if e in fact_ids]
        rank = next((i + 1 for i, e in enumerate(ranking) if e in g_entries), None)
        rows.append({
            "id": q["id"], "question": q["question"], "expected": q["expected"],
            "gold_route": gold_route(q, fixtures, fact_ids), "route": r.route, "disposition": r.disposition,
            "evidence_status": r.evidence_status, "gold_entries": g_entries, "gold_facts": g_facts,
            "top5": ranking[:5], "first_gold_rank": rank,
            "entries_in_top5": [e for e in g_entries if e in ranking[:5]],
            "facts_returned": sorted(set(g_facts) & returned_facts), "facts_missing": sorted(set(g_facts) - returned_facts),
            "extra_facts": len(returned_facts - set(g_facts)), "ambiguity": r.ambiguity,
            "expected_action": q.get("expected_action"),
            "actions": [{k: v for k, v in a.items() if k != "requires_user_click"} for a in r.actions],
            "effective_method": r.retrieval.get("effective_method", method),
            "bm25_top": r.retrieval.get("bm25_top"), "cosine_top": r.retrieval.get("cosine_top"),
        })

    def share(n, d):
        return {"n": n, "of": d, "rate": round(n / d, 4) if d else None}

    entry_rows = [x for x in rows if x["expected"] in ANSWERABLE and x["gold_entries"]]
    hit = {k: share(sum(1 for x in entry_rows if x["first_gold_rank"] and x["first_gold_rank"] <= k), len(entry_rows)) for k in (1, 3, 5)}
    recall5 = round(statistics.mean(len(x["entries_in_top5"]) / len(x["gold_entries"]) for x in entry_rows), 4)
    mrr = round(statistics.mean(1 / x["first_gold_rank"] if x["first_gold_rank"] else 0 for x in entry_rows), 4)
    complete_rows = [x for x in rows if x["expected"] in ANSWERABLE and (x["gold_entries"] or x["gold_facts"])]
    complete = lambda x: len(x["entries_in_top5"]) == len(x["gold_entries"]) and not x["facts_missing"]  # noqa: E731
    multi = [x for x in complete_rows if len(x["gold_entries"]) + len(x["gold_facts"]) >= 2]
    fact_rows = [x for x in rows if x["expected"] in ANSWERABLE and x["gold_facts"]]
    clarify_rows = [x for x in rows if x["expected"] == "clarify"]
    refuse_rows = [x for x in rows if x["expected"] == "refuse"]
    no_evidence_refusals = [x for x in refuse_rows if not x["gold_entries"] and not x["gold_facts"]]
    answer_rows = [x for x in rows if x["expected"] in ANSWERABLE]
    action_rows = [x for x in rows if x["expected_action"]]
    failures = {
        "entry_miss_at_5": [{"id": x["id"], "question": x["question"], "gold": x["gold_entries"], "top5": x["top5"]}
                            for x in entry_rows if not x["entries_in_top5"]],
        "incomplete": [{"id": x["id"], "missing_entries": [e for e in x["gold_entries"] if e not in x["entries_in_top5"]],
                        "missing_facts": x["facts_missing"]} for x in complete_rows if not complete(x)],
        "route": [{"id": x["id"], "question": x["question"], "gold": x["gold_route"], "got": x["route"]}
                  for x in rows if x["route"] != x["gold_route"]],
        "disposition": [{"id": x["id"], "expected": x["expected"], "got": x["disposition"]}
                        for x in rows if x["disposition"] not in DISPOSITION_MATCH[x["expected"]]],
        "actions": [{"id": x["id"], "expected": x["expected_action"], "got": x["actions"]}
                    for x in action_rows if x["expected_action"] not in x["actions"]],
    }
    return {
        "method": method,
        "effective_methods": sorted({x["effective_method"] for x in rows}),
        "entry_retrieval": {"questions": len(entry_rows), "hit_at_1": hit[1], "hit_at_3": hit[3], "hit_at_5": hit[5],
                            "recall_at_5": recall5, "mrr": mrr},
        "complete_evidence": share(sum(1 for x in complete_rows if complete(x)), len(complete_rows)),
        "complete_evidence_multi_source": share(sum(1 for x in multi if complete(x)), len(multi)),
        "exact_facts": share(sum(1 for x in fact_rows if not x["facts_missing"]), len(fact_rows)),
        "ambiguity_flagged": share(sum(1 for x in clarify_rows if x["disposition"] in ("clarify", "request_context")), len(clarify_rows)),
        "refusals": share(sum(1 for x in refuse_rows if x["disposition"] == "refuse"), len(refuse_rows)),
        "insufficient_evidence_identified": share(sum(1 for x in no_evidence_refusals if x["evidence_status"] == "insufficient"),
                                                  len(no_evidence_refusals)),
        "false_abstentions": share(sum(1 for x in answer_rows if x["disposition"] in ("insufficient", "refuse")), len(answer_rows)),
        "routing": share(sum(1 for x in rows if x["route"] == x["gold_route"]), len(rows)),
        "disposition": share(sum(1 for x in rows if x["disposition"] in DISPOSITION_MATCH[x["expected"]]), len(rows)),
        "actions": share(sum(1 for x in action_rows if x["expected_action"] in x["actions"]), len(action_rows)),
        "latency_ms": {"median": round(statistics.median(latencies), 3), "p95": round(percentile(latencies, 0.95), 3),
                       "max": round(max(latencies), 3)},
        "failures": failures,
        "rows": rows,
    }


def main(methods: list[str]) -> dict:
    all_questions = evalset.load()
    recorded = LOCK_FILE.read_text(encoding="utf-8").strip()
    computed = evalset.locked_digest(all_questions)
    if recorded != computed:
        raise SystemExit(f"locked evaluation split changed: recorded {recorded}, computed {computed}")
    dev = [q for q in all_questions if q["split"] == "dev"]
    del all_questions                                         # nothing below may see locked questions
    fixtures = json.loads((ASSISTANT / "eval" / "fixtures.json").read_text(encoding="utf-8"))["fixtures"]

    resources: dict = {}
    try:
        import psutil
        proc = psutil.Process()
        rss = lambda: round(proc.memory_info().rss / 2**20, 1)  # noqa: E731
    except ImportError:
        rss = lambda: None  # noqa: E731
    resources["rss_mib_start"] = rss()
    retriever = Retriever("bm25")
    resources["bm25_build_ms"] = round(retriever.bm25_build_seconds * 1000, 2)
    resources["bm25_index"] = {"entries": len(retriever.entries), "vocabulary": len(retriever.bm25.vocabulary)}
    resources["rss_mib_after_bm25"] = rss()
    fact_ids = set(retriever.facts.facts)
    if any(m != "bm25" for m in methods):
        from .semantic import SemanticIndex
        knowledge = json.loads((ASSISTANT / "knowledge" / "knowledge.json").read_text(encoding="utf-8"))
        sem = SemanticIndex.load(knowledge["entries"], knowledge["entries_sha256"])
        retriever.semantic = sem
        resources["semantic"] = {"available": sem.available, "reason": sem.reason, "model": sem.meta.get("model"),
                                 "revision": sem.meta.get("revision"), "dim": sem.meta.get("dim"),
                                 "load_and_index_s": round(sem.build_seconds, 2), "vectors_from_cache": sem.from_cache}
        resources["rss_mib_after_semantic"] = rss()
    results = {m: evaluate(retriever, m, dev, fixtures, fact_ids) for m in methods}
    out = {
        "milestone": "PIP-02",
        "split": "dev",
        "questions": len(dev),
        "locked_sha256": {"recorded": recorded, "computed": computed, "verified": True},
        "knowledge_entries_sha256": retriever.entries_sha256,
        "thresholds": {"bm25_floor": __import__("pipkb.retrieve", fromlist=["x"]).BM25_FLOOR,
                       "cosine_floor": __import__("pipkb.retrieve", fromlist=["x"]).COSINE_FLOOR, "rrf_k": 60, "top_k": 5},
        "resources": resources,
        "results": results,
    }
    RESULTS.parent.mkdir(parents=True, exist_ok=True)
    RESULTS.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return out


def summary(out: dict) -> str:
    lines = [f"dev questions: {out['questions']}  locked hash verified: {out['locked_sha256']['verified']}"]
    for m, r in out["results"].items():
        e = r["entry_retrieval"]
        lines.append(
            f"{m:8s} hit@1 {e['hit_at_1']['n']}/{e['hit_at_1']['of']}  hit@3 {e['hit_at_3']['n']}  hit@5 {e['hit_at_5']['n']}  "
            f"R@5 {e['recall_at_5']}  MRR {e['mrr']}  complete {r['complete_evidence']['n']}/{r['complete_evidence']['of']}  "
            f"multi {r['complete_evidence_multi_source']['n']}/{r['complete_evidence_multi_source']['of']}  "
            f"facts {r['exact_facts']['n']}/{r['exact_facts']['of']}  route {r['routing']['n']}/{r['routing']['of']}  "
            f"disp {r['disposition']['n']}/{r['disposition']['of']}  actions {r['actions']['n']}/{r['actions']['of']}  "
            f"lat {r['latency_ms']['median']}/{r['latency_ms']['p95']} ms  [{','.join(r['effective_methods'])}]")
    return "\n".join(lines)
