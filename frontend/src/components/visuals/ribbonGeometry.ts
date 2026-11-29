import { BufferGeometry, Float32BufferAttribute } from "three";
import { RIBBON_SEGMENTS, RIBBON_STRIDE, sampleRibbon } from "./openingMotion";
export { ribbonAnimationActive } from "./openingMotion";

// A thin satin band: an 8-vertex rounded cross-section swept along the
// shared ribbon samples, so WebGL draws exactly what the 2D first paint drew.
const SECTION = 8;
const profileSide = [-1,1,1,1,1,-1,-1,-1];
const profileFace = [1,1,1,-1,-1,-1,-1,1];
const sideNormal = [0,0,.70710678,.70710678,0,0,-.70710678,-.70710678];
const faceNormal = [1,1,.70710678,-.70710678,-1,-1,-.70710678,.70710678];
export const RIBBON_THICKNESS = .012;
const BEVEL = .006;

export function createRibbonGeometry() {
  const geometry = new BufferGeometry(), indices: number[] = [];
  const count = (RIBBON_SEGMENTS + 1) * SECTION;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) for (let j = 0; j < SECTION; j++) {
    uv[(i * SECTION + j) * 2] = i / RIBBON_SEGMENTS;
    uv[(i * SECTION + j) * 2 + 1] = (profileSide[j] + 1) / 2;
    if (i < RIBBON_SEGMENTS) {
      const a = i * SECTION + j, b = i * SECTION + (j + 1) % SECTION;
      indices.push(a, a + SECTION, b, b, a + SECTION, b + SECTION);
    }
  }
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.userData.samples = new Float32Array((RIBBON_SEGMENTS + 1) * RIBBON_STRIDE);
  return geometry;
}

/** Rebuilds the band for ribbon `index` at clock time `t`; false when off stage. */
export function updateRibbonGeometry(geometry: BufferGeometry, index: number, t: number, aspect: number) {
  const samples = geometry.userData.samples as Float32Array;
  if (!sampleRibbon(index, t, aspect, samples)) return false;
  const positions = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
  const pos = positions.array as Float32Array, norm = normals.array as Float32Array;
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const s = i * RIBBON_STRIDE;
    for (let j = 0; j < SECTION; j++) {
      // Each edge has its own extent, which forms the angled cut at the ends.
      const half = Math.max(BEVEL, samples[s + (profileSide[j] < 0 ? 9 : 10)]);
      const side = profileSide[j] * (j === 0 || j === 1 || j === 4 || j === 5 ? half - BEVEL : half);
      const edge = profileFace[j] * (j === 2 || j === 3 || j === 6 || j === 7 ? RIBBON_THICKNESS - BEVEL : RIBBON_THICKNESS);
      const v = (i * SECTION + j) * 3;
      for (let axis = 0; axis < 3; axis++) {
        const across = samples[s + 3 + axis], normal = samples[s + 6 + axis];
        pos[v + axis] = samples[s + axis] + across * side + normal * edge;
        norm[v + axis] = across * sideNormal[j] + normal * faceNormal[j];
      }
    }
  }
  positions.needsUpdate = normals.needsUpdate = true;
  geometry.computeBoundingSphere();
  return true;
}
