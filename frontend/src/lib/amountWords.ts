/**
 * Optional, separately evaluated post-processing for WRITTEN amounts (RECOGNITION_RELIABILITY_AUDIT.md §9, fix 4).
 *
 * The frozen LoGo-HTR checkpoint is word-level and never emits a space (0 of 1,242 frozen predictions), so a correctly
 * read multi-word line arrives as e.g. "Fivethousandonly", which the strict grammar rightly rejects. This module only
 * inserts spaces into the raw text: no character is replaced, added, removed or guessed. A result is accepted only when
 * exactly ONE way of splitting the raw text into the closed amount vocabulary is valid under the strict grammar.
 *
 * `wordsValueCents` is a line-by-line port of scripts/eval_metrics.py words_value (frozen); tests compare it with
 * the Python output on a shared fixture. Nothing here changes the backend, its parsed_value or the decision.
 * Off unless the build sets VITE_AMOUNT_SEGMENTATION=on (evaluation builds only, never production).
 */

const UNITS: Record<string, number> = Object.fromEntries(
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
    .split(" ").map((w, i) => [w, i]));
const TENS: Record<string, number> = Object.fromEntries(
  "twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, 10 * (i + 2)]));
const SCALES: Record<string, [number, number, "indian" | "intl" | null]> = {
  crore: [1e7, 4, "indian"], lakh: [1e5, 3, "indian"], lac: [1e5, 3, "indian"], lakhs: [1e5, 3, "indian"],
  million: [1e6, 3, "intl"], thousand: [1e3, 2, null],
};
const has = (o: object, k: string | undefined) => k !== undefined && Object.prototype.hasOwnProperty.call(o, k);

function below100(ws: string[], i: number): [number | null, number] {
  if (i < ws.length && has(UNITS, ws[i]) && UNITS[ws[i]] >= 1) return [UNITS[ws[i]], i + 1];
  if (i < ws.length && has(TENS, ws[i])) {
    let v = TENS[ws[i]]; i += 1;
    if (i < ws.length && has(UNITS, ws[i]) && UNITS[ws[i]] >= 1 && UNITS[ws[i]] <= 9) { v += UNITS[ws[i]]; i += 1; }
    return [v, i];
  }
  return [null, i];
}

function group(ws: string[], i: number): [number | null, number, boolean] {
  if (i + 1 < ws.length && has(UNITS, ws[i]) && UNITS[ws[i]] >= 1 && UNITS[ws[i]] <= 9 && ws[i + 1] === "hundred") {
    const v = UNITS[ws[i]] * 100, j = i + 2;
    const k = j < ws.length && ws[j] === "and" ? j + 1 : j;
    const [b, k2] = below100(ws, k);
    if (b !== null) return [v + b, k2, false];
    return k === j ? [v, j, true] : [null, i, false];
  }
  const [b, j] = below100(ws, i);
  return b !== null ? [b, j, false] : [null, i, false];
}

function amount(ws: string[]): number | null {
  if (!ws.length) return null;
  let total = 0, i = 0, lastRank = 99, system: "indian" | "intl" | null = null;
  while (i < ws.length) {
    if (ws[i] === "and") {
      if (i === 0 || !has(SCALES, ws[i - 1])) return null;
      i += 1;
    }
    const [g, j] = group(ws, i);
    if (g === null) return null;
    if (j < ws.length && has(SCALES, ws[j])) {
      const [scale, rank, sys] = SCALES[ws[j]];
      if (rank >= lastRank || (sys && system && sys !== system)) return null;
      system = system || sys;
      const limit = system === "indian" ? 100 : 1000;
      if (g >= limit) return null;
      total += g * scale; i = j + 1; lastRank = rank;
    } else {
      if (j !== ws.length) return null;
      return total + g;
    }
  }
  return lastRank < 99 ? total : null;
}

/** Strict written-amount value in cents (port of eval_metrics.words_value), or null. */
export function wordsValueCents(text: string): number | null {
  const s = text.trim();
  if (!/^[A-Za-z]+(?:[ -]+[A-Za-z]+)*$/.test(s)) return null;
  let ws = s.toLowerCase().replace(/-/g, " ").split(/\s+/).filter(Boolean);
  if (ws.length && ws[ws.length - 1] === "only") ws = ws.slice(0, -1);
  const cur = ws.flatMap((w, k) => (["rupees", "rupee", "rs"].includes(w) ? [k] : []));
  if (cur.length > 1 || (cur.length && cur[0] !== 0 && cur[0] !== ws.length - 1)) return null;
  if (cur.length) ws = cur[0] === 0 ? ws.slice(1) : ws.slice(0, -1);
  if (ws.includes("only") || ws.includes("zero")) return null;
  let frac = 0;
  if (ws.length && ["paisa", "paise"].includes(ws[ws.length - 1])) {
    const k = ws.length - 1;
    let p: number | null = null, j: number | null = null, s2 = -1;
    for (let q = k - 1; q > 0; q--) {
      if (ws[q] === "and") { [p, j] = below100(ws, q + 1); s2 = q; break; }
    }
    if (p === null || j !== k) return null;
    frac = p; ws = ws.slice(0, s2);
  }
  const v = amount(ws);
  return v === null ? null : v * 100 + frac;
}

export const formatCents = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;

/** Exact integer cents from a decimal amount string such as "2500" or "2500.00" (no floating point), or null. */
export function decimalToCents(value: string | null | undefined): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec((value ?? "").trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Every word the strict grammar can use; segmentation may only produce these. */
export const AMOUNT_VOCABULARY = [...Object.keys(UNITS), ...Object.keys(TENS), "hundred", ...Object.keys(SCALES),
  "and", "only", "rupees", "rupee", "rs", "paisa", "paise"];
const VOCAB = new Set(AMOUNT_VOCABULARY);
const LONGEST = Math.max(...AMOUNT_VOCABULARY.map((w) => w.length));
const MAX_CANDIDATES = 256;

/** All ways (up to a bound) to write `token` as a concatenation of vocabulary words. */
function splits(token: string): string[][] {
  const s = token.toLowerCase(), out: string[][] = [];
  const walk = (i: number, acc: string[]) => {
    if (out.length > MAX_CANDIDATES) return;
    if (i === s.length) { out.push([...acc]); return; }
    for (let j = i + 1; j <= Math.min(s.length, i + LONGEST); j++) {
      const w = s.slice(i, j);
      if (VOCAB.has(w)) { acc.push(w); walk(j, acc); acc.pop(); }
    }
  };
  walk(0, []);
  return out;
}

export type Segmentation =
  | { status: "empty" | "already_valid" | "not_letters" | "no_valid_interpretation" | "too_many" }
  | { status: "ambiguous"; interpretations: string[] }
  | { status: "unique"; normalised: string; cents: number; value: string };

/** Give a lowercase segmentation the raw text's own letters, so only spaces differ (case is never changed). */
function keepRawLetters(raw: string, lowered: string): string {
  const letters = raw.replace(/\s+/g, "");
  let k = 0;
  return [...lowered].map((ch) => (ch === " " ? " " : letters[k++])).join("");
}

/** Insert spaces into raw recognised text when exactly one strict-grammar interpretation exists. */
export function segmentAmountText(raw: string): Segmentation {
  const s = raw.trim();
  if (!s) return { status: "empty" };
  if (wordsValueCents(s) !== null) return { status: "already_valid" };
  const tokens = s.split(/\s+/);
  if (!tokens.every((t) => /^[A-Za-z]+$/.test(t))) return { status: "not_letters" };
  let combos: string[][] = [[]];
  for (const t of tokens) {
    const opts = splits(t);
    if (!opts.length) return { status: "no_valid_interpretation" };
    if (opts.length > MAX_CANDIDATES || combos.length * opts.length > MAX_CANDIDATES) return { status: "too_many" };
    combos = combos.flatMap((c) => opts.map((o) => [...c, ...o]));
  }
  const valid = [...new Set(combos.map((c) => c.join(" ")))].filter((c) => wordsValueCents(c) !== null);
  if (!valid.length) return { status: "no_valid_interpretation" };
  if (valid.length > 1) return { status: "ambiguous", interpretations: valid.map((v) => keepRawLetters(s, v)) };
  const cents = wordsValueCents(valid[0])!;
  return { status: "unique", normalised: keepRawLetters(s, valid[0]), cents, value: formatCents(cents) };
}

/** Evaluation builds only: VITE_AMOUNT_SEGMENTATION=on. Production builds leave it unset. */
export function amountSegmentationEnabled(): boolean {
  return import.meta.env.VITE_AMOUNT_SEGMENTATION === "on";
}
