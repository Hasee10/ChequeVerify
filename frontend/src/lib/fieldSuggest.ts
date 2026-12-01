/**
 * Automatic suggestion of the two amount boxes on a cheque image (figures and words).
 *
 * This is not the recognition model and not a learned detector. It combines a layout prior (where
 * cheque layouts in the CTS-2010 style, including the four synthetic bank templates, put the amount box
 * and the amount-in-words line) with the image's own ink: printed rules are removed, the ink inside each
 * prior region is grouped into text bands, and the box is fitted tightly around the band with the most
 * ink. The user always sees the boxes, can adjust them, and must press Compare themselves.
 * Measured results: frontend/samples/field_suggestion_eval.json.
 */
import type { Roi } from "../components/results/ChequeRoiEditor";

export interface SuggestedBoxes {
  numeric: Roi | null;
  written: Roi | null;
  method: "layout prior + ink";
  /** The figures box holds one small mark only (a fragment, or a genuine single digit). Never used to reject the box. */
  numericSingleSmallMark?: boolean;
}

/** Height ratio below which a lone mark in the figures box is called small (audit §7.2: at 0.4 no usable synthetic
 * box was affected; one of six specimen single digits is still flagged, which is why this only adds a caution). */
export const SMALL_MARK_RATIO = 0.4;

/** Search regions as fractions of the (EXIF-oriented) image: union of the template boxes plus a margin. */
export const PRIORS: Record<"numeric" | "written", Roi> = {
  numeric: [0.66, 0.27, 1.0, 0.6],
  written: [0.05, 0.22, 0.74, 0.68],
};

function otsu(gray: Uint8Array) {
  const hist = new Array(256).fill(0);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; threshold = t; }
  }
  return threshold;
}

/** Ink mask: local (adaptive) threshold, so uneven phone lighting and grey paper are not read as ink,
 * with long straight printed rules (lines and box borders) removed. */
export function inkMask(gray: Uint8Array, w: number, h: number) {
  const global = Math.min(otsu(gray), 200);
  // Integral image for a local mean over a window about one text line high.
  const r = Math.max(6, Math.round(Math.min(w, h) / 18));
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      const mean = sum / ((y1 - y0) * (x1 - x0));
      const v = gray[y * w + x];
      ink[y * w + x] = v < mean - 18 && v < Math.max(global + 40, 150) ? 1 : 0;
    }
  }
  const line = new Uint8Array(w * h);
  const hRun = Math.max(12, Math.round(w * 0.06)), vRun = Math.max(12, Math.round(h * 0.14));
  for (let y = 0; y < h; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const on = x < w && ink[y * w + x];
      if (on && start < 0) start = x;
      if (!on && start >= 0) { if (x - start >= hRun) for (let k = start; k < x; k++) line[y * w + k] = 1; start = -1; }
    }
  }
  for (let x = 0; x < w; x++) {
    let start = -1;
    for (let y = 0; y <= h; y++) {
      const on = y < h && ink[y * w + x];
      if (on && start < 0) start = y;
      if (!on && start >= 0) { if (y - start >= vRun) for (let k = start; k < y; k++) line[k * w + x] = 1; start = -1; }
    }
  }
  for (let i = 0; i < ink.length; i++) if (line[i]) ink[i] = 0;
  return ink;
}

interface Comp { x0: number; y0: number; x1: number; y1: number; area: number }

