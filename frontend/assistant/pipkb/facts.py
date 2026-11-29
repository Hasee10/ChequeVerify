"""Exact-facts registry: every value is read from an authoritative file, never typed by hand.

Kinds keep provenance apart:
  research_frozen  locked-test results and method settings from artifacts/M7 and artifacts/M8
  model_info       a saved /api/model-info response (artifacts/M10/examples)
  backend_config   defaults and codes read from backend/app.py and backend/engine.py
  saved_capture    the frontend's saved API capture (frontend/public/results)
  documented       values stated only in prose (HANDOVER.md, the M8 report), parsed from that text
There is deliberately no kind for live results: those exist only in a user's browser tab.
"""
from __future__ import annotations

import re

from .paths import read_json, read_text

METRICS = "artifacts/M8/COMPARATIVE_METRICS.json"
STATS = "artifacts/M8/STATISTICAL_ANALYSIS.json"
RUNTIME = "artifacts/M8/RUNTIME_REPORT.json"
RUNTIME_PROPOSED = "artifacts/M8/runs/proposed/RUNTIME_REPORT.json"
M8_REPORT = "artifacts/M8/FINAL_EVALUATION_REPORT.md"
M7_CONFIG = "artifacts/M7/FROZEN_CONFIG.json"
MODEL_INFO = "artifacts/M10/examples/model_info.json"
APP = "backend/app.py"
ENGINE = "backend/engine.py"
HANDOVER = "HANDOVER.md"
CAPTURE_POINTER = "frontend/public/results/latest.json"

# Canonical subset names (the workspace's names) and the aliases other documents use.
SUBSETS = {
    "D1_gnhk_words_genuine": {"name": "GNHK words", "source": "GNHK", "field": "words", "synthetic": False,
                              "aliases": ["D1", "GNHK words (160)", "GNHK word crops"]},
    "D4_cvl_numeric_genuine": {"name": "CVL digit strings", "source": "CVL", "field": "numeric", "synthetic": False,
                               "aliases": ["D4", "CVL digits"]},
    "D5_gnhk_numeric_genuine": {"name": "GNHK numeric crops", "source": "GNHK", "field": "numeric", "synthetic": False,
                                "aliases": ["D5 numeric", "D5 GNHK numbers", "GNHK numbers"]},
    "D5_gnhk_words_genuine": {"name": "GNHK number words", "source": "GNHK", "field": "words", "synthetic": False,
                              "aliases": ["D5 words", "D5 GNHK words", "GNHK words (26)"]},
    "D6_syn_numeric_SYNTHETIC": {"name": "Synthetic numeric fields", "source": "synthetic cheque fields", "field": "numeric",
                                 "synthetic": True, "aliases": ["D6 numeric", "synthetic numerics", "synthetic figures"]},
    "D6_syn_words_SYNTHETIC": {"name": "Synthetic written fields", "source": "synthetic cheque fields", "field": "words",
                               "synthetic": True, "aliases": ["D6 written", "synthetic written amounts", "synthetic words"]},
}
PAIRS = {
    "gnhk_pairs_genuine_constructed": {"name": "Constructed pairs of genuine GNHK crops", "synthetic": False},
    "syn_all_SYNTHETIC": {"name": "All synthetic pairs", "synthetic": True},
    "syn_natural_SYNTHETIC": {"name": "Natural synthetic pairs", "synthetic": True},
    "syn_constructed_SYNTHETIC": {"name": "Constructed synthetic pairs", "synthetic": True},
}


def _slug(key: str) -> str:
    return key.replace("->", "_to_")


def _flatten(value, path: list[str], out: list[tuple[list[str], object]]):
    if isinstance(value, dict):
        for k, v in value.items():
            _flatten(v, path + [k], out)
    elif isinstance(value, list) and len(value) == 2 and path and path[-1].endswith("ci95"):
        out.append((path[:-1] + [path[-1] + "_low"], value[0]))
        out.append((path[:-1] + [path[-1] + "_high"], value[1]))
    else:
        out.append((path, value))


def _pointer(path: list[str]) -> str:
    return "#/" + "/".join(p.replace("~", "~0").replace("/", "~1") for p in path)


def _fact(fid, value, kind, source, **meta):
    f = {"id": fid, "value": value, "kind": kind, "source": source}
    f.update({k: v for k, v in meta.items() if v is not None})
    return f


def _match(pattern: str, text: str, source: str, cast=float):
    m = re.search(pattern, text)
    if not m:
        raise ValueError(f"{source}: pattern not found: {pattern}")
    return [cast(g.replace(",", "")) for g in m.groups()]


