"""Regenerate the M6 stress-test images for the dataset submission, outside the repository. No model is loaded.
Uses the frozen generator unchanged (scripts/stress_corrupt.py: PARAMS, seed_for, corrupt) on the same 245 parents
selected exactly as scripts/m6_prepare.py does, and checks every image's SHA-256 against the input_sha256 recorded in
artifacts/M6/STRESS_RESULTS.json (the images the frozen baseline was evaluated on).
Exits 1 if any image differs from the recorded hash: on 6 Dec 2026, 126 blur variants did (same parameters and seeds;
likely CPU-dependent floating-point results in cv2.GaussianBlur). They are marked in manifest.json, never hidden.
usage: python frontend/submission/build_stress_images.py OUT_DIR"""
import hashlib
import json
import sys
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import run_baseline as rb  # noqa: E402  (frozen; read-only)
import stress_corrupt as sc  # noqa: E402  (frozen; read-only)

out = Path(sys.argv[1])
if out.exists() and any(out.iterdir()):
    sys.exit(f"{out} is not empty; refusing to overwrite")
out.mkdir(parents=True, exist_ok=True)
recorded = {r["id"]: r for r in json.loads((ROOT / "artifacts/M6/STRESS_RESULTS.json").read_text(encoding="utf-8"))["results"]}
dev = sorted([e for e in rb.load_entries("dev") if e["ground_truth"]], key=lambda e: e["id"])   # as m6_prepare.py
rows, mismatches = [], []
for s in dev:
    src = ROOT / s["file"]
    assert hashlib.sha256(src.read_bytes()).hexdigest() == s["sha256"], s["id"]
    img = cv2.cvtColor(cv2.imread(str(src), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
    for c in sc.PARAMS:
        for lv in sc.PARAMS[c]:
            vid = f"{s['id']}__{c}_s{lv}"
            path = out / "images" / f"{vid}.png"
            path.parent.mkdir(exist_ok=True)
            assert cv2.imwrite(str(path), cv2.cvtColor(sc.corrupt(img, c, lv, sc.seed_for(s["id"], c, lv)), cv2.COLOR_RGB2BGR))
            h = hashlib.sha256(path.read_bytes()).hexdigest()
            rec = recorded.get(vid)
            if rec is None or rec["input_sha256"] != h:
                mismatches.append(vid)
            rows.append({"id": vid, "parent_id": s["id"], "dataset": s.get("dataset"), "corruption": c, "level": lv,
                         "param": sc.PARAMS[c][lv], "seed": sc.seed_for(s["id"], c, lv), "ground_truth": s["ground_truth"],
                         "gt_value": s.get("gt_value"), "file": f"images/{vid}.png", "sha256": h,
                         "matches_m6_evaluated_image": rec is not None and rec["input_sha256"] == h})
(out / "manifest.json").write_text(json.dumps({
    "description": "M6 stress-test split: paired corruptions of the 245 recognition-eligible dev entries",
    "generator": "scripts/stress_corrupt.py (frozen), base seed %d" % sc.BASE_SEED, "params": sc.PARAMS,
    "parents": len(dev), "variants": len(rows), "byte_identical_to_m6": len(rows) - len(mismatches),
    "mismatches": mismatches, "samples": rows}, indent=1), encoding="utf-8")
print(f"parents {len(dev)}, variants {len(rows)}, byte-identical to the M6 evaluated images: {len(rows) - len(mismatches)}")
sys.exit(1 if mismatches or len(rows) != 3675 else 0)