function components(ink: Uint8Array, w: number, h: number, r: [number, number, number, number]): Comp[] {
  const [rx0, ry0, rx1, ry1] = r;
  const seen = new Uint8Array(w * h);
  const out: Comp[] = [];
  const stack: number[] = [];
  for (let y = ry0; y < ry1; y++) {
    for (let x = rx0; x < rx1; x++) {
      const i = y * w + x;
      if (!ink[i] || seen[i]) continue;
      const c: Comp = { x0: x, y0: y, x1: x, y1: y, area: 0 };
      seen[i] = 1; stack.push(i);
      while (stack.length) {
        const j = stack.pop()!;
        const jx = j % w, jy = (j - jx) / w;
        c.area++;
        if (jx < c.x0) c.x0 = jx; if (jx > c.x1) c.x1 = jx; if (jy < c.y0) c.y0 = jy; if (jy > c.y1) c.y1 = jy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const nx = jx + dx, ny = jy + dy;
          if (nx < rx0 || nx >= rx1 || ny < ry0 || ny >= ry1) continue;
          const k = ny * w + nx;
          if (ink[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      out.push(c);
    }
  }
  return out;
}

type Band = { box: [number, number, number, number]; mass: number; marks: number; maxH: number };

/** Text bands (components grouped by overlapping vertical extent) inside a region, largest ink first. */
function bands(ink: Uint8Array, w: number, h: number, region: Roi): Band[] {
  const r: [number, number, number, number] = [Math.floor(region[0] * w), Math.floor(region[1] * h), Math.ceil(region[2] * w), Math.ceil(region[3] * h)];
  const minArea = Math.max(4, Math.round(w * h * 0.00002));
  const comps = components(ink, w, h, r).filter((c) => c.area >= minArea && c.y1 - c.y0 >= 3);
  comps.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
  const groups: Comp[][] = [];
  for (const c of comps) {
    const g = groups.find((b) => {
      const y0 = Math.min(...b.map((v) => v.y0)), y1 = Math.max(...b.map((v) => v.y1));
      const cy = (c.y0 + c.y1) / 2;
      return cy >= y0 && cy <= y1;
    });
    if (g) g.push(c); else groups.push([c]);
  }
  return groups.map((g) => {
    const mass = g.reduce((s, c) => s + c.area, 0);
    const kept = g.filter((c) => c.area >= mass * 0.01);
    return { mass, marks: kept.length, maxH: Math.max(...kept.map((c) => c.y1 - c.y0 + 1)), box: [Math.min(...kept.map((c) => c.x0)), Math.min(...kept.map((c) => c.y0)),
                         Math.max(...kept.map((c) => c.x1)) + 1, Math.max(...kept.map((c) => c.y1)) + 1] as [number, number, number, number] };
  }).sort((a, b) => b.mass - a.mass);
}

/** Suggest both boxes from a grayscale image (row-major, 0 = black). Coordinates are fractions of w and h. */
export function suggestFieldBoxes(gray: Uint8Array, w: number, h: number): SuggestedBoxes {
  const ink = inkMask(gray, w, h);
  const pad = (b: [number, number, number, number]): Roi | null => {
    const padX = Math.max(3, (b[3] - b[1]) * 0.2), padY = Math.max(3, (b[3] - b[1]) * 0.18);
    const x0 = Math.max(0, b[0] - padX), y0 = Math.max(0, b[1] - padY), x1 = Math.min(w, b[2] + padX), y1 = Math.min(h, b[3] + padY);
    return x1 - x0 < 8 || y1 - y0 < 8 ? null : [x0 / w, y0 / h, x1 / w, y1 / h];
  };
  // Figures: the band with the most ink in the amount-box area.
  const fig = bands(ink, w, h, PRIORS.numeric)[0];
  // Words: the payee's name is handwriting too, so among substantial bands take the one closest in height
  // to the figures (the amount in words is written beside or just above the amount box), then add a
  // directly following band that continues the same amount on a second line.
  // The words line ends where the amount box starts, so the search stops at the figures' left edge.
  const wr = PRIORS.written;
  const words = bands(ink, w, h, fig ? [wr[0], wr[1], Math.max(wr[0] + 0.1, Math.min(wr[2], fig.box[0] / w)), wr[3]] : wr);
  let wordsBox: [number, number, number, number] | null = null;
  if (words.length) {
    const top = words[0].mass;
    const cyFig = fig ? (fig.box[1] + fig.box[3]) / 2 : h * 0.42;
    const candidates = words.filter((b) => b.mass >= top * 0.3);
    const dist = (b: Band) => Math.abs((b.box[1] + b.box[3]) / 2 - cyFig);
    const pick = candidates.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    wordsBox = [...pick.box];
    const lineH = pick.box[3] - pick.box[1];
    const next = candidates.find((b) => b !== pick && b.box[1] > pick.box[3] && b.box[1] - pick.box[3] < lineH * 0.9 &&
      b.box[0] < pick.box[2] && b.box[2] > pick.box[0] && (b.box[1] + b.box[3]) / 2 < cyFig + lineH * 2.5);
    if (next) wordsBox = [Math.min(wordsBox[0], next.box[0]), wordsBox[1], Math.max(wordsBox[2], next.box[2]), next.box[3]];
  }
  const wordsH = wordsBox ? wordsBox[3] - wordsBox[1] : 0;
  const numericSingleSmallMark = Boolean(fig && wordsH && fig.marks < 2 && fig.maxH < SMALL_MARK_RATIO * wordsH);
  return { numeric: fig ? pad(fig.box) : null, written: wordsBox ? pad(wordsBox) : null, method: "layout prior + ink",
           ...(numericSingleSmallMark ? { numericSingleSmallMark } : {}) };
}

/** Browser helper: draw the oriented bitmap at a working width and run the suggestion. */
export function suggestFromBitmap(bitmap: ImageBitmap, workWidth = 1024): SuggestedBoxes {
  const scale = Math.min(1, workWidth / bitmap.width);
  const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
  return suggestFromGray(gray, w, h);
}
const suggestFromGray = suggestFieldBoxes;