def research_facts() -> list[dict]:
    facts: list[dict] = []
    metrics = read_json(METRICS)
    leaves: list = []
    _flatten({k: v for k, v in metrics.items() if k != "proposed_config"}, [], leaves)
    for path, value in leaves:
        top = path[0]
        if top == "split":
            facts.append(_fact("bench.split", value, "research_frozen", METRICS + "#/split"))
            continue
        subset = path[1] if len(path) > 1 else None
        meta = {}
        if top == "datasets" or top == "improvements_vs_regressions":
            meta = {"subset": subset, "synthetic": SUBSETS[subset]["synthetic"]}
        elif top == "pairs":
            meta = {"pair_group": subset, "synthetic": PAIRS[subset]["synthetic"],
                    "method": path[2] if len(path) > 2 and path[2] in ("baseline", "proposed") else None}
        prefix = {"datasets": "bench", "pairs": "bench.pairs", "improvements_vs_regressions": "bench.improvements"}[top]
        rest = path[1:]
        fid = ".".join([prefix] + [_slug(p) for p in rest])
        facts.append(_fact(fid, value, "research_frozen", METRICS + _pointer(path), split="test", **meta))

    stats = read_json(STATS)["results"]
    leaves = []
    _flatten(stats, [], leaves)
    for path, value in leaves:
        group = path[0]
        meta = {"subset": group, "synthetic": SUBSETS[group]["synthetic"]} if group in SUBSETS else {}
        fid = "stats." + ".".join(_slug(p) for p in path)
        facts.append(_fact(fid, value, "research_frozen", STATS + _pointer(["results"] + path), split="test", **meta))
    facts.append(_fact("stats.method", read_json(STATS)["method"], "research_frozen", STATS + "#/method"))

    # Composition of the locked test split, derived from the per-subset counts.
    ds = metrics["datasets"]
    eligible = sum(d["n_eligible"] for d in ds.values())
    blank = sum(d["blank_fields"] for d in ds.values())
    gnhk_pairs = metrics["pairs"]["gnhk_pairs_genuine_constructed"]["proposed"]
    syn_pairs = metrics["pairs"]["syn_all_SYNTHETIC"]["proposed"]
    derived = METRICS + " (sum over #/datasets or #/pairs)"
    facts += [
        _fact("test.eligible_entries", eligible, "research_frozen", derived, split="test"),
        _fact("test.blank_fields", blank, "research_frozen", derived, split="test"),
        _fact("test.entries_total", eligible + blank, "research_frozen", derived, split="test"),
        _fact("test.genuine_eligible", sum(d["n_eligible"] for k, d in ds.items() if not SUBSETS[k]["synthetic"]),
              "research_frozen", derived, split="test"),
        _fact("test.pairs_total", gnhk_pairs["n_eligible"] + gnhk_pairs["unresolved"] + syn_pairs["n_eligible"] + syn_pairs["unresolved"],
              "research_frozen", derived, split="test"),
        _fact("test.pairs_labelled", gnhk_pairs["n_eligible"] + syn_pairs["n_eligible"], "research_frozen", derived, split="test"),
    ]

    config = metrics["proposed_config"]
    frozen = read_json(M7_CONFIG)
    if frozen["method_config"] != config:
        raise ValueError("proposed_config in COMPARATIVE_METRICS differs from artifacts/M7/FROZEN_CONFIG.json")
    for k, v in config.items():
        facts.append(_fact(f"athn.{k}", v, "research_frozen", M7_CONFIG + _pointer(["method_config", k])))
    facts.append(_fact("athn.selection", frozen["selection_used"], "research_frozen", M7_CONFIG + "#/selection_used"))
    facts.append(_fact("athn.backend_default_rule", frozen["backend_default_rule"], "research_frozen", M7_CONFIG + "#/backend_default_rule"))
    facts.append(_fact("athn.p2_word_segmentation_adopted", frozen["p2_word_segmentation"]["adopted"], "research_frozen",
                       M7_CONFIG + "#/p2_word_segmentation/adopted"))

    runtime = read_json(RUNTIME)
    for method in ("baseline", "proposed"):
        for k in ("n", "median", "p95", "total"):
            facts.append(_fact(f"runtime.{method}.{k}", runtime[method][k], "research_frozen", RUNTIME + _pointer([method, k]),
                               unit=None if k == "n" else "s", split="test"))
    facts.append(_fact("runtime.resized_by_proposed", runtime["resized_by_proposed"], "research_frozen", RUNTIME + "#/resized_by_proposed"))
    facts.append(_fact("runtime.proposed_preprocess_median", runtime["proposed_preprocess_overhead"]["median"], "research_frozen",
                       RUNTIME + "#/proposed_preprocess_overhead/median", unit="s"))
    facts.append(_fact("runtime.cpu", read_json(RUNTIME_PROPOSED)["cpu"], "research_frozen", RUNTIME_PROPOSED + "#/cpu"))

    # The over-10 s / over-120 s counts and maxima exist only in the M8 report's runtime table.
    report = read_text(M8_REPORT)
    for label, method in (("baseline", "baseline"), ("ATHN", "proposed")):
        over10, over120, mx = _match(rf"\| {label} \| [\d.]+ s \| [\d.]+ s \| (\d+) \| (\d+) \| ([\d.]+) s \|", report, M8_REPORT)
        src = M8_REPORT + " § Runtime (CPU, per unique input)"
        facts += [
            _fact(f"runtime.{method}.over_10s", int(over10), "documented", src, split="test"),
            _fact(f"runtime.{method}.over_120s", int(over120), "documented", src, split="test"),
            _fact(f"runtime.{method}.max", mx, "documented", src, unit="s", split="test"),
        ]
    (lines,) = _match(r"The tail comes from the (\d+) resized synthetic written lines", report, M8_REPORT, int)
    facts.append(_fact("runtime.resized_written_lines", lines, "documented", M8_REPORT + " § Runtime (CPU, per unique input)", split="test"))

    handover = read_text(HANDOVER)
    syn_px, gen_px = _match(r"about (\d+) px tall, against about (\d+) px for genuine text", handover, HANDOVER, int)
    facts += [
        _fact("diagnosis.synthetic_text_height_px", syn_px, "documented", HANDOVER + " § Our contribution", unit="px"),
        _fact("diagnosis.genuine_text_height_px", gen_px, "documented", HANDOVER + " § Our contribution", unit="px"),
    ]
    (variants,) = _match(r"([\d,]+) stress variants", handover, HANDOVER, int)
    facts.append(_fact("diagnosis.stress_variants", variants, "documented", HANDOVER + " § Our contribution"))
    return facts


