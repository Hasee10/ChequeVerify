"""List the repository files the frozen backend opens while it loads and serves every endpoint once.

    .venv/Scripts/python -X utf8 frontend/deployment/azure/trace_runtime_files.py   (from the repository root)

It imports backend.app unchanged, records every file opened under the repository (Python audit hook), calls
/health, /api/model-info, /api/benchmark, /api/recognize (both modes) and /api/verify (two crops and a full
cheque), and writes runtime_files.json next to this script. vm_setup.sh copies only those paths to the server,
so research datasets, recordings and the frontend never reach it.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
SAMPLES = ROOT / "frontend/samples/presentation"
opened: set[str] = set()


def hook(event, args):
    if event == "open" and args and isinstance(args[0], (str, bytes, Path)):
        try:
            p = Path(args[0] if not isinstance(args[0], bytes) else args[0].decode()).resolve()
            opened.add(p.relative_to(ROOT).as_posix())
        except (ValueError, OSError):
            pass


sys.path.insert(0, str(ROOT))
sys.addaudithook(hook)
from fastapi.testclient import TestClient  # noqa: E402

import backend.app as appmod  # noqa: E402


def png(name):
    return (name, (SAMPLES / name).read_bytes(), "image/png")


with TestClient(appmod.app) as c:
    assert c.get("/health").json()["model_loaded"], "model did not load"
    assert c.get("/api/model-info").status_code == 200
    assert c.get("/api/benchmark").status_code == 200
    for mode in ("baseline", "proposed"):
        r = c.post("/api/recognize", files={"image": png("01_numeric_success_CVL_136075.png")},
                   data={"field_type": "numeric", "mode": mode})
        assert r.status_code == 200, r.text
    pair = SAMPLES / "07_matching_pair_10_Ten"
    r = c.post("/api/verify", data={"mode": "baseline"},
               files={"numeric_image": ("f.png", (pair / "figures.png").read_bytes(), "image/png"),
                      "written_image": ("w.png", (pair / "words.png").read_bytes(), "image/png")})
    assert r.status_code == 200, r.text
    r = c.post("/api/verify", data={"mode": "proposed", "numeric_roi": json.dumps([0.78125, 0.363281, 0.964844, 0.453125]),
                                    "written_roi": json.dumps([0.160156, 0.265625, 0.699219, 0.390625])},
               files={"cheque_image": ("c.jpg", (SAMPLES / "06_full_cheque_review_SYN_9453.jpg").read_bytes(), "image/jpeg")})
    assert r.status_code == 200, r.text

# Imports usually read cached bytecode, so add the source of every imported module from the repository.
for m in list(sys.modules.values()):
    f = getattr(m, "__file__", None)
    if f:
        try:
            opened.add(Path(f).resolve().relative_to(ROOT).as_posix())
        except ValueError:
            pass
keep = sorted(p for p in opened if (ROOT / p).is_file() and not p.startswith((".venv/", "frontend/")) and "__pycache__" not in p)
(HERE / "runtime_files.json").write_text(json.dumps({"generated_by": "trace_runtime_files.py", "files": keep}, indent=1) + "\n",
                                         encoding="utf-8")
print(len(keep), "files"); print("\n".join(keep))
