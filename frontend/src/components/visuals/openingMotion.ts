export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const ease = (n: number) => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};

// Identity is timed automatically; only the four presentation slides use scroll.
export const OPENING_SLIDES = 4;
export const IDENTITY_DURATION = 5600;
export const OPENING = {
  assemblyStart: 0.025,
  assemblyEnd: 0.15,
  solidStart: 0.225,
  solidEnd: 0.285,
  dockStart: 0.29,
  dockEnd: 0.375,
  galleryStart: 0.39,
  galleryEnd: 0.84,
  dissolveStart: 0.89,
} as const;

export function openingProgress(scroll: number, range: number) {
  const phase = clamp01(scroll / Math.max(1, range));
  return {
    phase,
    plate: clamp01((phase - OPENING.galleryStart) /
    (OPENING.galleryEnd - OPENING.galleryStart)) * (OPENING_SLIDES - 1),
    dissolve: ease((phase - OPENING.dissolveStart) / (1 - OPENING.dissolveStart)),
  };
}

export function openingPose(phase: number, reduced = false) {
  if (reduced) return {
    assembly: 1, solid: 1, dock: Number(phase >= OPENING.dockEnd),
    gallery: Number(phase >= OPENING.dockEnd), ribbons: Number(phase < 0.15),
  };
  return {
    assembly: ease((phase - OPENING.assemblyStart) /
      (OPENING.assemblyEnd - OPENING.assemblyStart)),
    solid: ease((phase - OPENING.solidStart) / (OPENING.solidEnd - OPENING.solidStart)),
    dock: ease((phase - OPENING.dockStart) / (OPENING.dockEnd - OPENING.dockStart)),
    gallery: ease((phase - 0.325) / 0.05),
    ribbons: 1 - ease((phase - 0.19) / 0.10),
  };
}

export function nextOpeningStop(phase: number) {
  const stops = [OPENING.galleryStart,
    ...Array.from({ length: OPENING_SLIDES - 1 }, (_, i) => OPENING.galleryStart +
      (i + 1) / (OPENING_SLIDES - 1) * (OPENING.galleryEnd - OPENING.galleryStart)), 1];
  return stops.find((stop) => stop > phase + 0.008) ?? 1;
}

export function identityPhase(elapsed: number, reduced = false) {
  if (reduced) return OPENING.galleryStart;
  const holds = [[0, 0], [650, .025], [2200, .15], [2800, .225],
    [3800, .285], [4200, .29], [IDENTITY_DURATION, OPENING.galleryStart]];
  const end = holds.findIndex(([time]) => time > elapsed);
  if (end < 0) return OPENING.galleryStart;
  if (end === 0) return 0;
  const [from, a] = holds[end - 1], [to, b] = holds[end];
  return a + (b - a) * ease((elapsed - from) / (to - from));
}

export function slideProgress(scroll: number, range: number) {
  return openingProgress(OPENING.galleryStart + clamp01(scroll / Math.max(1, range)) *
    (1 - OPENING.galleryStart), 1);
}

export function nextSlideScroll(phase: number, range: number) {
  return clamp01((nextOpeningStop(phase) - OPENING.galleryStart) /
    (1 - OPENING.galleryStart)) * range;
}

export function specimenVisibility(index: number, plate: number, reduced = false) {
  if (reduced) return index === Math.round(plate) ? 1 : 0;
  const delta = index - plate;
  if (delta < -1 || delta > 1) return 0;
  return delta <= 0 ? 1 - ease((-delta - 0.18) / 0.32)
    : ease((1 - delta - 0.5) / 0.32);
}

/* ------------------------------------------------------------------------
 * Ribbon choreography, shared by the Canvas-2D first paint and WebGL.
 * Pure math (no three.js), so the opening can move before WebGL exists, and
 * both renderers build the SAME geometry for the same clock time.
 * World units match the opening's orthographic camera: y spans [-5, 5],
 * x spans [-5, 5] * aspect, +z faces the viewer.
 * --------------------------------------------------------------------- */