def model_facts() -> list[dict]:
    info = read_json(MODEL_INFO)["response"]
    facts = [
        _fact(f"model.{k}", info[k], "model_info", MODEL_INFO + _pointer(["response", k]))
        for k in ("model", "checkpoint_sha256", "upstream_commit", "parameter_count", "dictionary", "preprocessing",
                  "decoding", "device", "default_mode", "limitations")
    ]
    beam, max_len = _match(r"beam (\d+), max_len (\d+)", info["decoding"], MODEL_INFO, int)
    facts += [
        _fact("model.beam_width", beam, "model_info", MODEL_INFO + "#/response/decoding"),
        _fact("model.max_length", max_len, "model_info", MODEL_INFO + "#/response/decoding"),
    ]
    return facts


def backend_facts() -> list[dict]:
    app = read_text(APP)
    engine = read_text(ENGINE)
    src = lambda name: f"{APP} § {name}"  # noqa: E731
    (max_mib,) = _match(r'MAX_BYTES = env\("CV_MAX_UPLOAD_BYTES", (\d+) \* 1024 \* 1024', app, APP, int)
    (side,) = _match(r'MAX_SIDE = env\("CV_MAX_IMAGE_SIDE", (\d+)', app, APP, int)
    (pixels,) = _match(r'MAX_PIXELS = env\("CV_MAX_IMAGE_PIXELS", ([\d_]+)', app, APP, lambda s: int(s.replace("_", "")))
    (min_side,) = _match(r"MIN_SIDE = (\d+)", app, APP, int)
    (timeout,) = _match(r'TIMEOUT_S = env\("CV_INFERENCE_TIMEOUT_S", ([\d.]+)', app, APP)
    (concurrency,) = _match(r'env\("CV_MAX_CONCURRENCY", (\d+)', app, APP, int)
    (queue,) = _match(r'env\("CV_QUEUE_TIMEOUT_S", ([\d.]+)', app, APP)
    formats = re.findall(r'"(image/(?:png|jpeg))":', app)
    codes = sorted({(int(s), c) for s, c in re.findall(r'(?:ApiError|err)\((\d{3}), "([a-z_]+)"', app)})
    reasons = re.findall(r'reasons\.append\(f?"([a-z_]+):', engine)
    return [
        _fact("limits.max_upload_mib", max_mib, "backend_config", src("MAX_BYTES"), unit="MiB"),
        _fact("limits.max_upload_bytes", max_mib * 1024 * 1024, "backend_config", src("MAX_BYTES"), unit="bytes"),
        _fact("limits.max_image_side_px", side, "backend_config", src("MAX_SIDE"), unit="px"),
        _fact("limits.max_image_pixels", pixels, "backend_config", src("MAX_PIXELS"), unit="pixels"),
        _fact("limits.min_side_px", min_side, "backend_config", src("MIN_SIDE"), unit="px"),
        _fact("limits.inference_timeout_s", timeout, "backend_config", src("TIMEOUT_S"), unit="s"),
        _fact("limits.verify_client_wait_s", timeout * 2, "backend_config",
              "API_CONTRACT.md § POST /api/verify (at least twice CV_INFERENCE_TIMEOUT_S)", unit="s"),
        _fact("limits.max_concurrency", concurrency, "backend_config", src("CV_MAX_CONCURRENCY")),
        _fact("limits.queue_timeout_s", min(queue, timeout), "backend_config", src("CV_QUEUE_TIMEOUT_S"), unit="s"),
        _fact("limits.formats", formats, "backend_config", src("ALLOWED")),
        _fact("api.error_codes", [{"status": s, "code": c} for s, c in codes], "backend_config", APP),
        _fact("api.reason_codes", reasons, "backend_config", f"{ENGINE} § decision_reasons"),
    ]


