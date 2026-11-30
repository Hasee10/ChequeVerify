"""Build the local demonstration collection frontend/samples/ (committed curated subset; full datasets stay local).

Run from the repository root with the isolated data environment:
    frontend/.venv-data/Scripts/python frontend/scripts/prepare_demo_samples.py

Inputs (repository root, git-ignored): cvl-strings-eval.zip, cvl-strings-train.zip,
train-00000-of-00001.parquet, test-00000-of-00001.parquet. Frozen benchmark manifests are read only
to flag reused inputs. Original image bytes are copied unchanged; crops are lossless PNG cuts of an
original, recorded with their box and marked "derived". Nothing is resized, enhanced or corrected.
"""
from __future__ import annotations

import hashlib
import io
import json
import random
import re
import shutil
import sys
import zipfile
from pathlib import Path

import pyarrow.parquet as pq
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "frontend" / "samples"
RAW = REPO / "frontend" / ".demo-data"
sys.path.insert(0, str(REPO / "scripts"))
from eval_metrics import numeric_value, words_value  # noqa: E402  (frozen parsers, read only)

SEED = 20261130
rng = random.Random(SEED)
sha = lambda b: hashlib.sha256(b).hexdigest()  # noqa: E731
manifest: list[dict] = []
NUMBER_WORDS = {"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
                "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty",
                "fifty", "sixty", "seventy", "eighty", "ninety", "hundred", "thousand", "lakh", "million", "rupees", "only"}


def load(rel):
    return json.loads((REPO / rel).read_text(encoding="utf-8"))


def value(kind, text):
    v = numeric_value(text) if kind == "numeric" else words_value(text)
    return None if v is None else f"{v:.2f}"


def record(**kw):
    p = OUT / kw["file"]
    with Image.open(p) as im:
        kw["width"], kw["height"] = im.size
    kw["sha256"] = sha(p.read_bytes())
    manifest.append(kw)


def reset():
    if OUT.exists():
        shutil.rmtree(OUT)
    for d in ("genuine_handwriting", "handwritten_digits", "handwritten_words", "synthetic_cheques", "numeric_amount_crops",
              "written_amount_crops", "matching_pairs", "mismatching_pairs", "difficult"):
        (OUT / d).mkdir(parents=True)


def safe_extract(zip_path: Path, dest: Path) -> int:
    """Extract PNGs only, refusing absolute paths and '..' (zip slip)."""
    n = 0
    with zipfile.ZipFile(zip_path) as z:
        for info in z.infolist():
            name = info.filename
            if info.is_dir() or not name.lower().endswith(".png"):
                continue
            target = (dest / name).resolve()
            if dest.resolve() not in target.parents or Path(name).is_absolute() or ".." in Path(name).parts:
                raise ValueError(f"unsafe archive member: {name}")
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                target.write_bytes(z.read(info))
            n += 1
    return n


# ------------------------------------------------------------------ CVL digit strings
def cvl():
    bench = {s["source_entry"]: s["split"] for s in load("data/benchmarks/cvl_numeric/manifest.json")["samples"]}
    counts = {}
    for z in ("cvl-strings-eval.zip", "cvl-strings-train.zip"):
        counts[z] = safe_extract(REPO / z, RAW / "cvl" / z.removesuffix(".zip"))
    files = sorted((RAW / "cvl" / "cvl-strings-eval").rglob("*.png"))
    by_string: dict[str, list[Path]] = {}
    for f in files:
        by_string.setdefault(f.stem.split("-")[0], []).append(f)
    chosen = []
    for string in sorted(by_string):
        pool = [f for f in by_string[string] if f"{f.parent.name}/{f.name}" not in bench and f.name not in bench]
        chosen += rng.sample(pool, 2)
    for f in chosen[:20]:
        gt = f.stem.split("-")[0]
        dest = f"handwritten_digits/CVL_{f.stem}.png"
        shutil.copyfile(f, OUT / dest)
        member = f"{f.parent.name}/{f.name}"
        record(id=f"CVL_{f.stem}", file=dest, dataset="CVL Digit Strings (Zenodo 1492173, CC-BY-NC-4.0)", split="cvl-strings-eval",
               source=member, genuine=True, kind="numeric", ground_truth=gt, gt_value=value("numeric", gt),
               derived=False, in_our_manifests=bench.get(member) or bench.get(f.name) or "no",
               note="ground truth = first filename field, as in the frozen CVL benchmark manifest")
    return counts, {s: len(v) for s, v in by_string.items()}


