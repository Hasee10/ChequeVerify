"""Deterministic line and word segmentation from pixels only (no labels, no field type, no recognition).
Pre-registered thresholds (fixed before any dev recognition): with H = 80th percentile of component heights in a line,
a gap < CHAR_GAP*H is inside a word, a gap >= WORD_GAP*H separates words, and any gap in between makes the line
AMBIGUOUS, in which case the line is NOT split into words (it is recognised whole)."""
import cv2
import numpy as np
CHAR_GAP, WORD_GAP, LINE_MERGE = 0.20, 0.40, 0.15

def ink(rgb):
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    if g.std() < 2: return None
    h, w = g.shape
    # local threshold (uneven phone lighting): darker than the local mean by > 10 grey levels, and below Otsu + 40
    blk = max(15, (min(h, w) // 4) | 1)
    otsu, _ = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    loc = cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, blk, 10)
    m = cv2.bitwise_and(loc, ((g < min(255, otsu + 40)) * 255).astype(np.uint8))
    rules = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(3, w // 3), 1))) | \
        cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(3, h // 2))))
    m0 = m
    m = cv2.bitwise_and(m, cv2.bitwise_not(rules))
    # second pass: straight runs longer than 3 text heights are printed rules or underlines, not handwriting
    _, _, st0, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    hs = [s[3] for s in st0[1:] if s[3] >= 3 and s[4] >= 4]
    if hs:
        H1 = float(np.percentile(hs, 80)); L = int(3 * H1)
        # 3-row vertical dilation first, so slightly slanted ruled lines still form one long horizontal run
        m0d = cv2.dilate(m0, np.ones((3, 1), np.uint8))
        r2 = cv2.morphologyEx(m0d, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (max(3, L), 1)))
        if L < h: r2 |= cv2.morphologyEx(m0, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(3, L))))
        m = cv2.bitwise_and(m, cv2.bitwise_not(cv2.dilate(r2, np.ones((5, 1), np.uint8))))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    keep = np.zeros(n, bool); keep[1:] = st[1:, cv2.CC_STAT_AREA] >= max(4, int(1e-4 * h * w))
    return (keep[lab]).astype(np.uint8), [tuple(s[:4]) for i, s in enumerate(st) if i and keep[i]]

def comps_h(comps):
    hs = [c[3] for c in comps if c[3] >= 3]
    return float(np.percentile(hs, 80)) if hs else None

def lines(rgb):
    r = ink(rgb)
    if r is None: return [], {"reason": "uniform"}, None, None
    m, comps = r
    H = comps_h(comps)
    if H is None: return [], {"reason": "no_ink"}, None, None
    prof = m.sum(1) > 0
    runs, y = [], 0
    while y < len(prof):
        if prof[y]:
            y0 = y
            while y < len(prof) and prof[y]: y += 1
            runs.append([y0, y])
        y += 1
    merged = []
    for a in runs:   # join dots, accents and descenders that are only a few rows away
        if merged and a[0] - merged[-1][1] < LINE_MERGE * H: merged[-1][1] = a[1]
        else: merged.append(a)
    # a component that spans two runs joins them (touching lines are never split)
    for x, y0, w, h in comps:
        hit = [k for k, a in enumerate(merged) if y0 < a[1] and y0 + h > a[0]]
        if len(hit) > 1:
            merged[hit[0]] = [merged[hit[0]][0], merged[hit[-1]][1]]; del merged[hit[0] + 1:hit[-1] + 1]
    mass = [int(m[a[0]:a[1]].sum()) for a in merged]
    out = [a for a, s in zip(merged, mass) if s >= 0.1 * max(mass)]
    return out, {"H": H, "runs": len(merged)}, m, comps

def words(mask, comps_all, y0, y1):
    """Word boxes inside rows y0..y1 of the image mask, or None when the gaps are ambiguous."""
    comps = [c for c in comps_all if c[1] < y1 and c[1] + c[3] > y0 and (c[1] + c[3] / 2) >= y0 and (c[1] + c[3] / 2) < y1]
    H = comps_h(comps)
    if H is None or not comps: return None, {"reason": "no_ink"}
    spans = sorted([c[0], c[0] + c[2]] for c in comps)
    cl = [spans[0][:]]
    for a in spans[1:]:
        if a[0] <= cl[-1][1]: cl[-1][1] = max(cl[-1][1], a[1])
        else: cl.append(a[:])
    gaps = [cl[i + 1][0] - cl[i][1] for i in range(len(cl) - 1)]
    amb = [g for g in gaps if CHAR_GAP * H <= g < WORD_GAP * H]
    info = {"H": round(H, 1), "gaps": gaps, "ambiguous_gaps": amb}
    if amb: return None, info
    boxes, cur = [], cl[0][:]
    for c, g in zip(cl[1:], gaps):
        if g >= WORD_GAP * H: boxes.append(cur); cur = c[:]
        else: cur[1] = c[1]
    boxes.append(cur)
    return boxes, info

def segment(rgb, pad_frac=0.15):
    """Returns list of lines; each line {'box': (x0,y0,x1,y1), 'words': [boxes] or None (ambiguous)}."""
    h, w = rgb.shape[:2]
    ls, info, mask, comps = lines(rgb)
    out = []
    for y0, y1 in ls:
        H = info["H"]; p = int(round(pad_frac * H))
        Y0, Y1 = max(0, y0 - p), min(h, y1 + p)
        wb, winfo = words(mask, comps, y0, y1)
        line = {"box": (0, Y0, w, Y1), "words": None, "word_info": winfo}
        if wb is not None:
            line["words"] = [(max(0, a - p), Y0, min(w, b + p), Y1) for a, b in wb]
        out.append(line)
    return out, info
