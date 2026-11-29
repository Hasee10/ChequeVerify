import { ExtrudeGeometry, Shape, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import identity from "./identity.json";

// The SVG generator and animation consume the same paths. Only absolute,
// deliberately authored M/L/H/V/Q/Z commands are accepted; no raster tracing.
export function brandShapes(path: string) {
  const tokens = path.match(/[MLHVQZ]|-?\d*\.?\d+/g)!;
  const shapes: Shape[] = [];
  let shape = new Shape(), x = 0, y = 0, i = 0;
  const number = () => Number(tokens[i++]);
  const px = (value: number) => (value - 50) / 100;
  const py = (value: number) => (50 - value) / 100;
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === "M") {
      shape = new Shape(); shapes.push(shape);
      x = number(); y = number(); shape.moveTo(px(x), py(y));
    } else if (command === "L") {
      x = number(); y = number(); shape.lineTo(px(x), py(y));
    } else if (command === "H") {
      x = number(); shape.lineTo(px(x), py(y));
    } else if (command === "V") {
      y = number(); shape.lineTo(px(x), py(y));
    } else if (command === "Q") {
      const cx = number(), cy = number(); x = number(); y = number();
      shape.quadraticCurveTo(px(cx), py(cy), px(x), py(y));
    } else if (command === "Z") shape.closePath();
    else throw new Error(`Unsupported brand path command: ${command}`);
  }
  return shapes;
}

export function createBrandLayers() {
  return identity.layers.map(layer => {
    const geometry = new ExtrudeGeometry(brandShapes(layer.path), {
      depth: layer.depth, bevelEnabled: true, bevelSize: .002,
      bevelThickness: .002, bevelSegments: 2, curveSegments: 8, steps: 1,
    });
    geometry.translate(0, 0, layer.z);
    return { ...layer, color: identity.palette[layer.color as keyof typeof identity.palette], geometry };
  });
}

export function createBrandGeometry(): BufferGeometry {
  const layers = createBrandLayers();
  const merged = mergeGeometries(layers.map(layer => layer.geometry));
  layers.forEach(layer => layer.geometry.dispose());
  return merged;
}
