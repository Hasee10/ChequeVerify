"""Prepare the images used by build_slides_final.cjs. No model is loaded and no inference is run.
usage: python frontend/submission/build_slide_assets.py OUT_DIR [--shots DIR]
Writes OUT_DIR/_build/slide_assets/*.png and assets.json (pixel sizes and ATHN metadata).
- Crops of evaluation images (D1, D4, D5, D6) and of the demo inputs, copied pixel for pixel and only enlarged for
  display (Lanczos); the slide shows them at their true relative size where that matters.
- ATHN before/after: the frozen preprocessing (scripts/athn.py, frozen M7 configuration), exactly as in
  build_report_figures.py. The recognition outputs shown next to them come from recorded runs, not from here.
- Panels cropped from frozen M6 figures and from screenshots of the production site recorded on 6 Dec 2026
  (frontend/.demo-data/rr/browser-prod, git-ignored; pass --shots if they live elsewhere).
- Text-height bins and per-sample heights are read from artifacts/M6/CLEAN_FAILURE_ANALYSIS.json for the charts."""
import argparse
import json
import sys
from pathlib import Path

import cv2
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import athn  # noqa: E402  (frozen; read-only)

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--shots", default=str(ROOT / "frontend/.demo-data/rr/browser-prod"))
a = ap.parse_args()
OUT = Path(a.out) / "_build" / "slide_assets"
OUT.mkdir(parents=True, exist_ok=True)
SHOTS = Path(a.shots)
PRES = ROOT / "frontend/samples/presentation"
CFG = json.loads((ROOT / "artifacts/M7/FROZEN_CONFIG.json").read_text(encoding="utf-8"))["method_config"]
meta = {}


def save(img, name, min_h=0, src=None):
    """Save a PIL image; enlarge (Lanczos) to at least min_h pixels tall for a sharp projection. Records true size."""
    w, h = img.size
    meta.setdefault(name, {})["px"] = [w, h]
    if src:
        meta[name]["source"] = str(src.relative_to(ROOT)) if str(src).startswith(str(ROOT)) else src.name
    if min_h and h < min_h:
        k = min_h / h
        img = img.resize((round(w * k), round(h * k)), Image.LANCZOS)
    img.convert("RGB").save(OUT / f"{name}.png")


def copy(src, name, min_h=0, box=None):
    im = Image.open(src).convert("RGB")
    if box:
        im = im.crop(box)
    save(im, name, min_h, src)


# synthetic specimen cheque (the demo cheque; boxes from the samples README)
copy(PRES / "06_full_cheque_review_SYN_9453.jpg", "cheque", 768)

# evaluation sets: one crop each (genuine D1, D4, D5; synthetic D6)
copy(ROOT / "data/public/gnhk/subset/GNHK_eng_EU_243_w017.png", "ds_d1", 240)
copy(ROOT / "data/benchmarks/cvl_numeric/CVL_135579_0002_10.png", "ds_d4", 240)
copy(PRES / "07_matching_pair_10_Ten/figures.png", "ds_d5_num", 240)
copy(PRES / "07_matching_pair_10_Ten/words.png", "ds_d5_words", 240)
copy(ROOT / "data/benchmarks/syn_cheques/SYN_0000_num.png", "ds_d6_num", 240)
copy(ROOT / "data/benchmarks/syn_cheques/SYN_0001_words.png", "ds_d6_words", 160)

# demo pairs (recorded live: accept / flag / review)
for folder, tag in (("07_matching_pair_10_Ten", "match"), ("08_mismatching_pair_4_two", "mismatch"),
                    ("09_review_pair_2_fus", "review")):
    for f in ("figures", "words"):
        copy(PRES / folder / f"{f}.png", f"pair_{tag}_{f}", 240)

# ATHN before/after with the frozen preprocessing
for key, f in (("9453", "04_baseline_vs_ATHN_SYN_9453.png"), ("5659", "05_baseline_vs_ATHN_SYN_5659.png"),
               ("136075", "01_numeric_success_CVL_136075.png"), ("120398", "10_wrong_reading_CVL_120398.png")):
    rgb = cv2.cvtColor(cv2.imread(str(PRES / f)), cv2.COLOR_BGR2RGB)
    out, m = athn.apply(rgb, CFG)
    save(Image.fromarray(rgb), f"athn_{key}_in", 360, PRES / f)
    save(Image.fromarray(out), f"athn_{key}_out", 360, PRES / f)
    meta[f"athn_{key}"] = {"applied": bool(m["applied"]), "estimated_text_height": round(float(m["estimated_text_height"]), 1),
                           "scale": round(float(m.get("scale") or 1.0), 2),
                           "in_px": [rgb.shape[1], rgb.shape[0]], "out_px": [out.shape[1], out.shape[0]]}

# frozen M6 figure panels (image areas only; ground truth and predictions are written on the slide from the figure)
EX = ROOT / "artifacts/M6/figures/examples_largest_paired_errors.png"
copy(EX, "m6_cvl_clean", 0, (18, 446, 706, 561))
copy(EX, "m6_cvl_contrast", 0, (724, 446, 1412, 561))
copy(EX, "m6_syn_words_clean", 0, (18, 1236, 706, 1300))

# production screenshots (recorded 6 Dec 2026)
if SHOTS.is_dir():
    for f, name, box in (("final_2_athn.png", "shot_athn", (828, 0, 1338, 905)),
                         ("final_3_match.png", "shot_match", (828, 0, 1338, 700)),
                         ("5_mismatch.png", "shot_mismatch", (828, 0, 1338, 700)),
                         ("6_review.png", "shot_review", (828, 0, 1338, 700)),
                         ("7_full_cheque_boxes.png", "shot_cheque", (0, 0, 1384, 905)),
                         ("0_dashboard.png", "shot_dashboard", (0, 0, 1384, 905))):
        copy(SHOTS / f, name, 0, box)
else:
    print("screenshots not found:", SHOTS)

# text-height relationship (clean dev, M6)
cfa = json.loads((ROOT / "artifacts/M6/CLEAN_FAILURE_ANALYSIS.json").read_text(encoding="utf-8"))
meta["height_bins"] = {k: {"n": v["n"], "cer": round(v["cer"], 3), "by_group": v["by_group"]}
                       for k, v in cfa["subgroups"]["eff_height_px"].items()}
(OUT / "assets.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
print("assets ->", OUT, len(list(OUT.glob("*.png"))), "images")
