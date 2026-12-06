import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyChequeImage, cropShapeProblem, MAX_RATIO, MIN_RATIO } from "../src/lib/inputCheck";
import { decimalToCents, formatCents, segmentAmountText, wordsValueCents } from "../src/lib/amountWords";
import { diagnoseField } from "../src/lib/fieldDiagnosis";
import { suggestFieldBoxes } from "../src/lib/fieldSuggest";

describe("single-field input check", () => {
  it("flags wide or short images and keeps cheque shapes", () => {
    expect(classifyChequeImage(280, 62).kind).toBe("single_field");      // a words crop
    expect(classifyChequeImage(1600, 351).kind).toBe("single_field");    // a one-line photo
    expect(classifyChequeImage(200, 100).kind).toBe("single_field");     // short, even with a cheque aspect
    expect(classifyChequeImage(512, 256).kind).toBe("cheque");           // synthetic template size
    expect(classifyChequeImage(1024, 432).kind).toBe("cheque");          // specimen size
    expect(classifyChequeImage(3000, 4000).kind).toBe("cheque");         // portrait phone photo: not flagged
  });
  it("agrees with every measured cheque and non-cheque in the audit features", () => {
    const rows: { label: string; w: number; h: number }[] =
      JSON.parse(readFileSync("experiments/recognition_reliability/results/input_check_features.json", "utf8"));
    const flagged = (r: { w: number; h: number }) => classifyChequeImage(r.w, r.h).kind === "single_field";
    const pos = rows.filter((r) => r.label === "cheque"), neg = rows.filter((r) => r.label === "not_cheque");
    expect(pos.filter(flagged).length).toBe(0);
    expect(neg.filter(flagged).length).toBe(182);
  });
});

describe("crop shape validation (prevents the upstream ratio assertion from becoming HTTP 500)", () => {
  it("refuses boxes below 8 px or outside the model's height/width range", () => {
    expect(cropShapeProblem(7, 40, "figures box")).toMatch(/too small/);
    expect(cropShapeProblem(600, 8, "words box")).toMatch(/too thin/);    // 8/600 < 1/64
    expect(cropShapeProblem(8, 200, "figures box")).toMatch(/too narrow/); // 25 > 17
    expect(cropShapeProblem(512, 8, "words box")).toBeNull();             // exactly 1/64
    expect(cropShapeProblem(10, 170, "figures box")).toBeNull();          // exactly 17
    expect(cropShapeProblem(95, 23, "figures box")).toBeNull();
  });
  it("never rejects single-digit or two-line amount crops", () => {
    for (const [w, h] of [[24, 40], [12, 30], [9, 60], [40, 40]]) expect(cropShapeProblem(w, h, "figures box")).toBeNull();
    for (const [w, h] of [[600, 160], [900, 240], [1200, 90]]) expect(cropShapeProblem(w, h, "words box")).toBeNull();
  });
  it("matches the upstream ScaleToLimitRange bounds", () => {
    expect(MIN_RATIO).toBe(16 / 1024);
    expect(MAX_RATIO).toBe(17);
  });
});

describe("suggestion caution never removes a box", () => {
  it("keeps a single small figures mark and flags it", () => {
    const w = 512, h = 256, g = new Uint8Array(w * h).fill(235);
    const rect = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * w + x] = 30; };
    for (let i = 0; i < 8; i++) rect(60 + i * 30, 96, 60 + i * 30 + 18, 124);  // words strokes (under the rule-removal length)
    rect(420, 104, 426, 112);                                                    // one small mark in the amount area
    const s = suggestFieldBoxes(g, w, h);
    expect(s.numeric).not.toBeNull();
    expect(s.numericSingleSmallMark).toBe(true);
  });
});

