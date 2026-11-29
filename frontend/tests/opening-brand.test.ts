import { describe, expect, it } from "vitest";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { createBrandGeometry, createBrandLayers } from "../src/brand/geometry";
import { createRibbonGeometry, deformRibbon, ribbonAnimationActive } from "../src/components/visuals/ribbonGeometry";
import { IDENTITY_DURATION, identityPhase, slideProgress, nextSlideScroll,
  OPENING, nextOpeningStop, openingPose, openingProgress,
  specimenVisibility } from "../src/components/visuals/openingMotion";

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
    expect(identityPhase(3700)).toBe(.15);
    expect(identityPhase(5600)).toBe(.285);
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

describe("Autonomous satin ribbons", () => {
  it("keeps changing at zero scroll well beyond the old idle timeout", () => {
    const geo = createRibbonGeometry(.1, .94);
    const initial = Array.from(geo.getAttribute("position").array);
    deformRibbon(geo, .1, .94, 12);
    const later = geo.getAttribute("position").array;
    const movement = initial.reduce((sum, v, i) => sum + Math.abs(v - later[i]), 0);
    expect(movement / initial.length).toBeGreaterThan(.2);
    expect(ribbonAnimationActive(0, false, false)).toBe(true);
    expect(ribbonAnimationActive(.15, false, false)).toBe(true);
    geo.dispose();
  });
  it("retains finite normals, thickness and bounded depth over a full flow", () => {
    const geo = createRibbonGeometry(2.9, .72);
    for (const time of [0, 3, 12, 24, 60]) {
      deformRibbon(geo, 2.9, .72, time);
      const position = geo.getAttribute("position"), normals = geo.getAttribute("normal");
      const p = new Vector3(), q = new Vector3();
      for (let i = 0; i < position.count; i += 8) {
        expect(Math.abs(position.getZ(i))).toBeLessThan(4);
        p.fromBufferAttribute(position, i);
        q.fromBufferAttribute(position, i + 5);
        expect(p.distanceTo(q)).toBeCloseTo(.054, 5);
        p.fromBufferAttribute(normals, i);
        expect(p.length()).toBeCloseTo(1, 4);
      }
      expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
    }
    geo.dispose();
  });
  it("stops autonomous rendering for hidden tabs, reduced motion and the gallery", () => {
    expect(ribbonAnimationActive(0, true, false)).toBe(false);
    expect(ribbonAnimationActive(0, false, true)).toBe(false);
    expect(ribbonAnimationActive(.39, false, false)).toBe(false);
  });
  it("sends the two open ribbon tails to opposite exits", () => {
    for (const direction of [1, -1]) {
      const geo = createRibbonGeometry(.1, .82, direction);
      deformRibbon(geo, .1, .82, 8, direction);
      const positions = geo.getAttribute("position");
      expect(positions.getX(0) * direction).toBeGreaterThan(10);
      expect(positions.getX(positions.count - 1) * direction).toBeGreaterThan(20);
      geo.dispose();
    }
  });
});
