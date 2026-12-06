/* Build ChequeVerify_Presentation.pptx (16:9) from the frozen figures and the checked numbers in SLIDES_CONTENT.md.
   usage: NODE_PATH=<dir with pptxgenjs> node frontend/submission/build_slides.cjs OUT_DIR [--authors "..."] [--theme-script PATH]
   Needs OUT_DIR/_build/figures from build_report_figures.py. No model, no network. */
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = args[0];
const AUTHORS = opt("--authors", "[Team member names and roll numbers]");
const THEME_SCRIPT = opt("--theme-script", null);
const ROOT = path.resolve(__dirname, "../..");
const FIG = (p) => path.join(OUT, "_build", "figures", p);
const ART = (p) => path.join(ROOT, p);

const THEME = {
  name: "ChequeVerify Ink",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1F2933", lt1: "FFFFFF", dk2: "0F3D3E", lt2: "EEF3F2",
    accent1: "C2410C", accent2: "0F766E", accent3: "2F7D4F", accent4: "B42318", accent5: "7B8794", accent6: "1D4ED8",
    hlink: "1D4ED8", folHlink: "6D28D9",
  },
};
const HEX = THEME.colors;
const MUTED = "52606D";

function pngSize(p) {
  const b = fs.readFileSync(p);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  let i = 2; // JPEG: scan for SOF0/SOF2
  while (i < b.length) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error("size? " + p);
}

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "ChequeVerify — final presentation";
pres.author = AUTHORS;
const C = pres.SchemeColor;

pres.defineSlideMaster({
  title: "DARK",
  background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.0, w: 11.7, h: 1.6, fontSize: 44, bold: true,
      color: C.background1, valign: "bottom", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: HEX.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 32, bold: true,
      color: C.text2, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "ChequeVerify · training-free cheque amount verification", options: { x: 0.6, y: 7.02, w: 7, h: 0.3,
      fontSize: 10, color: C.accent5, margin: 0, isTextBox: true } } },
  ],
  slideNumber: { x: 12.15, y: 7.02, w: 0.55, h: 0.3, fontSize: 10, color: HEX.accent5, align: "right" },
});

// ---------- helpers ----------
let N = 0;
const id = (s) => `${s}_${++N}`;
function text(slide, t, o) {
  slide.addText(t, { isTextBox: true, margin: 0, fontSize: 16, color: C.text1, valign: "top", objectName: id("text"), ...o });
}
function bullets(slide, items, o) {
  const runs = items.map((it, i) => {
    const parts = Array.isArray(it) ? it : [{ text: it }];
    return parts.map((p, j) => ({ text: p.text, options: { ...(p.options || {}), ...(j === 0 ? { bullet: { indent: 18 } } : {}),
      ...(j === parts.length - 1 && i < items.length - 1 ? { breakLine: true } : {}), paraSpaceAfter: 8 } }));
  }).flat();
  text(slide, runs, { fontSize: 16, ...o });
}
function card(slide, x, y, w, h, fill = HEX.lt2) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 },
    rectRadius: 0.08, objectName: id("card") });
}
function stat(slide, x, y, w, big, label, color = C.text2, bigSize = 34) {
  card(slide, x, y, w, 1.55);
  text(slide, big, { x: x + 0.25, y: y + 0.18, w: w - 0.5, h: 0.7, fontSize: bigSize, bold: true, color, fontFace: "Cambria",
    valign: "middle" });
  text(slide, label, { x: x + 0.25, y: y + 0.92, w: w - 0.5, h: 0.55, fontSize: 13, color: MUTED });
}
function pill(slide, x, y, w, t, fill, fg = HEX.lt1) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.42, fill: { color: fill }, line: { color: fill, width: 0 },
    rectRadius: 0.21, objectName: id("pill") });
  text(slide, t, { x, y, w, h: 0.42, fontSize: 13, bold: true, color: fg, align: "center", valign: "middle" });
}
function image(slide, p, x, y, { w, h } = {}) {
  const [pw, ph] = pngSize(p);
  if (w && !h) h = (w * ph) / pw;
  if (h && !w) w = (h * pw) / ph;
  slide.addImage({ path: p, x, y, w, h, objectName: id("img") });
  return { w, h };
}
function box(slide, x, y, w, h, title, sub, hi = false) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: hi ? "FFF4EC" : HEX.lt2 },
    line: { color: hi ? HEX.accent1 : "9AA5B1", width: hi ? 2 : 1 }, objectName: id("box") });
  text(slide, title, { x: x + 0.1, y: y + 0.12, w: w - 0.2, h: 0.42, fontSize: 15, bold: true, align: "center",
    color: hi ? C.accent1 : C.text2 });
  if (sub) text(slide, sub, { x: x + 0.1, y: y + 0.55, w: w - 0.2, h: h - 0.65, fontSize: 12, align: "center", color: MUTED });
}
function arrow(slide, x, y, w) {
  slide.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color: HEX.dk1, width: 1.5, endArrowType: "triangle" },
    objectName: id("arrow") });
}
function caption(slide, t, x, y, w) {
  text(slide, t, { x, y, w, h: 0.32, fontSize: 11, color: MUTED, italic: true });
}
function content(title, section, notes) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
}

