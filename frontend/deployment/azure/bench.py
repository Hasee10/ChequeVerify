"""Latency benchmark with fixed inputs, run unchanged against the laptop and the Azure VM (standard library only).

    py -3.11 frontend/deployment/azure/bench.py --base http://127.0.0.1:8000 --label laptop
    py -3.11 frontend/deployment/azure/bench.py --base https://<name>.<region>.cloudapp.azure.com --label azure
    py -3.11 frontend/deployment/azure/bench.py --base ... --wait-ready     (cold start: seconds until model_loaded)

Every case runs once to warm up and then --repeat times. For each request it records the client round trip and the
server-reported latency_seconds. Results go to frontend/deployment/azure/results/bench_<label>.json.
The Origin header is the deployed site's, so the gateway's origin check treats the run like the website.
"""
import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
S = ROOT / "frontend/samples/presentation"
ORIGIN = "https://cheque-verify-beta.vercel.app"
CHEQUE_ROIS = {"numeric_roi": [0.78125, 0.363281, 0.964844, 0.453125], "written_roi": [0.160156, 0.265625, 0.699219, 0.390625]}


def request(base, path, fields=None, files=None, timeout=200):
    headers = {"Origin": ORIGIN}
    data = None
    if fields is not None or files:
        b = uuid.uuid4().hex
        parts = []
        for k, v in (fields or {}).items():
            parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
        for k, p in (files or {}).items():
            ctype = "image/png" if p.suffix == ".png" else "image/jpeg"
            parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"; filename="{p.name}"\r\n'
                         f"Content-Type: {ctype}\r\n\r\n".encode() + p.read_bytes() + b"\r\n")
        data = b"".join(parts) + f"--{b}--\r\n".encode()
        headers["Content-Type"] = f"multipart/form-data; boundary={b}"
    req = urllib.request.Request(base.rstrip("/") + path, data=data, headers=headers)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            status, body = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, body = e.code, e.read()
    ms = (time.perf_counter() - t0) * 1000
    try:
        return status, json.loads(body), ms
    except ValueError:
        return status, {"non_json": body[:200].decode("utf-8", "replace")}, ms


def server_seconds(j):
    """Sum of model latency_seconds.total in a recognize or verify response."""
    found = []

    def walk(o):
        if isinstance(o, dict):
            if isinstance(o.get("latency_seconds"), dict) and "total" in o["latency_seconds"]:
                found.append(o["latency_seconds"]["total"])
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(j)
    return round(sum(found), 3) if found else None


def texts(j):
    out = []

    def walk(o):
        if isinstance(o, dict):
            if "raw_text" in o:
                out.append(f"{o.get('mode', '')}:{o['raw_text']}->{o.get('parsed_value')}")
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(j)
    return out + ([f"decision:{j['decision']}"] if isinstance(j, dict) and "decision" in j else [])


CASES = {
    "numeric_baseline": ("/api/recognize", {"field_type": "numeric", "mode": "baseline"}, {"image": S / "01_numeric_success_CVL_136075.png"}),
    "numeric_athn": ("/api/recognize", {"field_type": "numeric", "mode": "proposed"}, {"image": S / "01_numeric_success_CVL_136075.png"}),
    "written_baseline": ("/api/recognize", {"field_type": "written", "mode": "baseline"}, {"image": S / "03_written_success_GNHK_two.png"}),
    "written_athn": ("/api/recognize", {"field_type": "written", "mode": "proposed"}, {"image": S / "03_written_success_GNHK_two.png"}),
    "syn9453_baseline": ("/api/recognize", {"field_type": "numeric", "mode": "baseline"}, {"image": S / "04_baseline_vs_ATHN_SYN_9453.png"}),
    "syn9453_athn": ("/api/recognize", {"field_type": "numeric", "mode": "proposed"}, {"image": S / "04_baseline_vs_ATHN_SYN_9453.png"}),
    "pair_verify_baseline": ("/api/verify", {"mode": "baseline"}, {"numeric_image": S / "07_matching_pair_10_Ten/figures.png",
                                                                  "written_image": S / "07_matching_pair_10_Ten/words.png"}),
    "full_cheque_verify_baseline": ("/api/verify", {"mode": "baseline", **{k: json.dumps(v) for k, v in CHEQUE_ROIS.items()}},
                                    {"cheque_image": S / "06_full_cheque_review_SYN_9453.jpg"}),
    "full_cheque_verify_athn": ("/api/verify", {"mode": "proposed", **{k: json.dumps(v) for k, v in CHEQUE_ROIS.items()}},
                                {"cheque_image": S / "06_full_cheque_review_SYN_9453.jpg"}),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--label", default="run")
    ap.add_argument("--repeat", type=int, default=3)
    ap.add_argument("--wait-ready", action="store_true")
    ap.add_argument("--pace", type=float, default=0.0, help="seconds between model calls (the gateway allows 20 per minute)")
    a = ap.parse_args()
    if a.wait_ready:
        t0 = time.perf_counter()
        while True:
            try:
                st, j, _ = request(a.base, "/health", timeout=5)
                if st == 200 and j.get("model_loaded"):
                    break
            except OSError:
                pass
            time.sleep(0.5)
        print(json.dumps({"seconds_until_model_loaded": round(time.perf_counter() - t0, 1)}))
        return
    out = {"label": a.label, "base": a.base, "run_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "repeat": a.repeat, "pace_s": a.pace}
    rtt = [request(a.base, "/health")[2] for _ in range(10)]
    out["health_round_trip_ms"] = {"median": round(statistics.median(rtt), 1), "min": round(min(rtt), 1), "max": round(max(rtt), 1)}
    out["model_info"] = {k: v for k, v in request(a.base, "/api/model-info")[1].items() if k in ("checkpoint_sha256", "upstream_commit", "device", "ready")}
    st, j, ms = request(a.base, "/api/benchmark")
    out["benchmark"] = {"status": st, "source": j.get("source"), "round_trip_ms": round(ms, 1)}
    out["cases"] = {}
    for name, (path, fields, files) in CASES.items():
        runs = []
        for i in range(a.repeat + 1):
            time.sleep(a.pace)
            st, j, ms = request(a.base, path, fields, files)
            runs.append({"status": st, "round_trip_ms": round(ms, 1), "server_model_s": server_seconds(j), "result": texts(j),
                         **({"error": j.get("error")} if st != 200 else {})})
        warm = runs[1:]
        rt = [r["round_trip_ms"] for r in warm]
        sv = [r["server_model_s"] for r in warm if r["server_model_s"] is not None]
        out["cases"][name] = {"first_ms": runs[0]["round_trip_ms"], "warm_round_trip_ms_median": round(statistics.median(rt), 1),
                              "warm_server_model_s_median": round(statistics.median(sv), 3) if sv else None,
                              "statuses": [r["status"] for r in runs], "result": warm[-1]["result"], "runs": runs}
        print(f"{name:30s} {out['cases'][name]['statuses']} rt {out['cases'][name]['warm_round_trip_ms_median']} ms "
              f"model {out['cases'][name]['warm_server_model_s_median']} s  {warm[-1]['result']}", flush=True)
    res = Path(__file__).resolve().parent / "results"
    res.mkdir(exist_ok=True)
    (res / f"bench_{a.label}.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print("health rtt", out["health_round_trip_ms"], "benchmark", out["benchmark"])


if __name__ == "__main__":
    main()