type V3 = [number, number, number];
// Sage swoops in from the lower-left corner, wraps once around the emblem,
// then leaves tangentially along the lower right: it never crosses the centre.
const SAGE_PATH: V3[] = [
  [-14.5, -9.5, .2], [-8.8, -5.6, .5], [-4.6, -3.45, .9], [-.6, -3.05, 1.25],
  [2.6, -2.1, .95], [3.6, .3, .9], [2.3, 2.45, -.7], [-.6, 3.1, -1.45],
  [-3.2, 1.9, -1.4], [-3.7, -.45, .6], [-2.45, -2.55, 1.6], [.9, -3.65, 2.05],
  [4.3, -3.1, 1.5], [8.2, -1.6, .8], [14.5, 1.2, .3],
];
// Lavender mirrors it through the emblem (enters upper-right, leaves lower-left)
// on a tighter inner orbit, so the two loops nest instead of overlapping; only
// the arms cross, at opposite depths.
const LAVENDER_PATH: V3[] = SAGE_PATH.map(([x, y, z]) => {
  const inner = .78 + .22 * Math.min(1, Math.max(0, (Math.abs(x) - 4.5) / 4));
  return [-x * inner, -y * inner + .1, z * .85 + .2];
});

export const RIBBON_END = 4.15;          // seconds; both tails have left the stage
export const RIBBON_SEGMENTS = 168;      // samples along the visible length
// floats per sample: p(3) across(3) normal(3) half-width toward -across, toward +across
export const RIBBON_STRIDE = 11;
export const RIBBON_LOOK = [
  { color: [.635, .706, .612] as V3, width: .9, phase: .2, delay: 0 },     // #a2b49c sage
  { color: [.71, .631, .769] as V3, width: .76, phase: 2.4, delay: .09 },  // #b5a1c4 lavender
] as const;

type Table = { p: Float32Array; a: Float32Array; b: Float32Array; length: number; count: number; step: number };
// Arc-length resampled path with parallel-transport frames: the across vector
// is carried along the curve without the flips a Frenet frame would produce.
function buildTable(points: V3[], count = 900): Table {
  const ext = [points[0].map((v, i) => 2 * v - points[1][i]) as V3, ...points,
    points.at(-1)!.map((v, i) => 2 * v - points.at(-2)![i]) as V3];
  const dense: V3[] = [];
  for (let s = 1; s < ext.length - 2; s++) {
    const [p0, p1, p2, p3] = [ext[s - 1], ext[s], ext[s + 1], ext[s + 2]];
    const d = (a: V3, b: V3) => Math.max(1e-4, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3); // centripetal
    for (let k = 0; k < 48; k++) {
      const t = t1 + (t2 - t1) * k / 48;
      const lerp = (a: V3, b: V3, ta: number, tb: number) => a.map((v, i) => (tb - t) / (tb - ta) * v + (t - ta) / (tb - ta) * b[i]) as V3;
      const a1 = lerp(p0, p1, t0, t1), a2 = lerp(p1, p2, t1, t2), a3 = lerp(p2, p3, t2, t3);
      const b1 = lerp(a1, a2, t0, t2), b2 = lerp(a2, a3, t1, t3);
      dense.push(lerp(b1, b2, t1, t2));
    }
  }
  dense.push(points.at(-1)!);
  const lengths = [0];
  for (let i = 1; i < dense.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(...dense[i].map((v, k) => v - dense[i - 1][k]) as V3));
  const total = lengths.at(-1)!, step = total / (count - 1);
  const p = new Float32Array(count * 3), a = new Float32Array(count * 3), b = new Float32Array(count * 3);
  for (let i = 0, j = 0; i < count; i++) {
    const target = i * step;
    while (j < dense.length - 2 && lengths[j + 1] < target) j++;
    const f = (target - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j]);
    for (let k = 0; k < 3; k++) p[i * 3 + k] = dense[j][k] + (dense[j + 1][k] - dense[j][k]) * f;
  }
  const tangent = (i: number): V3 => {
    const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(count - 1, i + 1) * 3;
    const t: V3 = [p[i1] - p[i0], p[i1 + 1] - p[i0 + 1], p[i1 + 2] - p[i0 + 2]];
    const n = Math.hypot(...t); return [t[0] / n, t[1] / n, t[2] / n];
  };
  let t = tangent(0), across: V3 = [-t[1], t[0], 0];
  let n = Math.hypot(...across); across = [across[0] / n, across[1] / n, across[2] / n];
  for (let i = 0; i < count; i++) {
    const next = tangent(i);
    // Rotate the previous across vector by the rotation that takes t -> next.
    const axis: V3 = [t[1] * next[2] - t[2] * next[1], t[2] * next[0] - t[0] * next[2], t[0] * next[1] - t[1] * next[0]];
    const sin = Math.hypot(...axis), cos = t[0] * next[0] + t[1] * next[1] + t[2] * next[2];
    if (sin > 1e-7) {
      const k: V3 = [axis[0] / sin, axis[1] / sin, axis[2] / sin];
      const kd = k[0] * across[0] + k[1] * across[1] + k[2] * across[2];
      const kx: V3 = [k[1] * across[2] - k[2] * across[1], k[2] * across[0] - k[0] * across[2], k[0] * across[1] - k[1] * across[0]];
      across = across.map((v, m) => v * cos + kx[m] * sin + k[m] * kd * (1 - cos)) as V3;
    }
    // Re-orthogonalise against the new tangent to keep numerical drift out.
    const dot = across[0] * next[0] + across[1] * next[1] + across[2] * next[2];
    across = across.map((v, m) => v - next[m] * dot) as V3;
    n = Math.hypot(...across); across = [across[0] / n, across[1] / n, across[2] / n];
    t = next;
    a.set(across, i * 3);
    b.set([t[1] * across[2] - t[2] * across[1], t[2] * across[0] - t[0] * across[2], t[0] * across[1] - t[1] * across[0]], i * 3);
  }
  return { p, a, b, length: total, count, step };
}
const TABLES = [buildTable(SAGE_PATH), buildTable(LAVENDER_PATH)];