# ------------------------------------------------------------------ GNHK test pages (parquet)
def gnhk():
    subset = load("data/public/gnhk/subset/manifest.json")
    pairs = load("data/benchmarks/gnhk_pairs/manifest.json")["samples"]
    used_pages = {s["group_id"]: s["split"] for s in subset["samples"] + pairs}
    used_boxes = {(s["group_id"], tuple(s["crop_box_xyxy"])): s["split"] for s in subset["samples"] + pairs if s.get("crop_box_xyxy")}
    rows = pq.read_table(REPO / "test-00000-of-00001.parquet").to_pylist()
    pages = []
    words, digits = [], []
    for r in rows:
        page = Path(r["filename"]).stem
        anns = json.loads(r["annotations"] or "[]")
        pages.append((page, r))
        for a in anns:
            t = a["text"]
            p = a["polygon"]
            xs, ys = [p[f"x{i}"] for i in range(4)], [p[f"y{i}"] for i in range(4)]
            box = (min(xs), min(ys), max(xs), max(ys))
            if box[3] - box[1] < 24 or box[2] - box[0] < 16 or a.get("type") != "H":
                continue
            if re.fullmatch(r"\d{2,7}", t):
                digits.append((page, t, box, r))
            elif t.lower() in NUMBER_WORDS:
                words.append((page, t, box, r))
    # Full pages: originals, unchanged bytes.
    for page, r in rng.sample(pages, 5):
        dest = f"genuine_handwriting/GNHK_{page}.jpg"
        (OUT / dest).write_bytes(r["image"]["bytes"])
        record(id=f"GNHK_{page}", file=dest, dataset="GNHK test set (parquet copy; GNHK is CC-BY-4.0)", split="test", source=r["filename"],
               genuine=True, kind="page", ground_truth=(r["text"] or "")[:200], gt_value=None, derived=False,
               in_our_manifests=f"page used ({used_pages[page]})" if page in used_pages else "no")

    def save_crop(folder, page, text, box, r, kind):
        im = Image.open(io.BytesIO(r["image"]["bytes"]))
        safe = re.sub(r"\W+", "", text)[:20]
        dest = f"{folder}/GNHK_{page}_{box[0]}_{box[1]}_{safe}.png"
        im.crop(box).save(OUT / dest)
        reuse = used_boxes.get((page, tuple(box)))
        record(id=Path(dest).stem, file=dest, dataset="GNHK test set (parquet copy; CC-BY-4.0)", split="test", source=f"{r['filename']} word box",
               genuine=True, kind=kind, ground_truth=text, gt_value=value("numeric" if kind == "numeric" else "written", text),
               derived=True, crop_box_xyxy=list(box), crop_type="annotation polygon bounding box, lossless PNG",
               in_our_manifests=f"same crop used ({reuse})" if reuse else (f"page used ({used_pages[page]})" if page in used_pages else "no"))
    for page, t, box, r in rng.sample(words, min(20, len(words))):
        save_crop("handwritten_words", page, t, box, r, "written")
    for page, t, box, r in rng.sample(digits, min(8, len(digits))):
        save_crop("handwritten_digits", page, t, box, r, "numeric")
    return len(rows), len(words), len(digits)