// ---------- 1. Title ----------
pres.addSection({ title: "Introduction" });
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "Introduction" });
  s.addText("ChequeVerify", { placeholder: "title" });
  text(s, "Training-free amount verification for handwritten cheques with a frozen self-supervised HTR model",
    { x: 0.8, y: 3.75, w: 10.5, h: 0.9, fontSize: 22, color: "CFE3E0" });
  text(s, [{ text: "Do the handwritten figures and words on a cheque agree?", options: { italic: true } }],
    { x: 0.8, y: 4.85, w: 10, h: 0.5, fontSize: 18, color: "F6B38E" });
  text(s, `${AUTHORS}\nComputer Vision, Fall 2026 · FAST-NUCES · 6 December 2026`,
    { x: 0.8, y: 5.9, w: 11, h: 0.8, fontSize: 14, color: "CFE3E0" });
  s.addNotes("(20 s) One sentence: the system reads both amounts on a cheque and says whether they agree. "
    + "Say up front what it is not: no signature checking, no fraud detection, only amount consistency.");
}

// ---------- 2. Problem ----------
{
  const s = content("The problem: two amounts that must agree", "Introduction",
    "(35 s) Every cheque states the amount twice. If they disagree or cannot be read, a person checks it. "
    + "accept means only that the two recognised values are equal; two equal misreadings would also be accepted, "
    + "which is why the grammars are strict. The cheque shown is synthetic (dataset D6), not a real cheque.");
  bullets(s, [
    "Each cheque states the amount twice: in figures and in words",
    "Disagreement or an unreadable field → manual review",
    "Goal: read both, convert each to a value, then decide",
    [{ text: "Out of scope: ", options: { bold: true } }, { text: "authenticity, signatures, fraud" }],
  ], { x: 0.6, y: 1.55, w: 5.6, h: 2.9 });
  const dec = [["accept", HEX.accent3, "values equal"], ["flag", HEX.accent4, "values differ"],
    ["review", HEX.accent5, "a value is missing"]];
  dec.forEach(([t, c, d], i) => {
    pill(s, 0.6, 4.75 + i * 0.6, 1.4, t, c);
    text(s, d, { x: 2.2, y: 4.75 + i * 0.6, w: 4, h: 0.42, fontSize: 15, valign: "middle", color: MUTED });
  });
  const x0 = 6.7, y0 = 1.6, W = 6.0, sc = W / 512;
  image(s, ART("frontend/samples/presentation/06_full_cheque_review_SYN_9453.jpg"), x0, y0, { w: W });
  const roi = [[400, 93, 94, 23, "figures"], [82, 68, 276, 32, "words"]];
  roi.forEach(([x, y, w, h, l]) => {
    s.addShape(pres.shapes.RECTANGLE, { x: x0 + x * sc - 0.04, y: y0 + y * sc - 0.04, w: w * sc + 0.08, h: h * sc + 0.08,
      fill: { type: "none" }, line: { color: HEX.accent1, width: 2.25 }, objectName: id("roi") });
    text(s, l, { x: x0 + x * sc, y: y0 + (y + h) * sc + 0.08, w: 1.4, h: 0.3, fontSize: 12, bold: true, color: C.accent1 });
  });
  caption(s, "Synthetic cheque from the D6 dataset (not a real cheque); boxes as drawn in the demo.", x0, y0 + 3.15, W);
}

