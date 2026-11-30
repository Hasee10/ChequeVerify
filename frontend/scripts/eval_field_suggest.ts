/**
 * Measures the browser's field suggestion (src/lib/fieldSuggest.ts) on the pixels written by
 * dump_field_eval.py.  Run from frontend/:  npx vite-node scripts/eval_field_suggest.ts
 *
 * For each field: IoU with the reference box, and ink recall (share of the reference box's handwriting
 * ink, printed rules removed, that the suggestion covers). A suggestion counts as usable when it
 * covers at least 85% of that ink and has IoU of at least 0.3 (reference boxes are loose template boxes).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { inkMask, suggestFieldBoxes } from "../src/lib/fieldSuggest";

type Roi = [number, number, number, number];
const DIR = "./.demo-data/fielddet";
const index: { name: string; w: number; h: number; rois: Record<"numeric" | "written", Roi>; group: string }[] =
  JSON.parse(readFileSync(`${DIR}/index.json`, "utf8"));

const iou = (a: Roi, b: Roi) => {
  const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const inter = ix * iy, ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return ua > 0 ? inter / ua : 0;
};
const rows: Record<string, unknown>[] = [];
const t0 = performance.now();
for (const it of index) {
  const gray = new Uint8Array(readFileSync(`${DIR}/${it.name}.gray`));
  const s0 = performance.now();
  const s = suggestFieldBoxes(gray, it.w, it.h);
  const ms = performance.now() - s0;
  const ink = inkMask(gray, it.w, it.h);
  const row: Record<string, unknown> = { name: it.name, group: it.group, ms: +ms.toFixed(1) };
  for (const f of ["numeric", "written"] as const) {
    const ref = it.rois[f], got = s[f];
    let inRef = 0, covered = 0;
    for (let y = Math.floor(ref[1] * it.h); y < Math.ceil(ref[3] * it.h); y++)
      for (let x = Math.floor(ref[0] * it.w); x < Math.ceil(ref[2] * it.w); x++) {
        if (!ink[y * it.w + x]) continue;
        inRef++;
        if (got && x >= got[0] * it.w && x < got[2] * it.w && y >= got[1] * it.h && y < got[3] * it.h) covered++;
      }
    const recall = inRef ? covered / inRef : null;
    const score = got ? iou(got, ref) : 0;
    row[f] = { found: Boolean(got), iou: +score.toFixed(3), ink_recall: recall === null ? null : +recall.toFixed(3),
      usable: Boolean(got) && (recall ?? 0) >= 0.85 && score >= 0.3, box: got?.map((v) => +v.toFixed(4)) };
  }
  rows.push(row);
}
const summary: Record<string, unknown> = {};
// Synthetic cheques are split by index: even = development (used while tuning), odd = held out.
const split = (r: Record<string, unknown>) => (r.group as string).startsWith("synthetic")
  ? `synthetic-${Number((r.name as string).slice(4)) % 2 === 0 ? "dev" : "heldout"}` : "constructed specimen";
for (const group of [...new Set(rows.map(split))]) {
  const g = rows.filter((r) => split(r) === group);
  const per: Record<string, unknown> = { images: g.length };
  for (const f of ["numeric", "written"]) {
    const vals = g.map((r) => r[f] as { found: boolean; iou: number; ink_recall: number | null; usable: boolean });
    const ious = vals.map((v) => v.iou).sort((a, b) => a - b);
    per[f] = { usable: vals.filter((v) => v.usable).length, found: vals.filter((v) => v.found).length,
      median_iou: ious[Math.floor(ious.length / 2)], median_ink_recall: vals.map((v) => v.ink_recall ?? 0).sort((a, b) => a - b)[Math.floor(vals.length / 2)] };
  }
  per.both_usable = g.filter((r) => (r.numeric as { usable: boolean }).usable && (r.written as { usable: boolean }).usable).length;
  summary[group] = per;
}
const byTemplate: Record<string, unknown> = {};
for (const t of [...new Set(rows.map((r) => r.group as string))]) {
  const g = rows.filter((r) => r.group === t);
  byTemplate[t] = { images: g.length, both_usable: g.filter((r) => (r.numeric as { usable: boolean }).usable && (r.written as { usable: boolean }).usable).length };
}
const times = rows.map((r) => r.ms as number).sort((a, b) => a - b);
const out = { generated: new Date().toISOString(), method: "layout prior + ink (src/lib/fieldSuggest.ts)",
  criterion: "usable = ink recall >= 0.85 and IoU >= 0.3 against the reference box", summary, by_group: byTemplate,
  timing_ms: { median: times[Math.floor(times.length / 2)], max: times.at(-1), total_s: +((performance.now() - t0) / 1000).toFixed(1) }, rows };
writeFileSync("./samples/field_suggestion_eval.json", JSON.stringify(out, null, 1));
console.log(JSON.stringify({ summary, by_group: byTemplate, timing_ms: out.timing_ms }, null, 1));
