"""Python twin of frontend/src/lib/amountWords.ts segmentAmountText (optional, separately evaluated).
Inserts spaces only; accepts a split only when exactly one interpretation is valid under the FROZEN strict grammar
(scripts/eval_metrics.words_value, imported read-only). Never replaces, adds or removes characters."""
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import eval_metrics as em  # noqa: E402

VOCAB = list(em.UNITS) + list(em.TENS) + ["hundred"] + list(em.SCALES) + ["and", "only", "rupees", "rupee", "rs", "paisa", "paise"]
VSET, LONGEST, MAX = set(VOCAB), max(map(len, VOCAB)), 256


def _splits(token):
    s, out = token.lower(), []
    def walk(i, acc):
        if len(out) > MAX: return
        if i == len(s): out.append(list(acc)); return
        for j in range(i + 1, min(len(s), i + LONGEST) + 1):
            if s[i:j] in VSET:
                acc.append(s[i:j]); walk(j, acc); acc.pop()
    walk(0, [])
    return out


def _keep_raw_letters(raw, lowered):
    """Give a lowercase segmentation the raw text's own letters, so only spaces differ (case is never changed)."""
    letters = iter("".join(raw.split()))
    return "".join(" " if ch == " " else next(letters) for ch in lowered)


def segment(raw):
    """-> dict(status=..., normalised=..., value=..., interpretations=[...])"""
    s = (raw or "").strip()
    if not s: return {"status": "empty"}
    if em.words_value(s) is not None: return {"status": "already_valid"}
    tokens = s.split()
    if not all(re.fullmatch(r"[A-Za-z]+", t) for t in tokens): return {"status": "not_letters"}
    combos = [[]]
    for t in tokens:
        opts = _splits(t)
        if not opts: return {"status": "no_valid_interpretation"}
        if len(opts) > MAX or len(combos) * len(opts) > MAX: return {"status": "too_many"}
        combos = [c + o for c in combos for o in opts]
    valid = sorted({" ".join(c) for c in combos if em.words_value(" ".join(c)) is not None})
    if not valid: return {"status": "no_valid_interpretation"}
    if len(valid) > 1: return {"status": "ambiguous", "interpretations": [_keep_raw_letters(s, v) for v in valid]}
    return {"status": "unique", "normalised": _keep_raw_letters(s, valid[0]), "value": f"{em.words_value(valid[0]):.2f}"}


def optional_value(raw):
    """Strict value if the raw text already parses, else the unique segmented value, else None."""
    v = em.words_value(raw or "")
    if v is not None: return f"{v:.2f}", "strict"
    s = segment(raw)
    return (s["value"], "segmented") if s["status"] == "unique" else (None, s["status"])