// ---------- 3. Baseline ----------
pres.addSection({ title: "Baseline and failure analysis" });
{
  const s = content("Baseline: LoGo-HTR, used exactly as released", "Baseline and failure analysis",
    "(45 s) The assigned paper (Mitra, Mondal, Jawahar, WACV 2026) pretrains a DenseNet encoder without labels, using a "
    + "local patch-contrastive loss and a global Barlow Twins loss, then trains a CoMER Transformer decoder. "
    + "We use their released recogniser as-is and never train it. Our baseline is their inference pipeline exactly: "
    + "pinned code, hash-checked checkpoint, strict loading of all 673 keys.");
  const steps = [["Word image", "RGB crop"], ["DenseNet encoder", "self-supervised\npretraining"],
    ["CoMER decoder", "3 Transformer layers,\ncoverage attention"], ["Beam search", "bidirectional,\nbeam 10"], ["Text", "e.g. \"9453\""]];
  const bw = 2.05, gap = 0.46;
  steps.forEach(([t, sub], i) => {
    const x = 0.6 + i * (bw + gap);
    box(s, x, 1.6, bw, 1.45, t, sub);
    if (i < steps.length - 1) arrow(s, x + bw + 0.06, 2.32, gap - 0.12);
  });
  card(s, 0.6, 3.45, 12.1, 1.1);
  text(s, [{ text: "Pretraining (paper, not run by us): ", options: { bold: true, color: C.text2 } },
    { text: "local loss pulls matching 5×5 patches of two views together; global loss decorrelates embeddings "
      + "(Barlow Twins); combined as L = 0.6·L_local + 0.4·L_global." }],
  { x: 0.85, y: 3.6, w: 11.6, h: 0.85, fontSize: 15, valign: "middle" });
  stat(s, 0.6, 4.95, 3.85, "6,385,537", "parameters in the released checkpoint");
  stat(s, 4.72, 4.95, 3.85, "673 / 673", "weights loaded strictly, hash-checked");
  stat(s, 8.85, 4.95, 3.85, "0", "training or fine-tuning steps in this project", C.accent1);
}

// ---------- 4. Pipeline and data ----------
{
  const s = content("Our pipeline and data", "Baseline and failure analysis",
    "(30 s) The baseline and our method differ only in the ATHN box. Data: 872 validated entries split by source "
    + "(page, writer, cheque) into dev and a locked test set. Everything was designed on dev; the test set was run once. "
    + "Genuine handwriting comes from GNHK and CVL; cheque fields are synthetic, font-rendered. No real cheques.");
  image(s, FIG("fig_architecture.png"), 0.6, 1.4, { w: 12.1 });
  stat(s, 0.6, 4.6, 2.85, "872", "validated entries: 612 genuine, 260 synthetic");
  stat(s, 3.68, 4.6, 2.85, "251", "dev entries: design and failure analysis only");
  stat(s, 6.76, 4.6, 2.85, "621", "locked test entries, evaluated once", C.accent1);
  stat(s, 9.84, 4.6, 2.86, "0", "real cheques or bank data");
  caption(s, "Sources: GNHK words and numbers (CC-BY-4.0) · CVL digit strings (CC-BY-NC-4.0) · synthetic cheques "
    + "(Hugging Face, Apache-2.0 declared).", 0.6, 6.35, 12.1);
}