def capture_facts() -> list[dict]:
    """Saved API capture shown under Archived comparisons: recorded, not live, not research."""
    pointer = read_json(CAPTURE_POINTER)
    manifest_path = "frontend/public" + pointer["manifest"]
    manifest = read_json(manifest_path)
    facts = [_fact("capture.captured_at", manifest.get("captured_at"), "saved_capture", manifest_path + "#/captured_at")]
    for record in manifest["records"]:
        if record.get("kind") not in ("recognition", "verification") or not record.get("response"):
            continue
        rel = "frontend/public" + record["response"]          # web path served from frontend/public
        body = read_json(rel)
        rid = record["id"].replace("-", "_")
        if "decision" in body:
            facts += [
                _fact(f"capture.{rid}.decision", body["decision"], "saved_capture", rel + "#/decision"),
                _fact(f"capture.{rid}.mode", body["mode"], "saved_capture", rel + "#/mode"),
                _fact(f"capture.{rid}.numeric_raw_text", body["numeric"]["raw_text"], "saved_capture", rel + "#/numeric/raw_text"),
                _fact(f"capture.{rid}.written_raw_text", body["written"]["raw_text"], "saved_capture", rel + "#/written/raw_text"),
                _fact(f"capture.{rid}.total_latency_seconds", body["total_latency_seconds"], "saved_capture",
                      rel + "#/total_latency_seconds", unit="s"),
            ]
        else:
            facts += [
                _fact(f"capture.{rid}.raw_text", body["raw_text"], "saved_capture", rel + "#/raw_text"),
                _fact(f"capture.{rid}.parsed_value", body["parsed_value"], "saved_capture", rel + "#/parsed_value"),
                _fact(f"capture.{rid}.mode", body["mode"], "saved_capture", rel + "#/mode"),
                _fact(f"capture.{rid}.total_latency_seconds", body["latency_seconds"]["total"], "saved_capture",
                      rel + "#/latency_seconds/total", unit="s"),
            ]
    return facts


def build() -> dict:
    facts = research_facts() + model_facts() + backend_facts() + capture_facts()
    ids = [f["id"] for f in facts]
    duplicates = {i for i in ids if ids.count(i) > 1}
    if duplicates:
        raise ValueError(f"duplicate fact ids: {sorted(duplicates)}")
    return {
        "version": 1,
        "note": "Generated by `python -m pipkb build` from authoritative files. Do not edit by hand.",
        "kinds": {
            "research_frozen": "Frozen locked-test results and method settings (artifacts/M7, artifacts/M8).",
            "documented": "Values stated in project prose, parsed from the cited section.",
            "model_info": "A saved /api/model-info response from the frozen backend.",
            "backend_config": "Defaults and codes read from the frozen backend source.",
            "saved_capture": "The workspace's saved API capture (Archived comparisons). Recorded, not live.",
        },
        "subsets": SUBSETS,
        "pair_groups": PAIRS,
        "facts": facts,
    }