// Cubic Hermite through [time, value, slope] keys: continuous speed, no overshoot.
function track(keys: readonly (readonly [number, number, number])[], t: number) {
  if (t <= keys[0][0]) return keys[0][1] + keys[0][2] * (t - keys[0][0]);
  for (let i = 1; i < keys.length; i++) {
    const [t0, v0, m0] = keys[i - 1], [t1, v1, m1] = keys[i];
    if (t > t1) continue;
    const h = t1 - t0, s = (t - t0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * m1;
  }
  const last = keys.at(-1)!; return last[1] + last[2] * (t - last[0]);
}
const smooth = (a: number, b: number, x: number) => ease((x - a) / (b - a));
// Where the path first becomes visible for a given aspect, in path units.
function entryDistance(table: Table, scale: number, aspect: number) {
  const edgeX = 5 * aspect / scale + .3, edgeY = 5 / scale + .3;
  for (let i = 0; i < table.count; i++)
    if (Math.abs(table.p[i * 3]) < edgeX && Math.abs(table.p[i * 3 + 1]) < edgeY) return i * table.step;
  return 0;
}
export function ribbonScale(aspect: number) { return Math.min(1, aspect * 1.3); }

/** Head and tail positions (path units) of a ribbon at time t, plus release. */
export function ribbonSpan(index: number, t: number, aspect: number) {
  const table = TABLES[index], L = table.length, look = RIBBON_LOOK[index];
  const scale = ribbonScale(aspect), enter = entryDistance(table, scale, aspect);
  const u = t - look.delay;
  // ACT 1 arrival (fast, decelerating), ACT 2 flow around the emblem,
  // ACT 3 release: the head accelerates out and the tail unwraps after it.
  // The tips are already arriving in the very first painted frame.
  const head = track([[0, enter + .7, 15], [.8, enter + 9.6, 6.4], [2.5, enter + 20.5, 7.6], [3.55, L + .4, 24]], u);
  const tail = track([[0, 0, 0], [.9, enter - 1.6, 5], [2.5, enter + 7.6, 7], [3.25, enter + 16, 14], [4.05, L + .6, 26]], u);
  return { head: Math.min(L + 2, head), tail: Math.max(0, Math.min(head, tail)), release: smooth(2.35, 3.9, u) };
}

/**
 * Fills `out` with RIBBON_SEGMENTS + 1 samples from tail to head.
 * Returns false when no part of the ribbon is on stage.
 */
export function sampleRibbon(index: number, t: number, aspect: number, out: Float32Array) {
  const table = TABLES[index], look = RIBBON_LOOK[index], scale = ribbonScale(aspect);
  const { head, tail, release } = ribbonSpan(index, t, aspect);
  if (t < 0 || head - tail < .05 || tail >= table.length) return false;
  // Releasing loops widen as the emblem grows, so they unwrap clear of it.
  const width = look.width * scale, spread = 1 + .32 * release;
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const s = tail + (head - tail) * i / RIBBON_SEGMENTS;
    const f = Math.min(table.count - 1.001, Math.max(0, s / table.step)), j = Math.floor(f), w = f - j;
    const at = (arr: Float32Array, k: number) => arr[j * 3 + k] + (arr[j * 3 + 3 + k] - arr[j * 3 + k]) * w;
    let ax = at(table.a, 0), ay = at(table.a, 1), az = at(table.a, 2);
    let bx = at(table.b, 0), by = at(table.b, 1), bz = at(table.b, 2);
    // Interpolated frame vectors are renormalised to keep lighting normals exact.
    const al = Math.hypot(ax, ay, az); ax /= al; ay /= al; az /= al;
    const ab = ax * bx + ay * by + az * bz; bx -= ax * ab; by -= ay * ab; bz -= az * ab;
    const bl = Math.hypot(bx, by, bz); bx /= bl; by /= bl; bz /= bl;
    // Natural satin twist travelling along the cloth, never a sustained edge-on run.
    const twist = .95 * Math.sin(s * .36 - t * 2.1 + look.phase) + .3 * Math.sin(s * .15 + t * .8);
    const c = Math.cos(twist), sn = Math.sin(twist);
    [ax, ay, az, bx, by, bz] = [ax * c + bx * sn, ay * c + by * sn, az * c + bz * sn, bx * c - ax * sn, by * c - ay * sn, bz * c - az * sn];
    // A gentle swell lifts the cloth along its face normal.
    const swell = .09 * Math.sin(s * .55 - t * 2.4 + look.phase);
    const o = i * RIBBON_STRIDE;
    out[o] = (at(table.p, 0) + bx * swell) * scale * spread;
    out[o + 1] = (at(table.p, 1) + by * swell) * scale * spread;
    out[o + 2] = (at(table.p, 2) + bz * swell) * scale + release * .6;
    out[o + 3] = ax; out[o + 4] = ay; out[o + 5] = az;
    out[o + 6] = bx; out[o + 7] = by; out[o + 8] = bz;
    // Classic angled ribbon cuts: one edge runs to the tip, the other is cut
    // back across one ribbon width (mirrored at the two ends).
    const cut = look.width * 1.05;
    out[o + 9] = width / 2 * Math.min(1, (s - tail) / cut);
    out[o + 10] = width / 2 * Math.min(1, (head - s) / cut);
  }
  return true;
}