// ---------- 5. Failure: text height ----------
{
  const s = content("Root cause: text height, not the handwriting", "Baseline and failure analysis",
    "(60 s) Clean dev baseline: genuine words and digits are read reasonably, synthetic cheque fields fail 0/72. "
    + "The scatter shows why: synthetic fields sit around 11-20 px tall after the upstream transform, where error is "
    + "near 1. Enlarging them 4x recovers 5 of 8, but enlarging genuine CVL digits 2x drops them from 4/8 to 1/8. "
    + "A fixed resize helps one group and hurts the other, so the fix must adapt per crop.");
  image(s, ART("artifacts/M6/figures/error_vs_geometry.png"), 0.6, 1.45, { w: 6.6 });
  caption(s, "Clean dev: per-sample CER vs estimated ink height (log scale).", 0.6, 5.75, 6.6);
  stat(s, 7.6, 1.45, 2.45, "~14 px", "synthetic figure text", C.accent4);
  stat(s, 10.25, 1.45, 2.45, "~45 px", "genuine text read well", C.accent3);
  card(s, 7.6, 3.25, 5.1, 2.25);
  text(s, [
    { text: "Uniform enlargement (dev, n = 8 each)", options: { bold: true, color: C.text2, breakLine: true } },
    { text: "Synthetic figures, 4×:  0/8 → 5/8 exact", options: { breakLine: true } },
    { text: "Genuine CVL digits, 2×:  4/8 → 1/8", options: { breakLine: true } },
    { text: "Genuine CVL digits, 4×:  4/8 → 0/8" },
  ], { x: 7.85, y: 3.45, w: 4.7, h: 1.9, fontSize: 16, paraSpaceAfter: 6 });
  text(s, [{ text: "→ The fix must adapt per crop.", options: { bold: true } }],
    { x: 7.6, y: 5.75, w: 5.1, h: 0.45, fontSize: 18, color: C.accent1 });
}

// ---------- 6. Other failures ----------
{
  const s = content("Stress tests and the other failures", "Baseline and failure analysis",
    "(30 s) 3,675 paired stress variants of the 245 clean dev inputs, plus 302 diagnostic inputs. Only severe levels "
    + "hurt genuine text, contrast most. Multi-word written lines all fail, and rule-line removal does not help. "
    + "These limits stay open; ATHN targets the scale failure.");
  image(s, ART("artifacts/M6/figures/degradation_heatmap.png"), 0.6, 1.35, { w: 12.1 });
  caption(s, "Paired CER change vs clean input, per corruption and severity (dev, 3,675 variants).", 0.6, 4.15, 12.1);
  const cards = [
    ["Severe only", "Contrast at the highest level: CVL ΔCER +0.290 [0.12, 0.46]; mild levels within noise"],
    ["Multi-word lines", "All 37 synthetic written lines fail (CER 0.871); auto-segmentation matched 0/8"],
    ["Rule lines", "Removing printed lines did not help: it erases touching strokes"],
  ];
  cards.forEach(([h, b], i) => {
    const x = 0.6 + i * 4.1;
    card(s, x, 4.7, 3.9, 1.95);
    text(s, h, { x: x + 0.25, y: 4.85, w: 3.4, h: 0.4, fontSize: 17, bold: true, color: C.text2 });
    text(s, b, { x: x + 0.25, y: 5.3, w: 3.4, h: 1.25, fontSize: 14, color: C.text1 });
  });
}

