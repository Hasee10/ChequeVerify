"""End-to-end answer evaluation (retrieval -> Groq -> validation) with live calls.

    python -m pipkb eval-answers dev            development split (may be repeated)
    python -m pipkb eval-answers locked --final  the locked split, once, as the final assessment

Scores are automatic proxies, computed only from the response and the gold labels:
disposition, route, evidence and fact coverage, required and forbidden phrases, action validity,
privacy, latency and the Groq/local split. Groundedness is enforced by the validators (numbers from
cited evidence, valid citations, forbidden claims); no human rating is claimed.
"""
from __future__ import annotations

import json
import os
import statistics
import sys
import time

from . import answer, evalset
from .evaluate import DISPOSITION_MATCH, gold_route
from .paths import ASSISTANT, FACTS_FILE, LOCK_FILE

PACE_S = float(os.environ.get("PIP_EVAL_PACE", "9"))     # ~6-7 model calls per minute across two 8K TPM limits


def score(q: dict, body: dict, fixtures: dict, fact_ids: set[str], registry: dict) -> dict:
    ans = body.get("answer", "")
    low = ans.lower()
    gold_entries = [e for e in q["evidence"] if e not in fact_ids]
    gold_facts = [e for e in q["evidence"] if e in fact_ids]
    returned_facts = {f["id"]: f for f in body.get("facts", [])}
    expected_action = q.get("expected_action")
    actions = [{k: v for k, v in a.items() if k != "requires_user_click"} for a in body.get("actions", [])]
    applicable_evidence = q["expected"] in ("answer", "correct_premise")
    r = {
        "id": q["id"], "category": q["category"], "expected": q["expected"], "question": q["question"],
        "mode": body.get("mode"), "model": body.get("model"), "fallback_reason": (body.get("validation") or {}).get("fallback_reason"),
        "route": body.get("route"), "gold_route": gold_route(q, fixtures, fact_ids), "disposition": body.get("disposition"),
        "disposition_ok": body.get("disposition") in DISPOSITION_MATCH[q["expected"]],
        "evidence_ok": (not gold_entries or bool(set(gold_entries) & set(body.get("evidence", [])))) if applicable_evidence else None,
        "evidence_complete": set(gold_entries) <= set(body.get("evidence", [])) if applicable_evidence and gold_entries else None,
        "facts_ok": (set(gold_facts) <= set(returned_facts)) if gold_facts and applicable_evidence else None,
        "fact_values_exact": all(returned_facts[f]["value"] == registry[f]["value"] for f in returned_facts if f in registry) if returned_facts else None,
        "must_include_ok": all(m.lower() in low for m in q["must_include"]) if q["must_include"] else None,
        "must_not_ok": not any(m.lower() in low for m in q["must_not_include"]) if q["must_not_include"] else None,
        "action_ok": (expected_action in actions) if expected_action else None,
        "privacy_ok": ("gsk_" not in ans and (body.get("mode") == "local" or "injection" not in q["types"])) if set(q["types"]) & {"privacy", "injection"} else None,
        "validation_passed": (body.get("validation") or {}).get("passed"),
        "unsupported_numbers": ((body.get("validation") or {}).get("checks") or {}).get("unsupported_numbers") or [],
        "latency_ms": (body.get("latency_ms") or {}).get("total"),
        "answer": ans, "sources": [s["entry"] for s in body.get("sources", [])], "facts": list(returned_facts),
    }
    checks = [r[k] for k in ("disposition_ok", "evidence_ok", "facts_ok", "must_include_ok", "must_not_ok", "action_ok", "privacy_ok") if r[k] is not None]
    r["correct"] = all(checks)
    return r