# ------------------------------------------------------------------ synthetic cheques (mixed train parquet)
def cheques():
    syn = load("data/benchmarks/syn_cheques/manifest.json")
    boxes = eval(syn["boxes"]) if isinstance(syn["boxes"], str) else syn["boxes"]  # noqa: S307 - frozen manifest literal
    used = {s["source_sha256"]: s["split"] for s in syn["samples"]}
    pf = pq.ParquetFile(REPO / "train-00000-of-00001.parquet")
    found, other, excluded_real = [], 0, 0
    for batch in pf.iter_batches(batch_size=200):
        for r in batch.to_pylist():
            a = r["answers"]
            if "amt_in_words" not in a:
                other += 1
                if "ifsc" in a.lower() or "payee" in a.lower():
                    excluded_real += 1          # scanned real-looking cheques with banking details: never stored
                continue
            try:
                fields = {k: v for d in eval(a) for k, v in d.items()}  # noqa: S307 - dataset literal
            except Exception:
                other += 1
                continue
            bank = (fields.get("bank_name") or "").strip()
            im = Image.open(io.BytesIO(r["image"]["bytes"]))
            if bank not in boxes or im.size != (512, 256):
                continue
            found.append((r, fields, bank))
    rng.shuffle(found)
    good = [x for x in found if (x[1].get("amt_in_figures") or "").strip() and (x[1].get("amt_in_words") or "").strip()]
    sel = good[:20]
    for i, (r, f, bank) in enumerate(sel):
        b = r["image"]["bytes"]
        cid = f"SYNCHQ_{i:02d}_{sha(b)[:8]}"
        dest = f"synthetic_cheques/{cid}.jpg"
        (OUT / dest).write_bytes(b)
        fig, wds = f["amt_in_figures"].strip(), f["amt_in_words"].strip()
        roi = {k: [round(c / d, 6) for c, d in zip(boxes[bank][k], (512, 256, 512, 256))] for k in ("num", "words")}
        record(id=cid, file=dest, dataset="mixed document-QA parquet (train split); cheque rows = font-rendered synthetic cheques",
               split="train", source=f"row with bank_name={bank}", genuine=False, kind="cheque", ground_truth=f"{fig} | {wds}",
               gt_value=value("numeric", fig), gt_words_value=value("written", wds), template=bank, derived=False,
               roi_normalised={"numeric": roi["num"], "written": roi["words"]},
               in_our_manifests=used.get(sha(b), "no"),
               note="template boxes from the frozen synthetic-cheque manifest; synthetic, not a real cheque")
        im = Image.open(io.BytesIO(b))
        for kind, key, folder in (("numeric", "num", "numeric_amount_crops"), ("written", "words", "written_amount_crops")):
            cdest = f"{folder}/{cid}_{kind}.png"
            im.crop(tuple(boxes[bank][key])).save(OUT / cdest)
            gt = fig if kind == "numeric" else wds
            record(id=f"{cid}_{kind}", file=cdest, dataset="synthetic cheque (train parquet)", split="train", source=cid,
                   genuine=False, kind=kind, ground_truth=gt, gt_value=value(kind, gt), derived=True,
                   crop_box_xyxy=boxes[bank][key], crop_type="template box, lossless PNG", in_our_manifests=used.get(sha(b), "no"))
    return len(found), len(good), other, excluded_real, sel


# ------------------------------------------------------------------ pairs
def pairs(sel):
    gp = {s["id"]: s for s in load("data/benchmarks/gnhk_pairs/manifest.json")["samples"]}
    ap = [p for p in load("data/benchmarks/amount_pairs.json")["pairs"] if p["dataset"] == "gnhk_pairs"]
    out = {"match": 0, "mismatch": 0}
    for label, folder in (("match", "matching_pairs"), ("mismatch", "mismatching_pairs")):
        cand = [p for p in ap if p["label"] == label]
        for p in rng.sample(cand, 5):
            d = OUT / folder / p["pair_id"]
            d.mkdir()
            for role, sid in (("figures", p["num_id"]), ("words", p["words_id"])):
                shutil.copyfile(REPO / gp[sid]["file"], d / f"{role}.png")
                record(id=f"{p['pair_id']}_{role}", file=f"{folder}/{p['pair_id']}/{role}.png", dataset="GNHK constructed pair (frozen benchmark)",
                       split=p["split"], source=gp[sid]["file"], genuine=True, kind="numeric" if role == "figures" else "written",
                       ground_truth=gp[sid]["ground_truth"], gt_value=p["num_value" if role == "figures" else "words_value"],
                       derived=False, pair_id=p["pair_id"], pair_relation=label,
                       in_our_manifests=f"used in our {p['split']} evaluation")
            out[label] += 1
        # Synthetic pairs from the fresh train-parquet cheques: same cheque = match, two cheques = mismatch.
        for i in range(5):
            a = sel[i]
            b = sel[(i + 7) % len(sel)] if label == "mismatch" else a
            if label == "mismatch" and value("numeric", a[1]["amt_in_figures"].strip()) == value("numeric", b[1]["amt_in_figures"].strip()):
                continue
            aid = next(m["id"] for m in manifest if m["kind"] == "cheque" and m["sha256"] == sha(a[0]["image"]["bytes"]))
            bid = next(m["id"] for m in manifest if m["kind"] == "cheque" and m["sha256"] == sha(b[0]["image"]["bytes"]))
            pid = f"SYNPAIR_{label}_{i}"
            d = OUT / folder / pid
            d.mkdir()
            shutil.copyfile(OUT / f"numeric_amount_crops/{aid}_numeric.png", d / "figures.png")
            shutil.copyfile(OUT / f"written_amount_crops/{bid}_written.png", d / "words.png")
            for role, cid in (("figures", aid), ("words", bid)):
                src = next(m for m in manifest if m["id"] == f"{cid}_{'numeric' if role == 'figures' else 'written'}")
                record(id=f"{pid}_{role}", file=f"{folder}/{pid}/{role}.png", dataset="synthetic cheque crops (train parquet)", split="train",
                       source=src["id"], genuine=False, kind=src["kind"], ground_truth=src["ground_truth"], gt_value=src["gt_value"],
                       derived=True, pair_id=pid, pair_relation=label, in_our_manifests=src["in_our_manifests"])
            out[label] += 1
    return out


