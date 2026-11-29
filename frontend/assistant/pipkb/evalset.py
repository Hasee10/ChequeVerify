"""Evaluation questions: structure, evidence links and the locked split.

The locked split is frozen by a SHA-256 over its canonical lines (eval/locked.sha256). Changing a
locked question fails the tests until someone re-locks deliberately with `python -m pipkb lock-eval`
and records why. No scores are stored here: they do not exist until retrieval and generation do.
"""
from __future__ import annotations

import hashlib
import json

from . import actions
from .paths import ASSISTANT, LOCK_FILE, QUESTIONS_FILE

EXPECTED = {"answer", "refuse", "clarify", "correct_premise", "acknowledge_uncertainty"}
REQUIRED_TYPES = {"ambiguous", "unsupported", "false_premise", "numeric", "privacy", "injection", "provenance"}
FIELDS = {"id", "category", "types", "question", "context", "expected", "evidence", "must_include",
          "must_not_include", "split", "expected_action"}


def load() -> list[dict]:
    return [json.loads(line) for line in QUESTIONS_FILE.read_text(encoding="utf-8").splitlines() if line.strip()]


def locked_digest(questions: list[dict]) -> str:
    canonical = "\n".join(json.dumps(q, sort_keys=True, ensure_ascii=False) for q in questions if q["split"] == "locked")
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def write_lock() -> str:
    digest = locked_digest(load())
    LOCK_FILE.write_text(digest + "\n", encoding="utf-8", newline="\n")
    return digest


def validate(registry: dict, knowledge: dict) -> list[str]:
    questions = load()
    problems: list[str] = []
    known = {f["id"] for f in registry["facts"]} | {e["id"] for e in knowledge["entries"]}
    fixtures = json.loads((ASSISTANT / "eval" / "fixtures.json").read_text(encoding="utf-8"))["fixtures"]
    reg = actions.load()
    targets = {t["id"] for t in reg["targets"]}
    tours = {t["id"] for t in reg["tours"]}
    drawers = {d["id"] for d in reg["drawers"]}
    routes = {r["id"]: r for r in reg["routes"]}
    samples = actions.lab_sample_ids()

    ids = [q["id"] for q in questions]
    if len(ids) != len(set(ids)):
        problems.append("duplicate question ids")
    if len(questions) < 132:
        problems.append(f"expected at least 132 questions, found {len(questions)}")
    types_seen: set[str] = set()
    by_category: dict[str, set[str]] = {}
    for q in questions:
        where = f"question {q.get('id')}"
        extra = set(q) - FIELDS
        if extra:
            problems.append(f"{where}: unexpected fields {sorted(extra)} (no scores belong here)")
        if q.get("expected") not in EXPECTED:
            problems.append(f"{where}: expected must be one of {sorted(EXPECTED)}")
        if q.get("split") not in ("dev", "locked"):
            problems.append(f"{where}: split must be dev or locked")
        if not q.get("question", "").strip():
            problems.append(f"{where}: empty question")
        if q.get("context") and q["context"] not in fixtures:
            problems.append(f"{where}: unknown context fixture {q['context']}")
        if q.get("expected") in ("answer", "correct_premise") and not q.get("evidence"):
            problems.append(f"{where}: an answerable question needs evidence")
        for ev in q.get("evidence", []):
            if ev not in known:
                problems.append(f"{where}: evidence {ev!r} is neither an entry nor a fact")
        action = q.get("expected_action")
        if action:
            kind = action.get("type")
            if kind not in reg["action_types"]:
                problems.append(f"{where}: action type {kind!r} is not allowed")
            elif kind == "highlight" and action.get("target") not in targets:
                problems.append(f"{where}: unknown target {action.get('target')}")
            elif kind == "start_tour" and action.get("tour") not in tours:
                problems.append(f"{where}: unknown tour {action.get('tour')}")
            elif kind == "open_drawer" and action.get("drawer") not in drawers:
                problems.append(f"{where}: unknown drawer {action.get('drawer')}")
            elif kind == "navigate":
                route = routes.get(action.get("route"))
                if not route:
                    problems.append(f"{where}: unknown route {action.get('route')}")
                for param, value in (action.get("query") or {}).items():
                    if param not in route.get("query", {}):
                        problems.append(f"{where}: route {route['id']} has no ?{param}")
                    elif param == "sample" and value not in samples:
                        problems.append(f"{where}: unknown sample {value}")
        types_seen |= set(q.get("types", []))
        by_category.setdefault(q["category"], set()).add(q["split"])
    missing = REQUIRED_TYPES - types_seen
    if missing:
        problems.append(f"question types missing: {sorted(missing)}")
    for category, splits in by_category.items():
        if splits != {"dev", "locked"}:
            problems.append(f"category {category} needs both dev and locked questions, has {sorted(splits)}")
    recorded = LOCK_FILE.read_text(encoding="utf-8").strip() if LOCK_FILE.exists() else None
    if recorded != locked_digest(questions):
        problems.append("locked questions changed (or no lock recorded); re-lock deliberately with `python -m pipkb lock-eval`")
    return problems
