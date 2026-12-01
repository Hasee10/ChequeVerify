"""Build development sets from data the frozen research never used (written to frontend/.demo-data/rr, git-ignored).
SYN: train-parquet synthetic template cheques (research used the HF *test* split); excluded if their bytes match any
frozen-manifest source. GNHK: lines from the 45 GNHK test pages that are in no research manifest.
Fixed seed; split A (design) / B (confirmation) decided here, before any recognition."""
import io, json, random, hashlib, re
from pathlib import Path
import pyarrow.parquet as pq
from PIL import Image, ImageOps
REPO = Path(__file__).resolve().parents[3]; OUT = REPO / "frontend/.demo-data/rr"; OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(20261201)
syn = json.loads((REPO / "data/benchmarks/syn_cheques/manifest.json").read_text(encoding="utf-8"))
boxes = syn["boxes"]; used_src = {s["source_sha256"] for s in syn["samples"]}
rows = []
for b in pq.ParquetFile(REPO / "train-00000-of-00001.parquet").iter_batches(batch_size=200):
    for r in b.to_pylist():
        if "amt_in_words" not in r["answers"]: continue
        try: f = {k: v for d in eval(r["answers"]) for k, v in d.items()}  # noqa: S307 dataset literal
        except Exception: continue
        bank = (f.get("bank_name") or "").strip()
        if bank not in boxes: continue
        data = r["image"]["bytes"]; sha = hashlib.sha256(data).hexdigest()
        if sha in used_src: continue
        rows.append((bank, sha, data, f.get("amt_in_words", "").strip(), f.get("amt_in_figures", "").strip()))
print("fresh synthetic cheques", len(rows), "excluded as used:", "n/a")
by = {}
for x in rows: by.setdefault(x[0], []).append(x)
syn_items = []
for bank, xs in sorted(by.items()):
    rng.shuffle(xs)
    for k, (bank, sha, data, words, fig) in enumerate(xs[:30]):
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
        cid = f"T{bank.split()[0][:4].upper()}_{sha[:10]}"
        im.save(OUT / f"{cid}_cheque.png")
        wb = boxes[bank]["words"]; nb = boxes[bank]["num"]
        im.crop(tuple(wb)).save(OUT / f"{cid}_words.png"); im.crop(tuple(nb)).save(OUT / f"{cid}_num.png")
        syn_items.append({"id": cid, "bank": bank, "size": im.size, "split": "A" if k < 10 else ("B" if k < 20 else "C_suggest_only"),
                          "words_gt": words, "fig_gt": fig, "source_sha256": sha})
# GNHK lines from unused pages
s = json.loads((REPO / "data/public/gnhk/subset/manifest.json").read_text(encoding="utf-8"))["samples"]
p = json.loads((REPO / "data/benchmarks/gnhk_pairs/manifest.json").read_text(encoding="utf-8"))["samples"]
used_pages = {x["group_id"] for x in s + p}
lines = []
for r in pq.read_table(REPO / "test-00000-of-00001.parquet").to_pylist():
    page = r["filename"].rsplit(".", 1)[0]
    if page in used_pages: continue
    ann = json.loads(r["annotations"]); groups = {}
    for a in ann: groups.setdefault(a["line_idx"], []).append(a)
    for li, ws in groups.items():
        ws = [w for w in ws if w.get("type") == "H"]
        if len(ws) < 2 or len(ws) > 6 or not all(re.fullmatch(r"[A-Za-z]+", w["text"]) for w in ws): continue
        ws.sort(key=lambda w: min(w["polygon"][f"x{i}"] for i in range(4)))
        lines.append((page, li, ws, r["image"]["bytes"]))
rng.shuffle(lines)
gn_items = []
for k, (page, li, ws, data) in enumerate(lines[:60]):
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    xs = [w["polygon"][f"x{i}"] for w in ws for i in range(4)]; ys = [w["polygon"][f"y{i}"] for w in ws for i in range(4)]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys); m = int(0.08 * (y1 - y0))
    box = (max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m))
    gid = f"GL_{page}_{li}"; im.crop(box).save(OUT / f"{gid}.png")
    gn_items.append({"id": gid, "page": page, "split": "A" if k < 30 else "B", "gt": " ".join(w["text"] for w in ws),
                     "n_words": len(ws), "box": box})
json.dump({"seed": 20261201, "syn": syn_items, "gnhk_lines": gn_items, "unused_gnhk_pages": 172 - len(used_pages)},
          open(OUT / "dev_index.json", "w"), indent=1)
print(len(syn_items), "syn,", len(gn_items), "gnhk lines from", 172 - len(used_pages), "unused pages; candidate lines", len(lines))
