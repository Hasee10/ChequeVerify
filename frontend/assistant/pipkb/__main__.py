"""Usage (from frontend/assistant):
  python -m pipkb build   regenerate facts/facts.json and knowledge/knowledge.json
  python -m pipkb check   fail if either generated file differs from what the sources produce
  python -m pipkb lock-eval   record the SHA-256 of the locked evaluation questions (deliberate step)
"""
from __future__ import annotations

import sys

from . import entries, facts
from .paths import FACTS_FILE, KNOWLEDGE_FILE, dump_json


def generated() -> dict:
    registry = facts.build()
    return {FACTS_FILE: dump_json(registry), KNOWLEDGE_FILE: dump_json(entries.build(registry))}


def main(argv: list[str]) -> int:
    command = argv[1] if len(argv) > 1 else "check"
    if command == "lock-eval":
        from .evalset import write_lock
        print(f"locked evaluation split: {write_lock()}")
        return 0
    outputs = generated()
    if command == "build":
        for path, text in outputs.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8", newline="\n")
            print(f"wrote {path.relative_to(path.parents[2])}")
        return 0
    stale = [p for p, text in outputs.items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    for p in stale:
        print(f"out of date: {p}  (run python -m pipkb build)")
    return 1 if stale else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