describe("strict words grammar port and optional segmentation", () => {
  const fx: { rows: { text: string; words_value: string | null; segment: Record<string, unknown> }[] } =
    JSON.parse(readFileSync("tests/fixtures/amount_words_fixture.json", "utf8"));
  it(`matches the frozen Python words_value on ${fx.rows.length} strings`, () => {
    const bad = fx.rows.filter((r) => { const c = wordsValueCents(r.text); return (c === null ? null : formatCents(c)) !== r.words_value; });
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it("matches the Python segmentation status, text and value on every string", () => {
    const bad = fx.rows.filter((r) => {
      const s = segmentAmountText(r.text), e = r.segment;
      if (s.status !== e.status) return true;
      if (s.status === "unique") return s.normalised !== e.normalised || s.value !== e.value;
      if (s.status === "ambiguous") return JSON.stringify([...s.interpretations].sort()) !== JSON.stringify(e.interpretations);
      return false;
    });
    expect(bad.slice(0, 5).map((r) => [r.text, r.segment, segmentAmountText(r.text)])).toEqual([]);
  });
  it("only inserts spaces: no character is changed, added or removed", () => {
    for (const r of fx.rows) {
      const s = segmentAmountText(r.text);
      if (s.status === "unique") expect(s.normalised.replace(/ /g, "")).toBe(r.text.replace(/\s/g, "")); // same letters, same case
    }
  });
  it("splits correct unspaced readings and refuses misreadings", () => {
    expect(segmentAmountText("Fivethousandonly")).toMatchObject({ status: "unique", normalised: "Five thousand only", value: "5000.00" });
    expect(segmentAmountText("TwoThousandNineHundredandFortySeven")).toMatchObject({ status: "unique", value: "2947.00" });
    for (const t of ["Fivethousandanty", "Fiventhousand only", "oner", "Twhousandintuderand", "fourtyseven", "5000"])
      expect(segmentAmountText(t).status).not.toBe("unique");
    expect(segmentAmountText("five thousand").status).toBe("already_valid");
  });
});

describe("field diagnosis", () => {
  const f = (field_type: "numeric" | "written", raw_text: string, parse_status: "parsed" | "unparseable" = "unparseable") =>
    diagnoseField({ field_type, raw_text, parse_status });
  it("separates crop, recognition and parser failures", () => {
    expect(f("numeric", "2500", "parsed")).toBeNull();
    expect(f("numeric", "")?.category).toBe("empty_output");
    expect(f("numeric", "oner")?.category).toBe("letters_in_figures");
    expect(f("numeric", "2,50")?.category).toBe("format_rejected");
    expect(f("written", "Fivethousandonly")?.category).toBe("spaces_missing");
    expect(f("written", "Fivethousandanty")?.category).toBe("not_an_amount");
    expect(f("written", "may mamaming")?.category).toBe("not_an_amount");
  });
});

describe("optional comparison uses exact integer cents", () => {
  it("parses decimal amount strings without floating point", () => {
    // 0.29 * 100 is 28.999999999999996 in floating point; the cents parser must give 29.
    expect(Number("0.29") * 100).not.toBe(29);
    expect(decimalToCents("0.29")).toBe(29);
    expect(decimalToCents("2500")).toBe(250000);
    expect(decimalToCents("2500.5")).toBe(250050);
    expect(decimalToCents("75450.50")).toBe(7545050);
    expect(decimalToCents("1")).toBe(100);
  });
  it("refuses anything that is not a plain decimal amount", () => {
    for (const bad of [null, undefined, "", "12,500", "1.234", "-5", "1e3", "five", "2500.00 "]) {
      if (bad === "2500.00 ") expect(decimalToCents(bad)).toBe(250000);
      else expect(decimalToCents(bad as string | null | undefined)).toBeNull();
    }
  });
  it("agrees with the words grammar on the same amount", () => {
    for (const [fig, words] of [["0.29", "zero rupees and twenty nine paise"], ["5000.00", "five thousand only"]] as const) {
      const w = wordsValueCents(words);
      if (w !== null) expect(decimalToCents(fig)).toBe(w);
    }
  });
});