// ---------- 7. ATHN ----------
pres.addSection({ title: "Method" });
{
  const s = content("Our method: Adaptive Text-Height Normalisation", "Method",
    "(60 s) ATHN estimates the text height from the image alone and rescales only crops outside a 24-72 px band, "
    + "towards 48 px. Then the unchanged upstream transform, checkpoint and beam search run. "
    + "LoGo-HTR is a training method; ATHN changes the input, not the model: no weights, no layers, no labels, "
    + "no fine-tuning. Example: this synthetic crop is 94x23 px with text about 15 px tall; ATHN scales it 3.12x "
    + "and the same frozen model then reads 9453 instead of 'cass'.");
  const steps = [["Estimate", "Otsu ink mask → remove long rules → character-like components → 80th percentile height ĥ"],
    ["Decide", "24 ≤ ĥ ≤ 72 px → leave the crop unchanged"],
    ["Resize", "otherwise scale by 48 / ĥ, clamped to 0.5–4.0×, within upstream limits"],
    ["Recognise", "unchanged transform, checkpoint and beam search"]];
  steps.forEach(([h, b], i) => {
    const y = 1.5 + i * 1.12;
    s.addShape(pres.shapes.OVAL, { x: 0.6, y: y + 0.05, w: 0.62, h: 0.62, fill: { color: HEX.accent1 },
      line: { color: HEX.accent1, width: 0 }, objectName: id("num") });
    text(s, String(i + 1), { x: 0.6, y: y + 0.05, w: 0.62, h: 0.62, fontSize: 20, bold: true, color: C.background1,
      align: "center", valign: "middle" });
    text(s, h, { x: 1.45, y, w: 5.3, h: 0.36, fontSize: 18, bold: true, color: C.text2 });
    text(s, b, { x: 1.45, y: y + 0.38, w: 5.3, h: 0.62, fontSize: 14, color: C.text1 });
  });
  pill(s, 0.6, 6.15, 6.1, "TRAINING-FREE · no weights · no labels · 1.3 ms median", HEX.dk2);
  card(s, 7.3, 1.5, 5.4, 5.05);
  const k = 0.0165;
  text(s, "Input: 94×23 px, text ≈ 15 px", { x: 7.6, y: 1.7, w: 4.9, h: 0.34, fontSize: 14, bold: true, color: C.text2 });
  image(s, FIG("fig_9453_input.png"), 7.6, 2.1, { w: 94 * k });
  text(s, "Baseline reads “cass” → no value", { x: 7.6, y: 2.62, w: 4.9, h: 0.34, fontSize: 14, color: C.accent4 });
  text(s, "After ATHN: ×3.12 → 293×72 px", { x: 7.6, y: 3.4, w: 4.9, h: 0.34, fontSize: 14, bold: true, color: C.accent1 });
  image(s, FIG("fig_9453_athn.png"), 7.6, 3.8, { w: 293 * k });
  text(s, "Same frozen model reads “9453” → 9453.00", { x: 7.6, y: 5.1, w: 4.9, h: 0.34, fontSize: 14, color: C.accent3 });
  caption(s, "Synthetic crop; outputs recorded from the deployed system.", 7.6, 5.95, 4.9);
}

// ---------- 8. Selection ----------
{
  const s = content("Choosing ATHN on dev, under a frozen protocol", "Method",
    "(30 s) The selection rule and guardrails were hashed before any selection run. Uniform 2x enlargement (B1) "
    + "helps synthetic figures but fails the genuine guardrails, which is the key evidence that adaptivity matters. "
    + "P1-A was frozen at commit f836129 before the test set was opened. A word-segmentation variant was rejected.");
  const H = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 } } });
  const B = (t) => ({ text: t, options: { bold: true, fill: { color: "FFF4EC" }, color: HEX.accent1 } });
  const rows = [
    [H("Config"), H("Role"), H("D1 words exact / CER"), H("D4 digits exact / CER"), H("D6 numeric values (n = 35)"), H("Guardrails")],
    ["B0", "baseline", "34 / 0.305", "38 / 0.185", "0", "reference"],
    ["B1", "uniform 2× (ablation)", "27 / 0.446", "19 / 0.290", "7", "fail"],
    [B("P1-A"), B("band 24–72, target 48"), B("36 / 0.292"), B("36 / 0.197"), B("18"), B("pass · selected")],
    ["P1-B", "band 32–64, target 48", "34 / 0.292", "34 / 0.206", "18", "fail (D4)"],
    ["P1-C", "band 20–90, target 40", "34 / 0.300", "38 / 0.185", "14", "pass"],
    ["P1-D", "enlarge only (ablation)", "34 / 0.321", "36 / 0.197", "18", "pass, not selectable"],
  ];
  s.addTable(rows, { x: 0.6, y: 1.5, w: 12.1, colW: [1.1, 2.5, 2.15, 2.15, 2.3, 1.9], fontSize: 15, fontFace: "Calibri",
    color: HEX.dk1, rowH: 0.5, valign: "middle", border: { type: "solid", pt: 0.75, color: "D9E2EC" }, objectName: id("table") });
  bullets(s, [
    "Selection rule and guardrails hashed before any selection run; P1-A frozen (commit f836129) before test",
    "Word-segmentation variant P2 lowered written-line CER 0.779 → 0.371 but gave 1 correct value of 37 → rejected",
  ], { x: 0.6, y: 5.35, w: 12.1, h: 1.3, fontSize: 15 });
}

