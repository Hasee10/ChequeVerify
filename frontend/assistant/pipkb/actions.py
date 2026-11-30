"""Validate the action allowlist against the frontend as it exists now."""
from __future__ import annotations

import json
import re

from .paths import ACTIONS_FILE, read_json, read_text

APP = "frontend/src/App.tsx"
SAMPLES = "frontend/src/lib/sampleLibrary.ts"
CAPTURE_POINTER = "frontend/public/results/latest.json"


def load() -> dict:
    return json.loads(ACTIONS_FILE.read_text(encoding="utf-8"))


def app_routes() -> set[str]:
    return set(re.findall(r'path="(/[^"*]*)"', read_text(APP)))


def lab_sample_ids() -> set[str]:
    """labSamples (src/lib/sampleLibrary.ts) is built from these two generated modules."""
    ids: set[str] = set()
    for module in ("frontend/src/generated/workspaceSamples.ts", "frontend/src/generated/sampleStudies.ts"):
        ids |= set(re.findall(r'^\s*"?id"?:\s*"([^"]+)"', read_text(module), re.M))
    return ids


def capture_ids(kind: str) -> set[str]:
    manifest = read_json("frontend/public" + read_json(CAPTURE_POINTER)["manifest"])
    return {r["id"] for r in manifest["records"] if r.get("kind") == kind}


def _locator_found(locator: dict, file: str) -> bool:
    source = read_text(file)
    (kind, value), = locator.items()
    return value in source


def validate() -> list[str]:
    reg = load()
    problems: list[str] = []
    forbidden = set(reg["rules"]["forbidden_types"])
    if reg["rules"].get("requires_user_click") is not True:
        problems.append("rules.requires_user_click must be true")
    for name in reg["action_types"]:
        if name in forbidden:
            problems.append(f"action type {name} is forbidden")
    existing = app_routes()
    routes = {r["id"]: r for r in reg["routes"]}
    for r in reg["routes"]:
        if r["path"] not in existing:
            problems.append(f"route {r['id']}: {r['path']} is not a route in {APP}")
        for param, spec in r.get("query", {}).items():
            source = spec.get("values_from")
            if source == "lab_samples" and not lab_sample_ids():
                problems.append(f"route {r['id']}: no lab samples found for ?{param}")
            if source and source.startswith("saved_capture_records:") and not capture_ids(source.split(":")[1]):
                problems.append(f"route {r['id']}: no saved capture records for ?{param}")
    lab = read_text("frontend/src/components/results/LiveLab.tsx") + read_text("frontend/src/pages/CapturedResults.tsx")
    for param in ("sample", "upload", "example"):
        if f'"{param}"' not in lab:
            problems.append(f"query parameter {param!r} is not read by the lab pages")
    targets = {t["id"]: t for t in reg["targets"]}
    if len(targets) != len(reg["targets"]):
        problems.append("duplicate target ids")
    for t in reg["targets"]:
        for route in ([t["route"]] if isinstance(t["route"], str) else t["route"]):
            if route != "*" and route not in routes:
                problems.append(f"target {t['id']}: unknown route {route}")
        if len(t["locator"]) != 1 or next(iter(t["locator"])) not in ("aria-label", "text"):
            problems.append(f"target {t['id']}: locator must be a single aria-label or text")
        elif not _locator_found(t["locator"], t["file"]):
            problems.append(f"target {t['id']}: {t['locator']} not found in {t['file']}")
        if '"' + t["id"] + '"' not in read_text(t["file"]):
            problems.append(f"target {t['id']}: no stable data-pip-target identifier in {t['file']}")
        if t.get("sensitive") and t["sensitive"] not in forbidden:
            problems.append(f"target {t['id']}: sensitive kind {t['sensitive']!r} is not a forbidden action type")
    for d in reg["drawers"]:
        if d["route"] not in routes:
            problems.append(f"drawer {d['id']}: unknown route")
        elif not _locator_found(d["locator"], d["file"]):
            problems.append(f"drawer {d['id']}: {d['locator']} not found in {d['file']}")
    for tour in reg["tours"]:
        for step in tour["steps"]:
            t = targets.get(step)
            if not t:
                problems.append(f"tour {tour['id']}: unknown target {step}")
                continue
            allowed = [t["route"]] if isinstance(t["route"], str) else t["route"]
            if "*" not in allowed and tour["route"] not in allowed:
                problems.append(f"tour {tour['id']}: target {step} is not on {tour['route']}")
    return problems
