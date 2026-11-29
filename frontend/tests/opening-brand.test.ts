import { describe, expect, it } from "vitest";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createBrandGeometry, createBrandLayers } from "../src/brand/geometry";
import { createRibbonGeometry, RIBBON_THICKNESS, ribbonAnimationActive, updateRibbonGeometry } from "../src/components/visuals/ribbonGeometry";
import { IDENTITY_DURATION, identityPhase, slideProgress, nextSlideScroll,
  OPENING, nextOpeningStop, openingPose, openingProgress, RIBBON_END, RIBBON_SEGMENTS,
  RIBBON_STRIDE, ribbonSpan, sampleRibbon, shadeRibbon, specimenVisibility } from "../src/components/visuals/openingMotion";

describe("Scroll-led identity to evidence", () => {
  it("holds the assembled dots before forming a solid and docking", () => {
    const dots = openingPose(0.2);
    expect(dots.assembly).toBe(1);
    expect(dots.solid).toBe(0);
    expect(dots.dock).toBe(0);
    expect(dots.gallery).toBe(0);
    const solid = openingPose(0.29);
    expect(solid.solid).toBe(1);
    expect(solid.dock).toBe(0);
    expect(solid.ribbons).toBe(0);
    expect(openingPose(OPENING.galleryStart)).toMatchObject({ dock: 1, gallery: 1 });
  });
  it("advances exactly four presentation slides and the final handover", () => {
    let phase = 0;
    const frames: number[] = [];
    for (let i = 0; i < 12 && phase < 1; i++) {
      const next = nextOpeningStop(phase);
      expect(next).toBeGreaterThan(phase);
      phase = next;
      if (phase >= OPENING.galleryStart && phase <= OPENING.galleryEnd)
        frames.push(Math.round(openingProgress(phase, 1).plate));
    }
    expect(frames).toEqual([0, 1, 2, 3]);
    expect(phase).toBe(1);
    expect(nextOpeningStop(1)).toBe(1);
  });
  it("uses static compositions and an immediate dock for reduced motion", () => {
    expect(openingPose(.1, true)).toEqual({ assembly: 1, solid: 1, dock: 0, gallery: 0, ribbons: 1 });
    expect(openingPose(.34, true)).toEqual({ assembly: 1, solid: 1, dock: 0, gallery: 0, ribbons: 0 });
    expect(openingPose(.39, true)).toEqual({ assembly: 1, solid: 1, dock: 1, gallery: 1, ribbons: 0 });
  });
  it("keeps specimen text isolated across the entire extended timeline", () => {
    for (let step = 0; step <= 1000; step++) {
      const { phase, plate } = openingProgress(step, 1000);
      const pose = openingPose(phase);
      for (const reduced of [false, true]) {
        const painted = Array.from({ length: 4 }, (_, i) =>
          specimenVisibility(i, plate, reduced) * pose.gallery).filter(n => n > .001);
        expect(painted.length).toBeLessThanOrEqual(1);
        if (phase <= .325) expect(painted).toHaveLength(0);
      }
    }
    expect(openingProgress(-50, 100).phase).toBe(0);
    expect(openingProgress(200, 100).dissolve).toBe(1);
  });
  it("finishes the complete brand sequence without changing scroll", () => {
    expect(identityPhase(0)).toBe(0);
    expect(identityPhase(2200)).toBe(.15);
    expect(identityPhase(3800)).toBe(.285);
    expect(IDENTITY_DURATION).toBeGreaterThanOrEqual(5000);
    expect(IDENTITY_DURATION).toBeLessThanOrEqual(6000);
    expect(identityPhase(IDENTITY_DURATION)).toBe(OPENING.galleryStart);
    expect(identityPhase(0, true)).toBe(OPENING.galleryStart);
    let previous = 0;
    for (let time = 0; time <= IDENTITY_DURATION; time += 100) {
      const phase = identityPhase(time);
      expect(phase).toBeGreaterThanOrEqual(previous);
      expect(phase).toBeLessThanOrEqual(OPENING.galleryStart);
      previous = phase;
    }
    expect(slideProgress(0, 1000)).toEqual({ phase: OPENING.galleryStart, plate: 0, dissolve: 0 });
    const next = nextSlideScroll(OPENING.galleryStart, 1000);
    expect(slideProgress(next, 1000).plate).toBeCloseTo(1);
    expect(slideProgress(1000, 1000).dissolve).toBe(1);
  });
});