// ---------- 9. Results ----------
pres.addSection({ title: "Results" });
{
  const s = content("Locked test results (run once, 621 entries)", "Results",
    "(60 s) On synthetic figures exact values go from 0/77 to 17/77: 17 improved, none regressed, McNemar p = 1.5e-05, "
    + "and the CER interval excludes zero. On 439 genuine items the CER change is -0.015 with interval -0.036 to 0.002; "
    + "19 improved against 10 regressed, p = 0.136. That is not significant, and not proof that the methods are "
    + "equivalent. Written amounts on synthetic cheques stay at 0/87 for both.");
  stat(s, 0.6, 1.45, 5.6, "0 → 17 / 77", "synthetic figures, exact values (17 improved, 0 regressed; p = 1.5e-05)", C.accent1, 36);
  stat(s, 0.6, 3.2, 5.6, "1.014 → 0.599", "synthetic figures CER; Δ 95% CI [−0.534, −0.296]", C.text2, 36);
  stat(s, 0.6, 4.95, 5.6, "p = 0.136", "genuine handwriting (439): ΔCER −0.015 [−0.036, 0.002]; 19 vs 10 — not significant", C.accent5, 36);
  image(s, ART("artifacts/M8/figures/test_cer_delta_ci.png"), 6.6, 1.45, { w: 6.1 });
  caption(s, "Paired CER change (ATHN − baseline), 95% cluster-bootstrap CI.", 6.6, 4.8, 6.1);
  text(s, [{ text: "Only the synthetic-figures interval excludes zero. Written synthetic amounts: 0/87 for both.",
    options: { bold: true } }], { x: 6.6, y: 5.3, w: 6.1, h: 0.8, fontSize: 15, color: C.text2 });
}

// ---------- 10. Decisions ----------
{
  const s = content("Decisions: more automatic, no wrong accept", "Results",
    "(40 s) On 52 genuine constructed pairs, ATHN gives three more automatic decisions and still zero incorrect "
    + "acceptances. On synthetic cheques the written amounts never parse, so all 146 labelled pairs go to review: "
    + "a recall of 1.0 there comes from abstaining, not from detecting anything.");
  s.addChart(pres.charts.BAR, [
    { name: "accept", labels: ["Baseline", "ATHN"], values: [11, 12] },
    { name: "flag", labels: ["Baseline", "ATHN"], values: [13, 15] },
    { name: "review", labels: ["Baseline", "ATHN"], values: [28, 25] },
  ], { x: 0.6, y: 1.45, w: 6.6, h: 4.6, barDir: "bar", barGrouping: "stacked", chartColors: [HEX.accent3, HEX.accent4, "9AA5B1"],
    showValue: true, dataLabelPosition: "ctr", dataLabelColor: "FFFFFF", dataLabelFontSize: 14, dataLabelFontFace: "+mn-lt",
    showLegend: true, legendPos: "b", legendFontSize: 13, legendFontFace: "+mn-lt", catAxisLabelFontSize: 15,
    catAxisLabelFontFace: "+mn-lt", catAxisLabelColor: "52606D", valAxisLabelFontSize: 12, valAxisLabelColor: "7B8794",
    valAxisLabelFontFace: "+mn-lt", valGridLine: { color: "E4E7EB", size: 0.5 }, catGridLine: { style: "none" },
    valAxisMaxVal: 52, showTitle: true, title: "GNHK constructed pairs (52, genuine)", titleFontSize: 15,
    titleFontFace: "+mn-lt", titleColor: "1F2933", objectName: id("chart") });
  stat(s, 7.6, 1.45, 5.1, "46.15% → 51.92%", "decision coverage on genuine pairs", C.text2, 32);
  stat(s, 7.6, 3.2, 5.1, "0 → 0", "incorrect acceptances (both methods)", C.accent3, 32);
  stat(s, 7.6, 4.95, 5.1, "146 / 146", "synthetic labelled pairs → review (abstention)", C.accent5, 32);
}