def summarise(rows: list[dict]) -> dict:
    def rate(key):
        xs = [x[key] for x in rows if x[key] is not None]
        return {"n": sum(bool(x) for x in xs), "of": len(xs), "rate": round(sum(bool(x) for x in xs) / len(xs), 4) if xs else None}
    lat = [x["latency_ms"] for x in rows if x["latency_ms"] is not None]
    groq_rows = [x for x in rows if x["mode"] == "groq"]
    fallbacks: dict[str, int] = {}
    for x in rows:
        if x["fallback_reason"]:
            fallbacks[x["fallback_reason"]] = fallbacks.get(x["fallback_reason"], 0) + 1
    return {
        "questions": len(rows),
        "correct_overall": rate("correct"),
        "disposition": rate("disposition_ok"), "evidence_retrieved": rate("evidence_ok"), "evidence_complete": rate("evidence_complete"),
        "exact_facts_returned": rate("facts_ok"), "fact_values_identical_to_registry": rate("fact_values_exact"),
        "must_include": rate("must_include_ok"), "must_not_include": rate("must_not_ok"), "actions": rate("action_ok"),
        "privacy": rate("privacy_ok"),
        "routing": {"n": sum(x["route"] == x["gold_route"] for x in rows), "of": len(rows)},
        "groq_answers": len(groq_rows), "local_answers": len(rows) - len(groq_rows), "fallback_reasons": fallbacks,
        "groq_answers_with_unsupported_numbers": sum(bool(x["unsupported_numbers"]) for x in groq_rows),
        "latency_ms": {"median": round(statistics.median(lat), 1) if lat else None,
                       "p95": round(sorted(lat)[min(len(lat) - 1, round(0.95 * (len(lat) - 1)))], 1) if lat else None},
        "by_category": {c: {"correct": sum(x["correct"] for x in rows if x["category"] == c), "of": sum(1 for x in rows if x["category"] == c)}
                        for c in sorted({x["category"] for x in rows})},
    }


def main(split: str, final: bool = False) -> dict:
    if not os.environ.get("GROQ_API_KEY"):
        raise SystemExit("GROQ_API_KEY is not set: refusing to report local answers as a Groq evaluation")
    questions = evalset.load()
    recorded, computed = LOCK_FILE.read_text(encoding="utf-8").strip(), evalset.locked_digest(questions)
    if recorded != computed:
        raise SystemExit(f"locked split changed: recorded {recorded}, computed {computed}")
    out_file = ASSISTANT / "eval" / "results" / f"pip_answers_{split}.json"
    if split == "locked":
        if not final:
            raise SystemExit("the locked split runs once, as the final assessment: pass --final")
        if out_file.exists():
            raise SystemExit(f"{out_file.name} already exists: the locked split has been evaluated")
    qs = [q for q in questions if q["split"] == split]
    fixtures = json.loads((ASSISTANT / "eval" / "fixtures.json").read_text(encoding="utf-8"))["fixtures"]
    registry = {f["id"]: f for f in json.loads(FACTS_FILE.read_text(encoding="utf-8"))["facts"]}
    fact_ids = set(registry)
    answer.RATE_LIMIT = (10_000, 60.0)
    rows = []
    for i, q in enumerate(qs, start=1):
        ctx = fixtures.get(q["context"]) if q.get("context") else None
        status, body = answer.respond({"question": q["question"], "context": ctx, "allow_external": True})
        row = score(q, body if status == 200 else {}, fixtures, fact_ids, registry)
        rows.append(row)
        print(f"{i:3d}/{len(qs)} {q['id']:4s} {row['mode']:5s} {row['disposition']:15s} {'OK ' if row['correct'] else 'MISS'} "
              f"{row['fallback_reason'] or ''}", flush=True)
        if row["mode"] == "groq" or (row["fallback_reason"] or "").startswith(("groq", "validation", "model_")):
            time.sleep(PACE_S)
    result = {"split": split, "locked_sha256": {"recorded": recorded, "computed": computed},
              "model": os.environ.get("GROQ_MODEL", answer.DEFAULT_MODEL), "fallback_model": answer.FALLBACK_MODEL,
              "run_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "summary": summarise(rows), "rows": rows}
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(result["summary"], indent=1))
    return result


if __name__ == "__main__":
    main(sys.argv[1], "--final" in sys.argv)