/** Shared lighting so Canvas-2D and WebGL shade the ribbons alike. */
export const RIBBON_LIGHT = { key: [-.42, .62, .66] as V3, ambient: .76, diffuse: .32, sheen: .17, sheenPower: 11, rim: .05 };
export function shadeRibbon(color: readonly number[], nx: number, ny: number, nz: number, out: number[]) {
  if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const [lx, ly, lz] = RIBBON_LIGHT.key, ll = Math.hypot(lx, ly, lz);
  const ndl = Math.max(0, (nx * lx + ny * ly + nz * lz) / ll);
  const hx = lx / ll, hy = ly / ll, hz = lz / ll + 1, hl = Math.hypot(hx, hy, hz);
  const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
  const light = RIBBON_LIGHT.ambient + .06 * ny + RIBBON_LIGHT.diffuse * ndl;
  const spec = RIBBON_LIGHT.sheen * Math.pow(ndh, RIBBON_LIGHT.sheenPower) + RIBBON_LIGHT.rim * (1 - nz);
  for (let k = 0; k < 3; k++) out[k] = Math.min(1, color[k] * light + spec);
  return out;
}

export function ribbonAnimationActive(t: number, reduced: boolean, hidden: boolean) {
  return !hidden && !reduced && t < RIBBON_END;
}

export type LogoAnchor = { x: number; y: number; height: number };
export type OpeningSceneState = {
  phase: number;
  /** performance.now() value at which the opening clock reads zero. */
  origin: number;
  elapsed: number;
  logoOpacity: number;
  anchor: LogoAnchor;
  siteAnchor: LogoAnchor;
  reduced: boolean;
};
