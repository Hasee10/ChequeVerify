"""Curated knowledge entries: parse, validate and render.

Entry files (knowledge/entries/*.md) use a small, strict format:

    category: troubleshooting                      first non-heading line of the file

    ## trouble.busy | The server says it is busy   "## <id> | <title>"
    sources: API § `busy`; SETUP § 503 `busy`      "<source id> § <anchor>", separated by ";"
    Plain prose. Numbers appear only as {{fact:<fact id>}} placeholders.

Every anchor must occur verbatim in its source file, so a reviewer can find the passage and a
rename in the source breaks the test instead of silently orphaning the entry.
"""
from __future__ import annotations

import hashlib
import json
import re

from .paths import ENTRIES, REPO, SOURCES_FILE

CATEGORIES = {
    "navigation": "Application navigation",
    "verification": "Cheque verification workflows",
    "recognition": "Amount recognition workflows",
    "upload": "Image upload requirements",
    "fields": "Field selection and cropping",
    "methods": "Baseline versus ATHN",
    "research": "Research methodology",
    "metrics": "Evaluation metrics",
    "limitations": "Model limitations",
    "troubleshooting": "Troubleshooting and error explanations",
    "privacy": "Privacy and data handling",
    "faq": "Frequently asked questions",
}
ID_RE = re.compile(r"^[a-z]+(\.[a-z0-9-]+)+$")
PLACEHOLDER = re.compile(r"\{\{fact:([A-Za-z0-9_.\-]+)\}\}")
CODE_SPAN = re.compile(r"`[^`]*`")
BARE_NUMBER = re.compile(r"(?<![\w.])\d+(?:[.,]\d+)*(?![\w])")
ALLOWED_NUMBERS = {"2026"}                       # the paper's year in its citation
# Claims Pip must never make. Entries may explain that these are false, so the patterns target
# assertions, not mentions.
FORBIDDEN = [
    re.compile(p, re.I) for p in (
        r"\bdetects? (?:fraud|forger(?:y|ies)|forged)",
        r"\bverif(?:y|ies) (?:that )?(?:the )?cheque is (?:authentic|genuine)",
        r"\b\d+\s?% (?:confident|confidence|accurate)",
        r"\bautomatically (?:detects?|finds?|locates?) (?:the )?(?:amount )?fields?",
        r"\bguarantee(?:s|d)? (?:that )?(?:the )?(?:amount|result|reading)",
    )
]
NEGATION = re.compile(r"\b(?:not|never|no|cannot|neither|nor|without)\b[^.;]*$", re.I)


def forbidden_claims(text: str) -> list[str]:
    """Assertions Pip must never make. A match preceded in the same clause by a negation
    ("does not detect fraud") is a correct statement of a limitation, not a claim."""
    found = []
    for pattern in FORBIDDEN:
        for m in pattern.finditer(text):
            clause = text[max(0, m.start() - 60):m.start()]
            if not NEGATION.search(clause):
                found.append(m.group(0))
    return found


SECRET = re.compile(r"(gsk_[A-Za-z0-9]{8,}|sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{12,}|-----BEGIN [A-Z ]*KEY-----|GROQ_API_KEY\s*=\s*\S+)")
PERSONAL = re.compile(r"([\w.+-]+@[\w-]+\.[\w.]+|data:image/|\b\d{9,}\b)")


def load_sources() -> dict[str, dict]:
    data = json.loads(SOURCES_FILE.read_text(encoding="utf-8"))
    return {s["id"]: s for s in data["sources"]}


def parse_file(path) -> tuple[str | None, list[dict]]:
    text = path.read_text(encoding="utf-8")
    category = None
    m = re.search(r"^category:\s*(\S+)\s*$", text, re.M)
    if m:
        category = m.group(1)
    entries = []
    for block in re.split(r"^## ", text, flags=re.M)[1:]:
        head, _, rest = block.partition("\n")
        eid, _, title = head.partition("|")
        lines = rest.strip("\n").split("\n")
        sources_line = lines[0] if lines and lines[0].startswith("sources:") else ""
        body = "\n".join(lines[1:] if sources_line else lines).strip()
        refs = []
        for part in sources_line[len("sources:"):].split(";"):
            if part.strip():
                sid, _, anchor = part.strip().partition(" § ")
                refs.append({"source": sid.strip(), "anchor": anchor.strip()})
        entries.append({"id": eid.strip(), "title": title.strip(), "category": category,
                        "file": path.name, "sources": refs, "body": body})
    return category, entries