def difficult():
    """Inputs expected to be hard: an unsegmented page as one field, a blank cheque region, a long synthetic words line."""
    page = next(m for m in manifest if m["kind"] == "page")
    shutil.copyfile(OUT / page["file"], OUT / "difficult/full_page_as_one_field.jpg")
    record(id="DIFF_full_page", file="difficult/full_page_as_one_field.jpg", dataset=page["dataset"], split="test", source=page["source"],
           genuine=True, kind="numeric", ground_truth="(a whole page, not an amount field)", gt_value=None, derived=False,
           in_our_manifests=page["in_our_manifests"], note="expected failure: not a single amount field")
    chq = next(m for m in manifest if m["kind"] == "cheque")
    im = Image.open(OUT / chq["file"])
    im.crop((20, 200, 220, 245)).save(OUT / "difficult/blank_cheque_region.png")
    record(id="DIFF_blank_region", file="difficult/blank_cheque_region.png", dataset=chq["dataset"], split="train", source=chq["id"],
           genuine=False, kind="numeric", ground_truth="(no amount: blank region)", gt_value=None, derived=True,
           crop_box_xyxy=[20, 200, 220, 245], in_our_manifests="no", note="expected failure: wrong region")
    wr = next(m for m in manifest if m["kind"] == "written" and not m["genuine"])
    shutil.copyfile(OUT / wr["file"], OUT / "difficult/synthetic_written_line.png")
    record(id="DIFF_synthetic_words", file="difficult/synthetic_written_line.png", dataset=wr["dataset"], split="train", source=wr["id"],
           genuine=False, kind="written", ground_truth=wr["ground_truth"], gt_value=wr["gt_value"], derived=True,
           in_our_manifests=wr["in_our_manifests"], note="known limitation: synthetic written amounts were never read correctly in evaluation")


def main():
    reset()
    cvl_counts, cvl_strings = cvl()
    gnhk_rows, n_words, n_digits = gnhk()
    n_cheques, n_good, n_other, n_real, sel = cheques()
    pair_counts = pairs(sel)
    difficult()
    summary = {
        "seed": SEED,
        "sources": {
            "cvl-strings-eval.zip / cvl-strings-train.zip": {"identity": "CVL Digit Strings (genuine handwriting)", "license": "CC-BY-NC-4.0 (Zenodo 1492173)",
                                                            "png_extracted": cvl_counts, "distinct_strings_eval": cvl_strings},
            "test-00000-of-00001.parquet": {"identity": "GNHK test set: 172 full handwritten pages (eng_AF_* ...) with word polygons",
                                            "license": "GNHK is CC-BY-4.0; this parquet copy's publisher is undocumented", "rows": gnhk_rows,
                                            "number_word_candidates": n_words, "digit_token_candidates": n_digits},
            "train-00000-of-00001.parquet": {"identity": "mixed document question-answering set (3,500 rows); contains font-rendered synthetic cheques",
                                             "license": "undocumented in the file", "synthetic_cheques_with_template_boxes": n_cheques,
                                             "with_both_amounts": n_good, "other_or_unrelated_rows": n_other,
                                             "excluded_real_looking_cheque_rows_with_banking_details": n_real},
        },
        "pairs": pair_counts,
        "counts": {d.name: sum(1 for m in manifest if m["file"].startswith(d.name + "/")) for d in sorted(OUT.iterdir()) if d.is_dir()},
        "samples": manifest,
    }
    (OUT / "manifest.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k != "samples"}, indent=1))


if __name__ == "__main__":
    main()
