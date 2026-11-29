"""Repository locations used by the knowledge foundation. Standard library only."""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ASSISTANT = Path(__file__).resolve().parents[1]          # frontend/assistant
FRONTEND = ASSISTANT.parent                              # frontend
REPO = FRONTEND.parent                                   # repository root

KNOWLEDGE = ASSISTANT / "knowledge"
ENTRIES = KNOWLEDGE / "entries"
SOURCES_FILE = KNOWLEDGE / "sources.json"
KNOWLEDGE_FILE = KNOWLEDGE / "knowledge.json"            # generated
FACTS_FILE = ASSISTANT / "facts" / "facts.json"          # generated
ACTIONS_FILE = ASSISTANT / "actions" / "actions.json"
QUESTIONS_FILE = ASSISTANT / "eval" / "questions.jsonl"
LOCK_FILE = ASSISTANT / "eval" / "locked.sha256"


def repo_path(relative: str) -> Path:
    return REPO / relative


def read_text(relative: str) -> str:
    return repo_path(relative).read_text(encoding="utf-8")


def read_json(relative: str):
    return json.loads(read_text(relative))


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dump_json(value) -> str:
    """Stable JSON text so generated files diff cleanly and drift checks compare bytes."""
    return json.dumps(value, indent=1, ensure_ascii=False, sort_keys=False) + "\n"
