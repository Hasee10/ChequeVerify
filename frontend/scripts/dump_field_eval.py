"""Write grayscale pixels and known field boxes for the field-suggestion evaluation (git-ignored output).

    frontend/.venv-data/Scripts/python frontend/scripts/dump_field_eval.py

- synthetic: every cheque row of arunchincheti/cheques_data (train parquet) on one of the four templates,
  with the frozen benchmark's template boxes as the reference;
- specimens: the constructed acceptance specimens (a different layout) with the boxes they were built with.
Images are scaled to at most 1024 px wide, as the browser does before suggesting.
"""
import io
import json
from pathlib import Path

import pyarrow.parquet as pq
from PIL import Image, ImageOps

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "frontend" / ".demo-data" / "fielddet"
OUT.mkdir(parents=True, exist_ok=True)
syn = json.loads((REPO / "data/benchmarks/syn_cheques/manifest.json").read_text(encoding="utf-8"))
boxes = eval(syn["boxes"]) if isinstance(syn["boxes"], str) else syn["boxes"]  # noqa: S307 - frozen manifest literal
items = []


def save(name, im, rois, group):
    im = ImageOps.exif_transpose(im).convert("L")
    scale = min(1.0, 1024 / im.width)
    if scale < 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.BILINEAR)
    (OUT / f"{name}.gray").write_bytes(im.tobytes())
    items.append({"name": name, "w": im.width, "h": im.height, "rois": rois, "group": group})


for batch in pq.ParquetFile(REPO / "train-00000-of-00001.parquet").iter_batches(batch_size=200):
    for r in batch.to_pylist():
        if "amt_in_words" not in r["answers"]:
            continue
        try:
            fields = {k: v for d in eval(r["answers"]) for k, v in d.items()}  # noqa: S307 - dataset literal
        except Exception:
            continue
        bank = (fields.get("bank_name") or "").strip()
        im = Image.open(io.BytesIO(r["image"]["bytes"]))
        if bank not in boxes or im.size != (512, 256):
            continue
        rois = {"numeric": [c / d for c, d in zip(boxes[bank]["num"], (512, 256, 512, 256))],
                "written": [c / d for c, d in zip(boxes[bank]["words"], (512, 256, 512, 256))]}
        save(f"syn_{len(items):04d}", im, rois, f"synthetic:{bank}")

spec = REPO / "frontend/recordings/acceptance/specimens"
if (spec / "specimens.json").exists():
    for name, s in json.loads((spec / "specimens.json").read_text(encoding="utf-8")).items():
        save("spec_" + Path(name).stem, Image.open(spec / name), s["rois"], "constructed specimen")
(OUT / "index.json").write_text(json.dumps(items), encoding="utf-8")
print(len(items), "images;", sum(i["group"].startswith("synthetic") for i in items), "synthetic")