// ---------- 11. Cost ----------
{
  const s = content("The cost: a latency tail on long written lines", "Results",
    "(30 s) The median barely moves. The tail comes from enlarged synthetic written lines, where the decoder generates "
    + "long hallucinated sequences; five inputs exceeded the 120 s limit. ATHN itself costs about 1.3 ms. "
    + "Applying ATHN to figures only would remove this, but that is a new method needing fresh dev selection.");
  image(s, ART("artifacts/M8/figures/test_latency.png"), 0.6, 1.45, { w: 6.2 });
  caption(s, "Latency per unique test input, CPU, log scale.", 0.6, 5.65, 6.2);
  stat(s, 7.3, 1.45, 5.4, "0.251 → 0.294 s", "median latency per input", C.text2, 32);
  stat(s, 7.3, 3.2, 5.4, "1.04 → 19.0 s", "95th percentile", C.accent1, 32);
  stat(s, 7.3, 4.95, 5.4, "5 inputs > 120 s", "max 419 s: enlarged multi-word lines; ATHN itself ≈ 1.3 ms", C.accent4, 32);
}

// ---------- 12. System + demo ----------
pres.addSection({ title: "System and demo" });
{
  const s = content("System, safeguards and live demo", "System and demo",
    "(30 s, then the demo, about 5 minutes) Frontend on Vercel, the frozen backend on an Azure VM behind nginx. "
    + "Demo order from DEMO_SCRIPT.md: genuine digits; a written amount; the 9453 synthetic crop, baseline vs ATHN; "
    + "accept, flag and review pairs; a full synthetic cheque; the single-field warning; a refused tiny box; and an "
    + "honest failure (120398). If the network fails, use the Benchmark page (saved results).");
  const parts = [["Browser", "React + Vite\n(Vercel)"], ["HTTPS", "TLS"], ["nginx", "rate limits, CORS,\norigin checks"],
    ["FastAPI", "frozen engine,\nAzure VM (CPU)"]];
  const bw = 2.6, gap = 0.57;
  parts.forEach(([t, sub], i) => {
    const x = 0.6 + i * (bw + gap);
    box(s, x, 1.5, bw, 1.35, t, sub, i === 3);
    if (i < parts.length - 1) arrow(s, x + bw + 0.07, 2.18, gap - 0.14);
  });
  card(s, 0.6, 3.25, 5.6, 3.4);
  text(s, "Safeguards", { x: 0.85, y: 3.4, w: 5, h: 0.4, fontSize: 18, bold: true, color: C.text2 });
  bullets(s, ["Single-field upload as a cheque → warning, no boxes", "Invalid boxes refused before inference",
    "Unparsed reading → diagnosis, never a guess", "120 s request timeout; 1,174 frozen files hash-checked"],
  { x: 0.85, y: 3.9, w: 5.15, h: 2.6, fontSize: 15 });
  card(s, 6.5, 3.25, 6.2, 3.4, "FFF4EC");
  text(s, "Live demo (≈ 5 min)", { x: 6.75, y: 3.4, w: 5.7, h: 0.4, fontSize: 18, bold: true, color: C.accent1 });
  text(s, [
    { text: "1  Genuine digits 136075 → both correct", options: { breakLine: true } },
    { text: "2  Written “two” → 2.00", options: { breakLine: true } },
    { text: "3  Synthetic 9453: baseline “cass”, ATHN 9453", options: { breakLine: true, bold: true } },
    { text: "4–6  Pairs → accept · flag · review", options: { breakLine: true } },
    { text: "7–9  Full cheque, single-field warning, tiny box refused", options: { breakLine: true } },
    { text: "10  Honest failure: 120398 misread by both" },
  ], { x: 6.75, y: 3.9, w: 5.8, h: 2.6, fontSize: 15, paraSpaceAfter: 5 });
}

