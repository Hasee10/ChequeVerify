export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
export const ease = (n: number) => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};

// Identity is timed automatically; only the four presentation slides use scroll.
export const OPENING_SLIDES = 4;
export const IDENTITY_DURATION = 7800;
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
  const holds = [[0, 0], [1800, .025], [3700, .15], [4600, .225],
    [5600, .285], [6000, .29], [IDENTITY_DURATION, OPENING.galleryStart]];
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

export type LogoAnchor = { x: number; y: number; height: number };
export type OpeningSceneState = {
  phase: number;
  elapsed: number;
  logoOpacity: number;
  anchor: LogoAnchor;
  siteAnchor: LogoAnchor;
  reduced: boolean;
};
