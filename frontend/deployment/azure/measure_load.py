"""Time the frozen engine's import and checkpoint load in a fresh process (no server, backend unchanged).

    <venv python> -X utf8 frontend/deployment/azure/measure_load.py      (from the repository or runtime root)
"""
import json
import sys
import time
from pathlib import Path

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT))
t0 = time.perf_counter()
from backend.engine import Engine  # noqa: E402

t1 = time.perf_counter()
eng = Engine().load()
t2 = time.perf_counter()
out = {"import_s": round(t1 - t0, 2), "engine_load_s": round(t2 - t1, 2), "model_load_s_reported": eng.report.get("load_seconds"),
       "ready": eng.ready, "load_error": eng.load_error}
try:
    import resource  # Linux only: peak resident set size of this process
    out["peak_rss_mb"] = round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)
except ImportError:
    pass
print(json.dumps(out))
