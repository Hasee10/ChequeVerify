import { describe, expect, it } from "vitest";
import { normaliseRoi, roiField, roiToPixels, roundHalfEven } from "../src/components/results/ChequeRoiEditor";

describe("Full-cheque boxes", () => {
  it("rounds exact halves like Python's round(), which backend/app.py crop() uses", () => {
    expect([0.5, 1.5, 2.5, 832.5, 833.5].map(roundHalfEven)).toEqual([0, 2, 2, 832, 834]);
    expect(roundHalfEven(832.4999)).toBe(832);
    expect(roundHalfEven(832.5001)).toBe(833);
  });
  it("predicts the pixel boxes the live backend returned", () => {
    // Boxes drawn on sheet_accept.png (900 x 262) in the live check, with the server's reply.
    expect(roiToPixels([0.925, 0.13, 0.975, 0.27], 900, 262)).toMatchObject({ x0: 832, y0: 34, x1: 878, y1: 71 });
    // The saved accept-sheet capture: numeric_px [845, 40, 860, 66], written_px [40, 106, 271, 182].
    const n = roiToPixels([0.938889, 0.152672, 0.955556, 0.251908], 900, 262);
    const w = roiToPixels([0.044444, 0.40458, 0.301111, 0.694656], 900, 262);
    expect([n.x0, n.y0, n.x1, n.y1]).toEqual([845, 40, 860, 66]);
    expect([w.x0, w.y0, w.x1, w.y1]).toEqual([40, 106, 271, 182]);
  });
  it("sends ordered, clamped, 6-decimal JSON boxes", () => {
    const roi = normaliseRoi({ x: 0.8, y: 1.4 }, { x: -0.2, y: 0.123456789 });
    expect(roi).toEqual([0, 0.123456789, 0.8, 1]);
    expect(roiField(roi)).toBe("[0,0.123457,0.8,1]");
  });
});
