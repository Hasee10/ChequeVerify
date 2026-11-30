import { describe, expect, it } from "vitest";
import { inkMask, suggestFieldBoxes } from "../src/lib/fieldSuggest";

/** A white 512x256 "cheque" with printed rules and two blobs of handwriting-like strokes. */
function cheque() {
  const w = 512, h = 256, g = new Uint8Array(w * h).fill(235);
  const rect = (x0: number, y0: number, x1: number, y1: number, v = 30) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * w + x] = v;
  };
  rect(20, 120, 360, 121);  // printed rule under the words line
  rect(380, 90, 500, 91); rect(380, 130, 500, 131); rect(380, 90, 381, 131); rect(499, 90, 500, 131); // amount box
  for (let i = 0; i < 9; i++) rect(60 + i * 30, 98, 60 + i * 30 + 18, 116);   // words strokes
  for (let i = 0; i < 4; i++) rect(400 + i * 22, 98, 400 + i * 22 + 12, 124); // figures strokes
  return { g, w, h };
}

describe("field suggestion", () => {
  it("removes long printed rules from the ink mask", () => {
    const { g, w, h } = cheque();
    const ink = inkMask(g, w, h);
    expect(ink[120 * w + 200]).toBe(0);
    expect(ink[105 * w + 65]).toBe(1);
  });

  it("finds the figures inside the amount box and the words line beside it", () => {
    const { g, w, h } = cheque();
    const s = suggestFieldBoxes(g, w, h);
    expect(s.numeric).not.toBeNull();
    expect(s.written).not.toBeNull();
    const [nx0, ny0, nx1, ny1] = s.numeric!.map((v, i) => v * (i % 2 ? h : w));
    expect(nx0).toBeLessThanOrEqual(400); expect(nx1).toBeGreaterThanOrEqual(466);
    expect(ny0).toBeLessThanOrEqual(98); expect(ny1).toBeGreaterThanOrEqual(124);
    const [wx0, , wx1] = s.written!.map((v, i) => v * (i % 2 ? h : w));
    expect(wx0).toBeLessThanOrEqual(60); expect(wx1).toBeGreaterThanOrEqual(318); expect(wx1).toBeLessThan(380);
  });

  it("returns nothing on a blank page", () => {
    const s = suggestFieldBoxes(new Uint8Array(512 * 256).fill(240), 512, 256);
    expect(s.numeric).toBeNull();
    expect(s.written).toBeNull();
  });
});
