import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import identity from "../src/brand/identity.json";
import { reliefPixels } from "../src/components/visuals/reliefData";

describe("Scientific image relief", () => {
  it("retains every source pixel, including faint details, without mutating the source", () => {
    const data = new Uint8ClampedArray([255,255,255,255, 254,254,254,255, 128,128,128,255, 0,0,0,255]);
    const original = data.slice();
    const pixels = reliefPixels(data, 2, 2);
    expect(data).toEqual(original);
    expect(pixels).toHaveLength(4);
    expect(pixels.map(pixel => [pixel.x,pixel.y])).toEqual([[0,0],[1,0],[0,1],[1,1]]);
    expect(pixels[1].luminance).toBeCloseTo(254/255);
    expect(pixels[2].luminance).toBeCloseTo(128/255);
    expect(pixels[3].ink).toBe(1);
    expect(pixels[2].ink).toBeGreaterThan(pixels[1].ink);
  });
  it("does not subsample a wide source image", () => {
    const data = new Uint8ClampedArray(271 * 77 * 4).fill(255);
    expect(reliefPixels(data,271,77)).toHaveLength(20867);
  });
});

describe("Shared brand masters", () => {
  it("uses identical approved paths in every SVG variant with no raster embedding", () => {
    for (const name of ["emblem", "emblem-dark", "emblem-dimensional", "favicon", "wordmark", "wordmark-dark"]) {
      const svg = readFileSync(new URL(`../public/brand/${name}.svg`,import.meta.url),"utf8");
      for (const layer of identity.layers) expect(svg).toContain(`d="${layer.path}"`);
      expect(svg).not.toContain("<image");
      expect(svg).not.toContain("<text"); // Outlined wordmark has no font dependency.
    }
  });
});