def load_entries() -> list[dict]:
    out = []
    for path in sorted(ENTRIES.glob("*.md")):
        out.extend(parse_file(path)[1])
    return out


def _render_value(value) -> str:
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))          # 120.0 and 120 are the same value; no rounding happens
    if isinstance(value, list):
        return ", ".join(_render_value(v) for v in value)
    return str(value)


def render(body: str, facts: dict[str, dict]) -> str:
    return PLACEHOLDER.sub(lambda m: _render_value(facts[m.group(1)]["value"]), body)


def validate(registry: dict) -> list[str]:
    facts = {f["id"]: f for f in registry["facts"]}
    sources = load_sources()
    problems: list[str] = []
    seen: set[str] = set()
    for path in sorted(ENTRIES.glob("*.md")):
        category, entries = parse_file(path)
        if category not in CATEGORIES:
            problems.append(f"{path.name}: unknown or missing category {category!r}")
        if not entries:
            problems.append(f"{path.name}: no entries")
        for e in entries:
            where = f"{path.name}:{e['id']}"
            if not ID_RE.match(e["id"]):
                problems.append(f"{where}: id must look like 'area.topic'")
            if e["id"] in seen:
                problems.append(f"{where}: duplicate id")
            seen.add(e["id"])
            if not e["title"]:
                problems.append(f"{where}: missing title")
            if not 40 <= len(e["body"]) <= 1400:
                problems.append(f"{where}: body should be 40–1400 characters, is {len(e['body'])}")
            if not e["sources"]:
                problems.append(f"{where}: no sources line")
            for ref in e["sources"]:
                s = sources.get(ref["source"])
                if not s:
                    problems.append(f"{where}: unknown source {ref['source']!r}")
                    continue
                if s["status"] != "authoritative":
                    problems.append(f"{where}: source {ref['source']} is {s['status']}, not authoritative")
                    continue
                file = REPO / s["path"]
                if not file.exists():
                    problems.append(f"{where}: source file missing: {s['path']}")
                elif not ref["anchor"]:
                    problems.append(f"{where}: source {ref['source']} has no section anchor")
                elif ref["anchor"].strip("`") not in file.read_text(encoding="utf-8"):
                    problems.append(f"{where}: anchor not found in {s['path']}: {ref['anchor']!r}")
            for fid in PLACEHOLDER.findall(e["body"]):
                if fid not in facts:
                    problems.append(f"{where}: unknown fact {fid!r}")
            prose = CODE_SPAN.sub("", PLACEHOLDER.sub("", e["body"]))
            stray = [n for n in BARE_NUMBER.findall(prose) if n not in ALLOWED_NUMBERS]
            if stray:
                problems.append(f"{where}: numbers must come from the facts registry, found {stray}")
            rendered = PLACEHOLDER.sub(
                lambda m: _render_value(facts[m.group(1)]["value"]) if m.group(1) in facts else "", e["body"])
            for claim in forbidden_claims(rendered):
                problems.append(f"{where}: forbidden claim {claim!r}")
            if SECRET.search(rendered):
                problems.append(f"{where}: looks like a secret")
            if PERSONAL.search(rendered):
                problems.append(f"{where}: looks like personal data or embedded image data")
    return problems


def build(registry: dict) -> dict:
    problems = validate(registry)
    if problems:
        raise ValueError("knowledge entries are invalid:\n  " + "\n  ".join(problems))
    facts = {f["id"]: f for f in registry["facts"]}
    sources = load_sources()
    out = []
    for e in load_entries():
        out.append({
            "id": e["id"],
            "title": e["title"],
            "category": e["category"],
            "text": render(e["body"], facts),
            "facts": sorted(set(PLACEHOLDER.findall(e["body"]))),
            "sources": [{"source": r["source"], "path": sources[r["source"]]["path"], "section": r["anchor"]} for r in e["sources"]],
        })
    digest = hashlib.sha256(json.dumps(out, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
    return {
        "version": 1,
        "note": "Generated by `python -m pipkb build` from knowledge/entries/*.md and facts/facts.json. Do not edit by hand.",
        "categories": CATEGORIES,
        "entries_sha256": digest,
        "entries": out,
    }