describe("Approved layered brand geometry", () => {
  it("preserves four rounded scanning corners and the layered centre with shallow depth", () => {
    const layers = createBrandLayers();
    expect(layers.map(layer => layer.id)).toEqual(["sage-sheet", "lavender-sheet", "evidence-panel", "verification-check", "scan-brackets"]);
    const material = new MeshBasicMaterial();
    const bracket = new Mesh(layers[4].geometry, material);
    const intersects = (x: number, y: number) => new Raycaster(
      new Vector3((x - 50) / 100, (50 - y) / 100, 3),
      new Vector3(0, 0, -1)).intersectObject(bracket).length > 0;
    for (const [x,y] of [[8,20],[92,20],[8,80],[92,80]]) expect(intersects(x,y)).toBe(true);
    expect(intersects(50,8)).toBe(false);
    expect(intersects(50,50)).toBe(false);
    const geometry = createBrandGeometry(); geometry.computeBoundingBox();
    expect(geometry.boundingBox!.max.z - geometry.boundingBox!.min.z).toBeLessThan(.12);
    layers.forEach(layer => layer.geometry.dispose()); geometry.dispose(); material.dispose();
  });
});

describe("Cinematic ribbon choreography", () => {
  const aspect = 1.6, halfWidth = 5 * aspect;
  const buffer = () => new Float32Array((RIBBON_SEGMENTS + 1) * RIBBON_STRIDE);
  const onStage = (b: Float32Array, i: number) =>
    Math.abs(b[i * RIBBON_STRIDE]) < halfWidth && Math.abs(b[i * RIBBON_STRIDE + 1]) < 5;
  const visibleLength = (b: Float32Array) => {
    let length = 0;
    for (let i = 0; i < RIBBON_SEGMENTS; i++) if (onStage(b, i) && onStage(b, i + 1))
      length += Math.hypot(b[(i + 1) * RIBBON_STRIDE] - b[i * RIBBON_STRIDE], b[(i + 1) * RIBBON_STRIDE + 1] - b[i * RIBBON_STRIDE + 1]);
    return length;
  };
  it("opens with no completed composition: tips enter from opposite sides", () => {
    const [sage, lavender] = [buffer(), buffer()];
    sampleRibbon(0, 0, aspect, sage); sampleRibbon(1, 0, aspect, lavender);
    // Only the arriving tips are on stage in the first frame.
    expect(visibleLength(sage) + visibleLength(lavender)).toBeLessThan(1);
    sampleRibbon(0, .3, aspect, sage); sampleRibbon(1, .3, aspect, lavender);
    expect(visibleLength(sage)).toBeGreaterThan(1.5);
    expect(visibleLength(lavender)).toBeGreaterThan(1);
    // Sage arrives from the left, lavender from the right.
    expect(sage[RIBBON_SEGMENTS * RIBBON_STRIDE]).toBeLessThan(0);
    expect(lavender[RIBBON_SEGMENTS * RIBBON_STRIDE]).toBeGreaterThan(0);
  });
  it("is a finite length that travels: never a full static loop, and gone by the end", () => {
    for (let t = 0; t <= RIBBON_END; t += .05) for (const r of [0, 1]) {
      const { head, tail } = ribbonSpan(r, t, aspect);
      expect(head - tail).toBeLessThan(26);
    }
    const b = buffer();
    for (const r of [0, 1]) expect(sampleRibbon(r, RIBBON_END + .05, aspect, b) && visibleLength(b) > 0).toBe(false);
  });
  it("moves on every frame of the active sequence", () => {
    const previous = buffer(), current = buffer();
    for (const r of [0, 1]) {
      sampleRibbon(r, .02, aspect, previous);
      for (let t = .02 + 1 / 60; t < 3.7; t += 1 / 60) {
        sampleRibbon(r, t, aspect, current);
        let moved = 0;
        for (let i = 0; i < current.length; i += RIBBON_STRIDE)
          moved = Math.max(moved, Math.hypot(current[i] - previous[i], current[i + 1] - previous[i + 1]));
        expect(moved).toBeGreaterThan(.005);
        previous.set(current);
      }
    }
  });
  it("keeps stable, flip-free frames and separate ribbons", () => {
    const [a, c] = [buffer(), buffer()];
    let closest = Infinity;
    for (let t = 0; t <= RIBBON_END; t += .1) {
      const both = [sampleRibbon(0, t, aspect, a), sampleRibbon(1, t, aspect, c)];
      for (const [visible, b] of [[both[0], a], [both[1], c]] as const) if (visible)
        for (let i = 0; i < RIBBON_SEGMENTS; i++) {
          const o = i * RIBBON_STRIDE, p = o + RIBBON_STRIDE;
          expect(b[o + 3] * b[p + 3] + b[o + 4] * b[p + 4] + b[o + 5] * b[p + 5]).toBeGreaterThan(.95);
        }
      if (both[0] && both[1]) for (let i = 0; i <= RIBBON_SEGMENTS; i += 2) for (let j = 0; j <= RIBBON_SEGMENTS; j += 2) {
        if (!onStage(a, i) || !onStage(c, j)) continue;
        const o = i * RIBBON_STRIDE, q = j * RIBBON_STRIDE;
        closest = Math.min(closest, Math.hypot(a[o] - c[q], a[o + 1] - c[q + 1], a[o + 2] - c[q + 2]));
      }
    }
    expect(closest).toBeGreaterThan(.6);
  });
  it("builds a finite satin band with constant thickness and consistent winding", () => {
    const geometry = createRibbonGeometry();
    for (const time of [.4, 1.5, 2.6, 3.4]) {
      expect(updateRibbonGeometry(geometry, 1, time, aspect)).toBe(true);
      const position = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
      const p = new Vector3(), q = new Vector3();
      for (let i = 0; i < position.count; i += 8) {
        p.fromBufferAttribute(position, i); q.fromBufferAttribute(position, i + 5);
        expect(p.distanceTo(q)).toBeCloseTo(2 * RIBBON_THICKNESS, 5);
        expect(new Vector3().fromBufferAttribute(normals, i).length()).toBeCloseTo(1, 4);
      }
      expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
    }
    const positions = geometry.getAttribute("position"), normals = geometry.getAttribute("normal"), index = geometry.getIndex()!;
    const a = new Vector3().fromBufferAttribute(positions, index.getX(0));
    const b = new Vector3().fromBufferAttribute(positions, index.getX(1));
    const c = new Vector3().fromBufferAttribute(positions, index.getX(2));
    const face = b.sub(a).cross(c.sub(a)).normalize();
    expect(face.dot(new Vector3().fromBufferAttribute(normals, index.getX(0)))).toBeGreaterThan(.9);
    geometry.dispose();
  });
  it("shades both renderers with one lighting function", () => {
    const out = [0, 0, 0];
    shadeRibbon([.6, .7, .6], 0, 0, 1, out);
    expect(out.every(v => v > .5 && v <= 1)).toBe(true);
    const back = [0, 0, 0]; shadeRibbon([.6, .7, .6], 0, 0, -1, back);
    expect(back).toEqual(out);
  });
  it("stops for hidden tabs, reduced motion and after the ribbon act", () => {
    expect(ribbonAnimationActive(0, false, false)).toBe(true);
    expect(ribbonAnimationActive(0, true, false)).toBe(false);
    expect(ribbonAnimationActive(0, false, true)).toBe(false);
    expect(ribbonAnimationActive(RIBBON_END, false, false)).toBe(false);
  });
});
