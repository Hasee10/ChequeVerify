"""Bounded live inference over frontend/demo_samples against the running frozen backend.
Each request runs once (no retries). Raw predictions are recorded unchanged; correctness is scored
separately from API success.  Usage (repository root, backend on 127.0.0.1:8000):
    py -3.11 frontend/scripts/run_demo_inference.py
"""
from __future__ import annotations

import json
import random
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEMO = REPO / "frontend" / "demo_samples"
API = "http://127.0.0.1:8000"
OUT = DEMO / "live_results.json"
rng = random.Random(20261130)


def post(path: str, fields: dict, files: dict, timeout: float = 260) -> tuple[int, dict, float]:
    boundary = uuid.uuid4().hex
    body = b""
    for k, v in fields.items():
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    for k, p in files.items():
        mime = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
        body += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"; filename=\"{p.name}\"\r\nContent-Type: {mime}\r\n\r\n".encode()
        body += p.read_bytes() + b"\r\n"
    body += f"--{boundary}--\r\n".encode()
    req = urllib.request.Request(API + path, data=body, method="POST", headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read()), time.perf_counter() - t0
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}"), time.perf_counter() - t0
    except Exception as e:  # client-side timeout or connection failure
        return 0, {"error": {"code": type(e).__name__, "message": str(e)[:200]}}, time.perf_counter() - t0


def main():
    m = json.loads((DEMO / "manifest.json").read_text(encoding="utf-8"))["samples"]
    by = lambda pred: [s for s in m if pred(s)]  # noqa: E731
    results = []

    def recognize(s, field, mode, group):
        status, body, wall = post("/api/recognize", {"field_type": field, "mode": mode}, {"image": DEMO / s["file"]})
        ok = status == 200
        results.append({"group": group, "sample": s["id"], "file": s["file"], "genuine": s["genuine"], "in_our_manifests": s["in_our_manifests"],
                        "endpoint": "recognize", "field_type": field, "mode": mode, "status": status, "request_id": body.get("request_id"),
                        "raw_text": body.get("raw_text") if ok else None, "parsed_value": body.get("parsed_value") if ok else None,
                        "parse_status": body.get("parse_status") if ok else None, "expected_text": s["ground_truth"], "expected_value": s["gt_value"],
                        "value_correct": ok and s["gt_value"] is not None and body.get("parsed_value") == s["gt_value"],
                        "text_exact": ok and body.get("raw_text") == s["ground_truth"],
                        "image": body.get("image"), "latency_s": (body.get("latency_seconds") or {}).get("total"), "wall_s": round(wall, 2),
                        "error": body.get("error")})
        r = results[-1]
        print(f"{group:22s} {s['id'][:34]:34s} {mode:8s} {status} raw={r['raw_text']!r:22s} parsed={r['parsed_value']} expected={s['gt_value'] or s['ground_truth'][:24]!r} {r['wall_s']}s")

    def verify(group, mode, expected, label, fields, files, meta):
        status, body, wall = post("/api/verify", {"mode": mode, **fields}, files, timeout=500)
        ok = status == 200
        results.append({"group": group, "sample": label, "endpoint": "verify", "mode": mode, "status": status, "request_id": body.get("request_id"),
                        "decision": body.get("decision") if ok else None, "expected_relation": expected,
                        "numeric_raw": ok and body["numeric"]["raw_text"], "numeric_parsed": ok and body["numeric"]["parsed_value"],
                        "written_raw": ok and body["written"]["raw_text"], "written_parsed": ok and body["written"]["parsed_value"],
                        "reasons": body.get("reasons"), "rois": body.get("rois"), "latency_s": body.get("total_latency_seconds"),
                        "wall_s": round(wall, 2), "error": body.get("error"), **meta})
        r = results[-1]
        print(f"{group:22s} {label[:34]:34s} {mode:8s} {status} {r['decision']} fig={r['numeric_raw']!r} words={r['written_raw']!r} expected={expected} {r['wall_s']}s")

    cvl = by(lambda s: s["id"].startswith("CVL_"))
    for s in cvl[:8]:
        for mode in ("baseline", "proposed"):
            recognize(s, "numeric", mode, "numeric:CVL genuine")
    for s in by(lambda s: s["file"].startswith("handwritten_digits/GNHK"))[:4]:
        for mode in ("baseline", "proposed"):
            recognize(s, "numeric", mode, "numeric:GNHK genuine")
    for s in by(lambda s: s["file"].startswith("numeric_amount_crops/"))[:6]:
        for mode in ("baseline", "proposed"):
            recognize(s, "numeric", mode, "numeric:synthetic")
    for s in by(lambda s: s["file"].startswith("handwritten_words/"))[:6]:
        for mode in ("baseline", "proposed"):
            recognize(s, "written", mode, "written:GNHK genuine")
    for i, s in enumerate(by(lambda s: s["file"].startswith("written_amount_crops/"))[:6]):
        recognize(s, "written", "baseline", "written:synthetic")
        if i < 2:
            recognize(s, "written", "proposed", "written:synthetic")
    for i, s in enumerate(by(lambda s: s["kind"] == "cheque")[:6]):
        expected = "match" if s["gt_value"] == s["gt_words_value"] else "mismatch"
        for mode in (("baseline", "proposed") if i < 2 else ("baseline",)):
            verify("full cheque:synthetic", mode, expected, s["id"],
                   {"numeric_roi": json.dumps(s["roi_normalised"]["numeric"]), "written_roi": json.dumps(s["roi_normalised"]["written"])},
                   {"cheque_image": DEMO / s["file"]},
                   {"expected_values": f"{s['gt_value']} | {s['gt_words_value']}", "in_our_manifests": s["in_our_manifests"]})
    for folder, rel in (("matching_pairs", "match"), ("mismatching_pairs", "mismatch")):
        for d in sorted((DEMO / folder).iterdir()):
            fig = next(s for s in m if s["file"] == f"{folder}/{d.name}/figures.png")
            wds = next(s for s in m if s["file"] == f"{folder}/{d.name}/words.png")
            if d.name.startswith("SYNPAIR") and d.name[-1] not in "01":
                continue
            verify(f"pair:{'genuine' if fig['genuine'] else 'synthetic'}", "baseline", rel, d.name, {},
                   {"numeric_image": d / "figures.png", "written_image": d / "words.png"},
                   {"expected_values": f"{fig['gt_value']} | {wds['gt_value']}", "in_our_manifests": fig["in_our_manifests"]})
    for s in by(lambda s: s["file"].startswith("difficult/")):
        recognize(s, s["kind"] if s["kind"] in ("numeric", "written") else "numeric", "baseline", "difficult")

    OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
    print("saved", OUT)


if __name__ == "__main__":
    main()