// ---------- 13. Limitations ----------
pres.addSection({ title: "Conclusion" });
{
  const s = content("Limitations and what did not work", "Conclusion",
    "(45 s) Present the negative results plainly. Written and multi-word amounts remain unreadable, and errors are not "
    + "all resolved. Space insertion is built but disabled until it can be evaluated on new genuine samples. "
    + "Decoder alternatives: the correct value was among the 20 hypotheses for 20 of 40 crops, but 18 of those had "
    + "3-17 competing valid amounts, and choosing would need the other field or a calibrated confidence. "
    + "The rule added one correct and one wrong value, so it was rejected; the run was stopped early for time.");
  const cols = [["Still failing", HEX.accent4, [
    "Written / multi-word amounts on cheques: 0/87",
    "Misread digits can still cause a false flag (2 read as 7)",
    "Automatic field boxes can be wrong; users must check them",
    "No genuine cheques; small genuine subsets (D5: 43, 26)"]],
  ["Tried and rejected or parked", HEX.dk2, [
    "Decoder alternatives (20 hypotheses): +1 correct and +1 wrong value → rejected; run stopped early",
    "Space insertion (Fivethousandonly → 5000): built, disabled, awaiting genuine data",
    "Word segmentation P2: 1 correct value of 37 → rejected",
    "Rule-line removal: no gain"]]];
  cols.forEach(([h, c, items], i) => {
    const x = 0.6 + i * 6.2;
    card(s, x, 1.5, 5.9, 4.25);
    text(s, h, { x: x + 0.3, y: 1.7, w: 5.3, h: 0.45, fontSize: 20, bold: true, color: c });
    bullets(s, items, { x: x + 0.3, y: 2.35, w: 5.3, h: 3.3, fontSize: 18 });
  });
  text(s, [{ text: "Negative results are reported, not hidden: every number here is in the report and re-checked "
    + "against the saved results (40/40).", options: { italic: true } }],
  { x: 0.6, y: 6.05, w: 12.1, h: 0.5, fontSize: 15, color: MUTED });
}

// ---------- 14. Conclusion ----------
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "Conclusion" });
  s.addText("Conclusion", { placeholder: "title" });
  text(s, [
    { text: "A frozen, general HTR model can check cheque amounts without training, if its input scale is right.",
      options: { breakLine: true, bullet: { indent: 20 } } },
    { text: "ATHN: 0/77 → 17/77 synthetic figure values; no measurable harm on genuine handwriting; zero wrong accepts on genuine pairs.",
      options: { breakLine: true, bullet: { indent: 20 } } },
    { text: "Next: consented genuine amount samples · ATHN for figures only · field detection.",
      options: { bullet: { indent: 20 } } },
  ], { x: 0.8, y: 3.85, w: 11.7, h: 2.2, fontSize: 20, color: "E6F0EE", paraSpaceAfter: 10 });
  text(s, "Questions?   github.com/Hasee10/ChequeVerify  ·  cheque-verify-beta.vercel.app",
    { x: 0.8, y: 6.4, w: 11.7, h: 0.45, fontSize: 15, color: "F6B38E" });
  s.addNotes("(20 s) Total: about 9 minutes of slides plus a 5-minute demo. Summarise the three bullets, thank the audience, invite questions. "
    + "Keep the claims exact: significant only on synthetic figures; accept is not authenticity; the beam score is not a confidence.");
}

// ---------- 15. Backup ----------
{
  const s = content("Backup: before/after examples", "Conclusion",
    "Backup slide if the live demo cannot run. Outputs recorded from the deployed system; selected examples, "
    + "not evaluation evidence. Row 4 is an honest failure: both methods misread a genuine string.");
  image(s, FIG("fig_qualitative.png"), 2.6, 1.35, { h: 5.5 });
}

(async () => {
  const file = path.join(OUT, "ChequeVerify_Presentation.pptx");
  await pres.writeFile({ fileName: file });
  if (THEME_SCRIPT) await require(THEME_SCRIPT).applyTheme(file, THEME);
  console.log("->", file);
})();
