import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";

const SEGMENTS = 260, SECTION = 8, WINDOW = .6;
// Open, continuous path: enter from the left, make one full curl around the
// centre, and leave through the right. The second ribbon mirrors this route.
const path = new CatmullRomCurve3([
  [-18, 2.2, -2], [-10, 2.1, -1], [-4.8, 2.4, 0], [0, 2.65, -1],
  [2.9, 1.3, -.5], [2.8, -1.3, 1.6], [0, -2.55, 2.6],
  [-2.9, -1.35, .6], [-2.8, 1.15, -2], [0, 2.55, -2.8],
  [4.5, 1.9, -1.1], [10, .5, .5], [18, .3, -.5],
].map(p => new Vector3(...p)), false, "centripetal");
const length = path.getLength();
const point = new Vector3(), tangent = new Vector3(), across = new Vector3(), normal = new Vector3();

function sample(t: number) {
  const clamped = Math.max(0, Math.min(1, t));
  path.getPointAt(clamped, point);
  path.getTangentAt(clamped, tangent);
  if (t !== clamped) {
    // Off-screen tails continue in the image plane rather than drifting through
    // the camera's depth range when a tab is left open or replayed.
    tangent.z = 0; tangent.normalize();
    point.addScaledVector(tangent, (t - clamped) * length);
  }
}

export function createRibbonGeometry(offset: number, width: number, direction = 1) {
  const geometry = new BufferGeometry();
  const uv = new Float32Array((SEGMENTS + 1) * SECTION * 2), indices: number[] = [];
  const across = [.018 / width, 1 - .018 / width, 1, 1, 1 - .018 / width, .018 / width, 0, 0];
  for (let i = 0; i <= SEGMENTS; i++) for (let j = 0; j < SECTION; j++) {
    uv[(i * SECTION + j) * 2] = i / SEGMENTS;
    uv[(i * SECTION + j) * 2 + 1] = across[j];
    if (i < SEGMENTS) {
      const a = i * SECTION + j, b = i * SECTION + (j + 1) % SECTION;
      indices.push(a, b, a + SECTION, b, b + SECTION, a + SECTION);
    }
  }
  const end = SEGMENTS * SECTION;
  for (let j = 1; j < SECTION - 1; j++) indices.push(0, j + 1, j, end, end + j, end + j + 1);
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array((SEGMENTS + 1) * SECTION * 3), 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2)); geometry.setIndex(indices);
  deformRibbon(geometry, offset, width, 0, direction);
  geometry.computeBoundingSphere(); geometry.boundingSphere!.radius += 100;
  return geometry;
}

export function deformRibbon(geometry: BufferGeometry, offset: number, width: number, seconds: number, direction = 1) {
  const attribute = geometry.getAttribute("position"), positions = attribute.array;
  const half = width / 2, thickness = .027, bevel = .018;
  const section = [[-half + bevel, thickness], [half - bevel, thickness],
    [half, thickness - bevel], [half, -thickness + bevel], [half - bevel, -thickness],
    [-half + bevel, -thickness], [-half, -thickness + bevel], [-half, thickness - bevel]];
  const start = -.32 + seconds * .18;
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = start + i / SEGMENTS * WINDOW;
    sample(t);
    if (direction < 0) {
      point.set(-point.x, -point.y * .86 + .4, -point.z - .8);
      tangent.set(-tangent.x, -tangent.y * .86, -tangent.z).normalize();
    }
    across.set(-tangent.y, tangent.x, 0).normalize();
    across.applyAxisAngle(tangent, Math.sin(t * Math.PI * 2 + offset) * .45);
    normal.crossVectors(tangent, across).normalize();
    for (let j = 0; j < SECTION; j++) {
      const [side, edge] = section[j], p = (i * SECTION + j) * 3;
      positions[p] = point.x + across.x * side + normal.x * edge;
      positions[p + 1] = point.y + across.y * side + normal.y * edge;
      positions[p + 2] = point.z + across.z * side + normal.z * edge;
    }
  }
  attribute.needsUpdate = true; geometry.computeVertexNormals();
}

export function ribbonAnimationActive(phase: number, reduced: boolean, hidden: boolean) {
  return !hidden && !reduced && phase < .30;
}
