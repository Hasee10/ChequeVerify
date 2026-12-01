"""Read-only experiment harness: uses the frozen backend Engine exactly as the API does (no frozen file changed)."""
import sys, time, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from backend.engine import Engine  # noqa: E402
import eval_metrics as em  # noqa: E402  (path added by backend.engine)

_eng = None
def engine():
    global _eng
    if _eng is None:
        _eng = Engine(queue_timeout=600).load()
        assert _eng.ready, _eng.load_error
    return _eng

def load_rgb(p):
    return np.array(ImageOps.exif_transpose(Image.open(p)).convert("RGB"))

def crop_frac(rgb, roi):
    h, w = rgb.shape[:2]
    x0, y0, x1, y1 = round(roi[0] * w), round(roi[1] * h), round(roi[2] * w), round(roi[3] * h)
    return rgb[y0:y1, x0:x1].copy(), [x0, y0, x1, y1]

ASPECT_REJECTS = []
def rec(rgb, field, mode):
    h, w = rgb.shape[:2]
    if w == 0 or h == 0 or not (1 / 64 <= h / w <= 17):   # upstream ScaleToLimitRange asserts this ratio range
        ASPECT_REJECTS.append([h, w]); return {"raw": "", "value": None, "score": None, "shape": None, "s": 0, "athn_scale": None, "est_h": None, "aspect_reject": True}
    r = engine().recognize(rgb, field, mode)
    return {"raw": r["raw_text"], "value": r["parsed_value"], "score": r["beam_log_probability"],
            "shape": r["model_input_shape"], "s": r["latency_seconds"]["total"],
            "athn_scale": r["preprocessing"].get("scale"), "est_h": r["preprocessing"].get("estimated_text_height")}
