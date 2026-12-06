"""Build the two report/slide figures that are not already in artifacts/ (no model is loaded, no inference is run).
- fig_architecture.png: system pipeline diagram.
- fig_qualitative.png: presentation crops before/after the frozen ATHN preprocessing (scripts/athn.py with the frozen
  M7 configuration), labelled with the recognition outputs recorded in frontend/samples/presentation/README.md.
usage: python frontend/submission/build_report_figures.py OUT_DIR"""
import json
import sys
from pathlib import Path

import cv2
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import athn  # noqa: E402  (frozen; read-only)

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
CFG = json.loads((ROOT / "artifacts/M7/FROZEN_CONFIG.json").read_text(encoding="utf-8"))["method_config"]
INK, MUTED, ACCENT, OK, BAD = "#1f2933", "#52606d", "#c2410c", "#2f7d4f", "#b42318"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})


def architecture():
    widths = [("Cheque image", "or two field crops", False, 14),
              ("Field boxes", "suggested, then\nchecked by the user", False, 15),
              ("ATHN", "proposed mode only;\ntraining-free resize", True, 15),
              ("LoGo-HTR (frozen)", "DenseNet encoder +\nCoMER decoder, beam 10", False, 18),
              ("Strict grammars", "figures / words\n→ value or none", False, 16),
              ("Decision rule", "accept | flag | review", False, 18)]
    gap, x, y, h = 3.5, 1, 9, 11
    fig, ax = plt.subplots(figsize=(13, 2.9), dpi=200)
    ax.set_xlim(0, sum(w for *_, w in widths) + gap * 5 + 2)
    ax.set_ylim(1, 27)
    ax.axis("off")
    xs = []
    for t, s, hi, w in widths:
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3,rounding_size=1.2",
                                    fc="#fff4ec" if hi else "#f5f7fa", ec=ACCENT if hi else MUTED, lw=1.6 if hi else 1))
        ax.text(x + w / 2, y + h - 3, t, ha="center", va="center", fontsize=9.5, weight="bold",
                color=ACCENT if hi else INK)
        ax.text(x + w / 2, y + 3.4, s, ha="center", va="center", fontsize=7.8, color=MUTED, linespacing=1.25)
        xs.append((x, x + w))
        x += w + gap
    for (_, a), (b, _) in zip(xs, xs[1:]):
        ax.add_patch(FancyArrowPatch((a + 0.4, y + h / 2), (b - 0.4, y + h / 2), arrowstyle="-|>", mutation_scale=12,
                                     color=INK, lw=1.2))
    (_, f1), (a2, b2), (l0, _) = xs[1], xs[2], xs[3]
    ax.add_patch(FancyArrowPatch((f1 + 0.4, y + 1), (l0 - 0.4, y + 1), connectionstyle="arc3,rad=0.4",
                                 arrowstyle="-|>", mutation_scale=10, color=MUTED, lw=1, ls="--"))
    ax.text((a2 + b2) / 2, 2.6, "baseline mode: no preprocessing", ha="center", fontsize=8, color=MUTED)
    ax.text(xs[-1][0] + 9, 5.5, "accept = the two values are equal;\nnot a test of authenticity", ha="center",
            fontsize=7.8, color=MUTED)
    ax.text(x / 2, 24.5, "Each field: crop → (ATHN) → upstream transform → recognition → value.  "
            "No weights, layers or training change.", ha="center", fontsize=9, color=INK)
    fig.savefig(OUT / "fig_architecture.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)


ROWS = [  # file, ground truth, data, baseline output, ATHN output, baseline correct, ATHN correct (recorded)
    ("04_baseline_vs_ATHN_SYN_9453.png", "9453", "synthetic", "cass (no value)", "9453 → 9453.00", False, True),
    ("05_baseline_vs_ATHN_SYN_5659.png", "5659", "synthetic", "can (no value)", "5659 → 5659.00", False, True),
    ("01_numeric_success_CVL_136075.png", "136075", "genuine", "136075", "136075", True, True),
    ("10_wrong_reading_CVL_120398.png", "120398", "genuine", "100398", "20998", False, False),
]


def qualitative():
    fig, axes = plt.subplots(len(ROWS), 2, figsize=(10, 1.75 * len(ROWS)), dpi=200,
                             gridspec_kw={"width_ratios": [1, 1.25]})
    for r, (f, gt, kind, b, p, bok, pok) in enumerate(ROWS):
        rgb = cv2.cvtColor(cv2.imread(str(ROOT / "frontend/samples/presentation" / f)), cv2.COLOR_BGR2RGB)
        out, meta = athn.apply(rgb, CFG)
        est = meta["estimated_text_height"]
        for c, (img, title) in enumerate((
                (rgb, f"input {rgb.shape[1]}x{rgb.shape[0]} px  ·  GT {gt} ({kind})"),
                (out, f"model input after ATHN: {out.shape[1]}x{out.shape[0]} px  ·  text height est. "
                      f"{est:.0f} px, scale {meta['scale']:.2f}" if meta["applied"] else
                      f"ATHN: unchanged (text height est. {est:.0f} px, inside 24-72 band)"))):
            ax = axes[r, c]
            ax.imshow(img, interpolation="nearest")
            ax.set_xticks([])
            ax.set_yticks([])
            for s in ax.spines.values():
                s.set_color("#cbd2d9")
            ax.set_title(title, fontsize=8, color=INK, loc="left")
        axes[r, 0].set_xlabel(f"Baseline: {b}", fontsize=9, color=OK if bok else BAD)
        axes[r, 1].set_xlabel(f"ATHN: {p}", fontsize=9, color=OK if pok else BAD)
    fig.tight_layout(h_pad=1.2)
    fig.savefig(OUT / "fig_qualitative.png", bbox_inches="tight", facecolor="white")
    plt.close(fig)


def athn_pair():
    """The 9453 synthetic crop and the exact image ATHN gives the model (for the method slide)."""
    rgb = cv2.cvtColor(cv2.imread(str(ROOT / "frontend/samples/presentation/04_baseline_vs_ATHN_SYN_9453.png")),
                       cv2.COLOR_BGR2RGB)
    out, _ = athn.apply(rgb, CFG)
    cv2.imwrite(str(OUT / "fig_9453_input.png"), cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    cv2.imwrite(str(OUT / "fig_9453_athn.png"), cv2.cvtColor(out, cv2.COLOR_RGB2BGR))


architecture()
qualitative()
athn_pair()
print("figures ->", OUT)
