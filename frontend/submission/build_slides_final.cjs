/* Build ChequeVerify_Presentation_Final.pptx (16:9, 15 slides) for the final talk. No model, no network.
   usage: NODE_PATH=<dir with pptxgenjs> node frontend/submission/build_slides_final.cjs OUT_DIR --theme-script <pptx skill>/scripts/apply_theme.js
   Needs OUT_DIR/_build/slide_assets from build_slide_assets.py. Every number below comes from the frozen artifacts
   (artifacts/M4_FINAL, M6, M7, M8) and is checked by verify_claims.py; image provenance is labelled on each slide. */
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = args[0];
const THEME_SCRIPT = opt("--theme-script", null);
const ASSETS = path.join(OUT, "_build", "slide_assets");
const META = JSON.parse(fs.readFileSync(path.join(ASSETS, "assets.json"), "utf8"));
const AUTHORS = [["Haseeb Arshad", "i232578"], ["Ali Waseem", "i232630"], ["Abdullah Butt", "i232585"]];

const THEME = {
  name: "ChequeVerify Ledger",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "172B2A", lt1: "FFFFFF", dk2: "143533", lt2: "F8F7F3",
    accent1: "397A65", accent2: "64748B", accent3: "B77932", accent4: "B44D46", accent5: "A3ACB9", accent6: "D8D4C8",
    hlink: "397A65", folHlink: "143533",
  },
};
const HEX = { ink: "172B2A", forest: "143533", teal: "397A65", slate: "64748B", amber: "B77932", red: "B44D46",
  base: "A3ACB9", rule: "D8D4C8", ivory: "F8F7F3", white: "FFFFFF" };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "ChequeVerify: Training-Free Adaptive Text-Height Normalisation for Handwritten Cheque Amount Verification";
pres.author = AUTHORS.map(([n, r]) => `${n} (${r})`).join(", ");
pres.subject = "Computer Vision, Fall 2026, final project presentation";
pres.company = "FAST-NUCES Islamabad";
const C = pres.SchemeColor;
const INK = C.text1, FOREST = C.text2, WHITE = C.background1, IVORY = C.background2;
const TEAL = C.accent1, SLATE = C.accent2, AMBER = C.accent3, RED = C.accent4, BASE = C.accent5, RULE = C.accent6;

// ---------- layouts ----------
const FOOT = "ChequeVerify  ·  Arshad, Waseem, Butt  ·  FAST-NUCES  ·  Computer Vision, Fall 2026";
pres.defineSlideMaster({
  title: "TITLE", background: { color: HEX.ivory }, objects: [],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: HEX.ivory },
  margin: [0.4, 0.6, 0.5, 0.6],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.62, w: 12.1, h: 0.72, fontSize: 32, bold: true,
      color: FOREST, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { line: { x: 0.6, y: 6.95, w: 12.13, h: 0, line: { color: RULE, width: 0.75 } } },
    { text: { text: FOOT, options: { x: 0.6, y: 7.02, w: 9, h: 0.3, fontSize: 12, color: SLATE, margin: 0, isTextBox: true } } },
  ],
  slideNumber: { x: 12.03, y: 7.02, w: 0.7, h: 0.3, fontSize: 12, color: HEX.slate, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK",
  background: { color: HEX.forest },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.75, y: 1.15, w: 11.8, h: 1.0, fontSize: 48, bold: true,
      color: WHITE, valign: "middle", align: "left", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.03, y: 7.02, w: 0.7, h: 0.3, fontSize: 12, color: "C9D6D1", align: "right" },
});

// ---------- helpers ----------
let N = 0;
const id = (s) => `${s}_${++N}`;
const A = (name) => path.join(ASSETS, `${name}.png`);
const px = (name) => META[name].px;
function txt(s, t, o) {
  s.addText(t, { isTextBox: true, margin: 0, fontSize: 18, color: INK, valign: "top", objectName: id("text"), ...o });
}
function marker(s, label) {
  txt(s, label, { x: 0.6, y: 0.3, w: 9, h: 0.3, fontSize: 13, bold: true, color: TEAL, charSpacing: 2, objectName: id("marker") });
}
function title(s, t) { s.addText(t, { placeholder: "title" }); }
function lede(s, t, y = 1.36) { txt(s, t, { x: 0.6, y, w: 12.1, h: 0.42, fontSize: 20, color: SLATE, objectName: id("lede") }); }
function rect(s, x, y, w, h, o = {}) {
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, line: { type: "none" }, objectName: id("rect"), ...o });
}
function hline(s, x, y, w, color = RULE, width = 0.75, extra = {}) {
  s.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color, width, ...extra }, objectName: id("line") });
}
function vline(s, x, y, h, color = RULE, width = 0.75, extra = {}) {
  s.addShape(pres.shapes.LINE, { x, y, w: 0, h, line: { color, width, ...extra }, objectName: id("line") });
}
function arrowR(s, x, y, w, color = SLATE, width = 1.5) {
  s.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color, width, endArrowType: "triangle" }, objectName: id("arrow") });
}
function arrowD(s, x, y, h, color = SLATE, width = 1.5) {
  s.addShape(pres.shapes.LINE, { x, y, w: 0, h, line: { color, width, endArrowType: "triangle" }, objectName: id("arrow") });
}
function img(s, name, x, y, w, h, o = {}) {
  if (h == null) { const [pw, ph] = px(name); h = w * ph / pw; }
  s.addImage({ path: A(name), x, y, w, h, objectName: id(`img_${name}`), ...o });
  return h;
}
// Provenance tag: a small coloured square and an upper-case label. Kinds keep evidence and schematics apart.
const TAG = { genuine: TEAL, synthetic: AMBER, recorded: FOREST, schematic: SLATE, result: TEAL };
function tag(s, x, y, kind, label, w = 6) {
  rect(s, x, y + 0.075, 0.12, 0.12, { fill: { color: TAG[kind] } });
  txt(s, label, { x: x + 0.2, y, w, h: 0.27, fontSize: 12, bold: true, color: TAG[kind], charSpacing: 1, objectName: id("tag") });
}
// Box with a bold heading and a muted sub-line (diagrams). Emphasis: "teal" (ours), "plain", "ghost" (not run by us).
function node(s, x, y, w, h, head, sub, kind = "plain") {
  const fill = kind === "teal" ? { color: TEAL, transparency: 86 } : { color: HEX.white };
  const line = kind === "teal" ? { color: TEAL, width: 1.75 }
    : kind === "ghost" ? { color: BASE, width: 1, dashType: "dash" } : { color: RULE, width: 1 };
  rect(s, x, y, w, h, { fill, line });
  const runs = [{ text: head, options: { bold: true, fontSize: 17, color: kind === "teal" ? FOREST : INK, breakLine: !!sub } }];
  if (sub) runs.push({ text: sub, options: { fontSize: 14, color: SLATE } });
  txt(s, runs, { x: x + 0.1, y: y + 0.06, w: w - 0.2, h: h - 0.12, align: "center", valign: "middle", paraSpaceAfter: 2 });
}
const chartFont = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
  legendFontFace: "+mn-lt", valAxisTitleFontFace: "+mn-lt", catAxisTitleFontFace: "+mn-lt", titleFontFace: "+mn-lt" };
const chartQuiet = { catAxisLabelColor: HEX.ink, valAxisLabelColor: HEX.slate, valGridLine: { color: HEX.rule, size: 0.75 },
  catGridLine: { style: "none" }, catAxisLineShow: true, valAxisLineShow: false, ...chartFont };

function newSlide(section, master = "CONTENT") { return pres.addSlide({ masterName: master, sectionTitle: section }); }

// =====================================================================================================================
// 1. Title
pres.addSection({ title: "Opening" });
{
  const s = newSlide("Opening", "TITLE");
  txt(s, "COMPUTER VISION  ·  FALL 2026  ·  FINAL PROJECT", { x: 0.75, y: 0.95, w: 6.6, h: 0.3, fontSize: 13, bold: true,
    color: TEAL, charSpacing: 3 });
  txt(s, "ChequeVerify", { x: 0.75, y: 1.38, w: 6.8, h: 1.05, fontSize: 60, bold: true, color: FOREST, valign: "middle",
    objectName: "deck_title" });
  txt(s, "Training-Free Adaptive Text-Height Normalisation for Handwritten Cheque Amount Verification",
    { x: 0.75, y: 2.55, w: 6.5, h: 1.25, fontSize: 24, color: INK, objectName: "deck_subtitle" });
  hline(s, 0.75, 4.12, 6.3, RULE, 1);
  AUTHORS.forEach(([n, r], i) => {
    txt(s, [{ text: n, options: { bold: true, fontSize: 18, color: INK, breakLine: true } },
      { text: r, options: { fontSize: 15, color: SLATE } }], { x: 0.75 + i * 2.15, y: 4.35, w: 2.1, h: 0.7 });
  });
  txt(s, "Department of AI & DS  ·  FAST-NUCES Islamabad", { x: 0.75, y: 5.25, w: 6.5, h: 0.35, fontSize: 16, color: SLATE });
  txt(s, [{ text: "cheque-verify-beta.vercel.app", options: { color: TEAL, bold: true, breakLine: true } },
    { text: "github.com/Hasee10/ChequeVerify", options: { color: SLATE } }], { x: 0.75, y: 6.15, w: 6.5, h: 0.7, fontSize: 15 });

  // right: the specimen cheque and what the model sees of its figures field
  const cx = 7.75, cy = 0.95, cw = 5.0, k = cw / 512;
  rect(s, cx - 0.1, cy - 0.1, cw + 0.2, cw / 2 + 0.2, { fill: { color: HEX.white }, line: { color: RULE, width: 0.75 } });
  img(s, "cheque", cx, cy, cw, cw / 2);
  rect(s, cx + 400 * k, cy + 93 * k, 94 * k, 23 * k, { line: { color: TEAL, width: 2.25 } });
  tag(s, cx - 0.1, cy + cw / 2 + 0.2, "synthetic", "SYNTHETIC CHEQUE  ·  font-rendered, public dataset");
  txt(s, "Its figures field, as the model receives it", { x: cx - 0.1, y: 4.05, w: 5.2, h: 0.3, fontSize: 14, color: SLATE });
  const kk = 0.0105, a = META.athn_9453;
  const iw = a.in_px[0] * kk, ih = a.in_px[1] * kk, ow = a.out_px[0] * kk, oh = a.out_px[1] * kk, mid = 4.95;
  img(s, "athn_9453_in", cx - 0.05, mid - ih / 2, iw, ih);
  arrowR(s, cx + iw + 0.12, mid, 0.7, TEAL, 1.75);
  img(s, "athn_9453_out", cx + iw + 0.95, mid - oh / 2, ow, oh);
  txt(s, `ATHN ×${a.scale.toFixed(2)}`, { x: cx + iw - 0.08, y: mid - 0.36, w: 1.1, h: 0.25, fontSize: 12, bold: true, color: TEAL,
    align: "center", margin: 0 });
  txt(s, [{ text: `${a.in_px[1]} px tall  ·  read `, options: {} }, { text: "“cass”", options: { bold: true, color: RED } }],
    { x: cx - 0.05, y: mid + oh / 2 + 0.1, w: 2.2, h: 0.3, fontSize: 13, color: SLATE });
  txt(s, [{ text: `${a.out_px[1]} px tall  ·  read `, options: {} }, { text: "“9453”", options: { bold: true, color: TEAL } }],
    { x: cx + iw + 0.95, y: mid + oh / 2 + 0.1, w: 3.0, h: 0.3, fontSize: 13, color: SLATE });
  tag(s, cx - 0.1, 6.1, "recorded", "RECORDED OUTPUTS  ·  same frozen model, both readings");
  s.addNotes(`SPEAKER: Haseeb · about 25 s

Say: Good morning. We are Haseeb, Ali and Abdullah, and this is ChequeVerify. A cheque writes its amount twice, in figures and in words; our system reads both handwritten amounts with a recent self-supervised recogniser, LoGo-HTR, and reports whether they agree.

Point at the right side: this is a synthetic cheque from a public dataset, not a real cheque. Underneath is its figures field exactly as the model receives it, 23 pixels tall, and the model reads "cass". After our preprocessing step, ATHN, the same frozen model reads 9453. That one picture is the whole talk: we never train the model; we fix the scale of what it sees.

Say upfront: we check amount consistency only, not authenticity or fraud.
Likely question: "Is this a real cheque?" Answer: no. It is a font-rendered synthetic specimen from the public cheques_data set; we use only synthetic or consented images.
Transition: "Let me start with the problem itself."`);
}

// 2. Problem
pres.addSection({ title: "Problem" });
{
  const s = newSlide("Problem");
  marker(s, "01  ·  PROBLEM");
  title(s, "A cheque states its amount twice");
  lede(s, "The courtesy amount (figures) and the legal amount (words) must agree before the cheque is processed.");
  const x0 = 0.6, y0 = 2.05, w = 7.4, k = w / 512, h = w / 2;
  rect(s, x0 - 0.08, y0 - 0.08, w + 0.16, h + 0.16, { fill: { color: HEX.white }, line: { color: RULE, width: 0.75 } });
  img(s, "cheque", x0, y0, w, h);
  // regions drawn for illustration: legal amount line and courtesy amount box of this template
  const boxes = [[82, 68, 392, 100, FOREST, "LEGAL AMOUNT  ·  words", "above"], [400, 93, 494, 116, TEAL, "COURTESY AMOUNT  ·  figures", "below"]];
  for (const [l, t, r, b, col, lab, where] of boxes) {
    rect(s, x0 + l * k, y0 + t * k, (r - l) * k, (b - t) * k, { line: { color: col, width: 2.5 } });
    const lw = lab.length * 0.085 + 0.25;
    const lx = Math.min(x0 + l * k, x0 + w - lw - 0.05);
    const ly = where === "above" ? y0 + t * k - 0.32 : y0 + b * k + 0.04;
    rect(s, lx, ly, lw, 0.3, { fill: { color: col } });
    txt(s, lab, { x: lx, y: ly, w: lw, h: 0.3, fontSize: 12, bold: true, color: WHITE, align: "center",
      valign: "middle", charSpacing: 1 });
  }
  tag(s, x0 - 0.08, y0 + h + 0.18, "synthetic", "SYNTHETIC  ·  font-rendered specimen from the public cheques_data set, not a real cheque", 7.5);

  txt(s, "Read both, then compare the values", { x: 8.55, y: 2.05, w: 4.2, h: 0.4, fontSize: 19, bold: true, color: FOREST });
  const outs = [["=", TEAL, "accept", "the two values are equal"],
    ["≠", RED, "flag", "the values differ: a person checks"],
    ["?", AMBER, "review", "a value cannot be parsed: a person decides; the system never guesses"]];
  outs.forEach(([sym, col, word, desc], i) => {
    const y = 2.75 + i * 1.1;
    s.addShape(pres.shapes.OVAL, { x: 8.55, y, w: 0.62, h: 0.62, fill: { color: col }, line: { type: "none" }, objectName: id("dot") });
    txt(s, sym, { x: 8.55, y, w: 0.62, h: 0.62, fontSize: 24, bold: true, color: WHITE, align: "center", valign: "middle" });
    txt(s, [{ text: word, options: { bold: true, fontSize: 22, color: col, breakLine: true } },
      { text: desc, options: { fontSize: 16, color: INK } }], { x: 9.35, y: y - 0.06, w: 3.4, h: 1.0 });
  });
  hline(s, 0.6, 6.22, 12.13, RULE, 0.75);
  txt(s, [{ text: "Scope  ", options: { bold: true, color: AMBER } },
    { text: "Amount consistency only. ", options: { bold: true } },
    { text: "accept does not mean a cheque is authentic: no signature, forgery or fraud detection." }],
  { x: 0.6, y: 6.32, w: 12.1, h: 0.4, fontSize: 17, color: INK });
  s.addNotes(`SPEAKER: Haseeb · about 40 s

Say: Every cheque carries the amount twice. The courtesy amount in figures, here 9453, and the legal amount in words. If they disagree, or one is illegible, a bank clerk has to look. Our goal is an automatic first pass: read both handwritten fields, convert each reading to a value with a strict grammar, and output one of three decisions.
- accept: the two recognised values are equal.
- flag: they differ, so a person checks.
- review: one of them cannot be parsed as a valid amount. The system never guesses a value and never uses one field to fill in the other.

Must disclose: accept only means two readings are equal. Two equal misreadings would also be accepted; the strict grammar is how we keep that rare. We do not detect fraud, verify signatures or authenticate cheques. The specimen is synthetic, from a public dataset; we used no real cheques or bank data.

Likely question: "Why not just use a bank's OCR?" Answer: the course asks us to start from the assigned paper and improve it; and we wanted to measure how far a general HTR model goes without training.
Transition: "The recogniser we start from is the assigned paper, LoGo-HTR."`);
}

// 3. Selected paper
pres.addSection({ title: "Background" });
{
  const s = newSlide("Background");
  marker(s, "02  ·  SELECTED PAPER");
  title(s, "LoGo-HTR: learning handwriting beyond labels");
  lede(s, "Mitra, Mondal & Jawahar, “Learning Beyond Labels”, WACV 2026 [1]: fewer labels via self-supervision");
  // paper zone
  rect(s, 0.6, 2.05, 8.2, 4.45, { fill: { color: HEX.white }, line: { color: BASE, width: 1, dashType: "dash" } });
  txt(s, "IN THE PAPER  ·  how the recogniser was trained (we do not repeat this)", { x: 0.8, y: 2.15, w: 7.8, h: 0.3,
    fontSize: 13, bold: true, color: SLATE, charSpacing: 1 });
  txt(s, "Stage 1: self-supervised pretraining, no labels", { x: 0.8, y: 2.55, w: 7.8, h: 0.3, fontSize: 15, bold: true, color: INK });
  node(s, 0.8, 3.0, 1.65, 1.15, "Unlabelled word images", "two augmented views", "ghost");
  arrowR(s, 2.5, 3.575, 0.35);
  node(s, 2.9, 3.0, 1.75, 1.15, "DenseNet encoder", "shared by both views", "ghost");
  arrowR(s, 4.7, 3.3, 0.35); arrowR(s, 4.7, 3.85, 0.35);
  node(s, 5.1, 2.95, 1.6, 0.6, "Local loss", null, "ghost");
  node(s, 5.1, 3.6, 1.6, 0.6, "Global loss", null, "ghost");
  txt(s, [{ text: "patch contrastive, 5×5 grid", options: { breakLine: true } }, { text: "Barlow Twins decorrelation" }],
    { x: 6.8, y: 3.03, w: 1.95, h: 1.1, fontSize: 13, color: SLATE, valign: "middle", paraSpaceAfter: 14 });
  const sub = { subscript: true };
  txt(s, [{ text: "L", options: { italic: true } }, { text: "LoGo", options: sub }, { text: " = 0.6 " }, { text: "L", options: { italic: true } },
    { text: "local", options: sub }, { text: " + 0.4 " }, { text: "L", options: { italic: true } }, { text: "global", options: sub }],
  { x: 0.8, y: 4.28, w: 7.8, h: 0.4, fontSize: 19, color: INK, align: "center" });
  hline(s, 0.8, 4.8, 7.8, RULE, 0.75);
  txt(s, "Stage 2: supervised recogniser", { x: 0.8, y: 4.9, w: 7.8, h: 0.3, fontSize: 15, bold: true, color: INK });
  node(s, 0.8, 5.3, 1.65, 1.0, "Labelled words", null, "ghost");
  arrowR(s, 2.5, 5.8, 0.35);
  node(s, 2.9, 5.3, 3.1, 1.0, "Pretrained encoder + CoMER decoder", "Transformer, coverage attention", "ghost");
  arrowR(s, 6.05, 5.8, 0.35);
  node(s, 6.45, 5.3, 2.15, 1.0, "Released checkpoint", "downstream recogniser", "plain");
  // ours
  arrowR(s, 8.62, 5.8, 0.6, TEAL, 2);
  rect(s, 9.25, 2.05, 3.48, 4.45, { fill: { color: TEAL, transparency: 90 }, line: { color: TEAL, width: 1.75 } });
  txt(s, "IN OUR WORK  ·  inference only", { x: 9.45, y: 2.15, w: 3.1, h: 0.3, fontSize: 13, bold: true, color: TEAL, charSpacing: 1 });
  txt(s, "6,385,537", { x: 9.45, y: 2.6, w: 3.1, h: 0.75, fontSize: 40, bold: true, color: FOREST });
  txt(s, "parameters in the released checkpoint, used frozen", { x: 9.45, y: 3.35, w: 3.1, h: 0.6, fontSize: 15, color: INK });
  txt(s, [
    { text: "Loaded strictly: 673/673 keys", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "No pretraining, fine-tuning, PEFT or LoRA", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "No architecture change", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "CPU, bidirectional beam search (beam 10)", options: { bullet: { indent: 14 } } }],
  { x: 9.45, y: 4.15, w: 3.15, h: 2.2, fontSize: 16, color: INK, paraSpaceAfter: 6 });
  tag(s, 0.6, 6.58, "schematic", "SCHEMATIC  ·  redrawn from the paper's description, simplified");
  s.addNotes(`SPEAKER: Haseeb · about 45 s

Say: Our assigned paper is LoGo-HTR from WACV 2026. Its contribution is about labels: handwriting labels are expensive, so they pretrain a DenseNet encoder on unlabelled word images with two objectives. A local loss compares matching patches of two augmented views, a contrastive loss over a 5×5 grid. A global loss, Barlow Twins, makes the whole-image embeddings invariant and decorrelated. The two are mixed 0.6 and 0.4. Then, in a second stage, they attach a CoMER Transformer decoder and train a recogniser with labels.

The dashed box is the paper. We did not run either training stage. We use only the released downstream checkpoint, 6,385,537 parameters, loaded strictly, frozen, on a CPU.

Must disclose: the upstream loader prints that parameters are "un-frozen (trainable)". That is only a flag set at load time; no optimiser is ever created and the weights are hash-checked.

Likely question: "Why not fine-tune it on cheques?" Answer: no labelled genuine cheque data were available, and the project's rule was no training; so we asked how far input-side adaptation alone can go.
Transition: "Here is that baseline as a pipeline."`);
}

// 4. Baseline pipeline
{
  const s = newSlide("Background");
  marker(s, "02  ·  BASELINE");
  title(s, "Baseline: the released pipeline, unchanged");
  lede(s, "One amount field at a time; our only addition at this stage is a strict amount grammar after the model.");
  const ys = 2.1, bh = 1.15, xs = [0.6, 3.05, 5.5, 8.15, 10.6], ws = [2.1, 2.1, 2.3, 2.1, 2.13];
  const heads = [["Input crop", "one amount field"], ["Upstream resize", "ScaleToLimitRange: h 16–256, w 16–1024 px"],
    ["LoGo-HTR, frozen", "DenseNet + CoMER, beam 10"], ["Raw text", "the model's best hypothesis"],
    ["Strict grammar", "figures or words → value or none"]];
  heads.forEach(([h, sub], i) => {
    node(s, xs[i], ys, ws[i], bh, h, sub, i === 2 ? "teal" : "plain");
    if (i < 4) arrowR(s, xs[i] + ws[i] + 0.04, ys + bh / 2, xs[i + 1] - xs[i] - ws[i] - 0.08);
  });
  // two recorded traces through the pipeline
  const rows = [["athn_9453_in", "94 × 23 px", "unchanged scale", "“cass”", "no value  →  review", RED, "synthetic"],
    ["athn_136075_in", "261 × 80 px", "unchanged scale", "“136075”", "136,075.00", TEAL, "genuine"]];
  rows.forEach(([im, size, , raw, val, col, kind], r) => {
    const y = 3.6 + r * 0.95;
    const [pw, ph] = px(im); const hh = 0.62, ww = Math.min(2.0, hh * pw / ph);
    img(s, im, xs[0] + (ws[0] - ww) / 2, y, ww, ww * ph / pw);
    txt(s, size, { x: xs[1], y: y + 0.12, w: ws[1], h: 0.4, fontSize: 16, color: INK, align: "center" });
    txt(s, "same weights", { x: xs[2], y: y + 0.12, w: ws[2], h: 0.4, fontSize: 16, color: SLATE, align: "center" });
    txt(s, raw, { x: xs[3], y: y + 0.08, w: ws[3], h: 0.45, fontSize: 20, bold: true, color: col, align: "center", fontFace: "Consolas" });
    txt(s, val, { x: xs[4], y: y + 0.1, w: ws[4], h: 0.45, fontSize: 18, bold: true, color: col, align: "center" });
    tag(s, xs[0], y + 0.66, kind, kind === "synthetic" ? "SYNTHETIC" : "GENUINE · CVL", 2.2);
  });
  tag(s, xs[1], 5.42, "recorded", "RECORDED OUTPUTS OF THE DEPLOYED BASELINE", 6);
  hline(s, 0.6, 5.85, 12.13, RULE, 0.75);
  txt(s, "Why start here", { x: 0.6, y: 5.98, w: 2.4, h: 0.4, fontSize: 18, bold: true, color: FOREST });
  txt(s, [
    { text: "Recent self-supervised recogniser, evaluated on in-the-wild handwriting (GNHK)", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "Released checkpoint runs on a CPU, so the whole system can be deployed and tested end to end", options: { bullet: { indent: 14 } } }],
  { x: 3.0, y: 5.98, w: 9.7, h: 0.85, fontSize: 16, color: INK, paraSpaceAfter: 4 });
  s.addNotes(`SPEAKER: Haseeb · about 35 s

Say: This is our baseline, exactly the upstream inference: the crop goes through the upstream resize rule, then the frozen recogniser with bidirectional beam search, and out comes raw text. Our one addition is a strict grammar that turns the text into a value or refuses. For example "Rs. 1,50,000/-" parses; "fivethousandonly" does not, because we never correct spelling or insert spaces.

The two rows are recorded outputs of the deployed baseline. A genuine CVL digit string, 80 pixels tall, is read perfectly. A synthetic cheque figure, 23 pixels tall, comes back as "cass", so there is no value and the cheque would go to review.

Why this starting point: it is the assigned paper, it is recent, it handles in-the-wild handwriting, and its checkpoint runs on a CPU, so we could build and deploy the whole system.
Must disclose: the baseline is the paper's pipeline unchanged (mode=baseline). The beam score is an uncalibrated log-probability; we never present it as a confidence.
Likely question: "Did you retrain or adapt the model in any way?" Answer: no. The checkpoint is frozen (673 of 673 keys load, 6,385,537 parameters); no PEFT, LoRA, fine-tuning or architecture change.
Transition: hand over to Ali: "Ali will show how we tested it."`);
}

// 5. Data and protocol
pres.addSection({ title: "Diagnosis" });
{
  const s = newSlide("Diagnosis");
  marker(s, "03  ·  DATA AND PROTOCOL");
  title(s, "Four evaluation sets, one locked test split");
  lede(s, "Everything was designed on dev; the test split was opened once, after the method was frozen.");
  const cols = [0.6, 1.35, 4.15, 7.0, 7.75];
  ["Set", "Example crop", "Content", "dev", "test"].forEach((h, i) =>
    txt(s, h, { x: cols[i], y: 2.0, w: i === 2 ? 2.8 : 2.6, h: 0.3, fontSize: 14, bold: true, color: SLATE,
      align: i >= 3 ? "right" : "left", ...(i >= 3 ? { w: 0.6 } : {}) }));
  hline(s, 0.6, 2.35, 7.75, INK, 1);
  const sets = [
    ["D1", ["ds_d1"], "GNHK words", "genuine, in the wild", "genuine", 80, 160],
    ["D4", ["ds_d4"], "CVL digit strings", "genuine, many writers", "genuine", 90, 210],
    ["D5", ["ds_d5_num", "ds_d5_words"], "GNHK numbers and amount words", "genuine; builds amount pairs", "genuine", 3, 69],
    ["D6", ["ds_d6_num", "ds_d6_words"], "Synthetic cheque fields", "font-rendered, not handwriting", "synthetic", 78, 182]];
  sets.forEach(([sid, ims, name, sub, kind, dv, ts], r) => {
    const y = 2.5 + r * 0.95;
    txt(s, sid, { x: cols[0], y: y + 0.12, w: 0.7, h: 0.4, fontSize: 20, bold: true, color: kind === "synthetic" ? AMBER : TEAL });
    let x = cols[1];
    ims.forEach((im) => {
      const [pw, ph] = px(im); let hh = 0.6, ww = hh * pw / ph;
      if (ww > (ims.length > 1 ? 1.2 : 2.6)) { ww = ims.length > 1 ? 1.2 : 2.6; hh = ww * ph / pw; }
      rect(s, x - 0.03, y + (0.66 - hh) / 2 - 0.03, ww + 0.06, hh + 0.06, { line: { color: RULE, width: 0.5 } });
      img(s, im, x, y + (0.66 - hh) / 2, ww, hh); x += ww + 0.15;
    });
    txt(s, [{ text: name, options: { bold: true, breakLine: true } }, { text: sub, options: { color: kind === "synthetic" ? AMBER : SLATE, fontSize: 14 } }],
      { x: cols[2], y: y + 0.02, w: 2.85, h: 0.7, fontSize: 16, color: INK });
    txt(s, String(dv), { x: cols[3], y: y + 0.12, w: 0.6, h: 0.4, fontSize: 18, color: SLATE, align: "right" });
    txt(s, String(ts), { x: cols[4], y: y + 0.12, w: 0.6, h: 0.4, fontSize: 18, bold: true, color: INK, align: "right" });
    hline(s, 0.6, y + 0.85, 7.75, RULE, 0.5);
  });
  tag(s, 0.6, 6.4, "genuine", "D1, D4, D5: GENUINE HANDWRITING", 3.6);
  tag(s, 4.3, 6.4, "synthetic", "D6: SYNTHETIC, FONT-RENDERED", 3.6);
  // right: split
  const rx = 8.95, rw = 3.78;
  txt(s, "872", { x: rx, y: 1.95, w: rw, h: 0.85, fontSize: 54, bold: true, color: FOREST });
  txt(s, [{ text: "validated entries", options: { breakLine: true } }, { text: "612 genuine  ·  260 synthetic" }],
    { x: rx, y: 2.8, w: rw, h: 0.6, fontSize: 15, color: SLATE });
  const dw = rw * 251 / 872;
  rect(s, rx, 3.5, dw, 0.5, { fill: { color: BASE } });
  rect(s, rx + dw, 3.5, rw - dw, 0.5, { fill: { color: FOREST } });
  txt(s, "dev 251", { x: rx, y: 3.5, w: dw, h: 0.5, fontSize: 15, bold: true, color: INK, align: "center", valign: "middle" });
  txt(s, "locked test 621", { x: rx + dw, y: 3.5, w: rw - dw, h: 0.5, fontSize: 15, bold: true, color: WHITE, align: "center", valign: "middle" });
  const steps = [["1", "Diagnose and select on dev only"], ["2", "Freeze the rule (commit f836129)"],
    ["3", "Run both methods once on test"]];
  steps.forEach(([n, t], i) => {
    const y = 4.25 + i * 0.6;
    txt(s, n, { x: rx, y, w: 0.35, h: 0.4, fontSize: 20, bold: true, color: TEAL });
    txt(s, t, { x: rx + 0.4, y: y + 0.02, w: rw - 0.4, h: 0.55, fontSize: 16, color: INK });
  });
  txt(s, "Split by source group (GNHK page, CVL writer, cheque). 603 test entries are scored; 18 blank synthetic fields are reported, not scored.",
    { x: rx, y: 6.0, w: rw, h: 0.85, fontSize: 13, color: SLATE });
  s.addNotes(`SPEAKER: Ali · about 40 s

Say: We evaluate on four sets. D1 is GNHK, genuine English words written in the wild. D4 is CVL, genuine digit strings from many writers. D5 is GNHK numbers and amount words, which we also use to build genuine amount pairs, like this "10" and "Ten". D6 is synthetic: amount fields cut from a public synthetic cheque dataset, rendered with handwriting-style fonts. It is not handwriting, and we label it synthetic everywhere.

In total 872 validated entries, 612 genuine and 260 synthetic, split by source group into 251 development and 621 locked test entries before any experiment. We diagnosed and selected the method only on dev, froze the configuration in a commit, and ran the locked test exactly once.

Must disclose: there are no genuine handwritten cheques in our data; public genuine cheque sets were unavailable or restricted. CVL has only ten distinct strings. Synthetic templates are shared across splits.
Likely question: "Is D6 realistic?" Answer: it is a stress case for small, font-rendered cheque text; we never claim it represents real handwriting.
Transition: "On dev, where does the baseline fail?"`);
}

// 6. Failure analysis
{
  const s = newSlide("Diagnosis");
  marker(s, "03  ·  FAILURE ANALYSIS");
  title(s, "Small text is the dominant failure");
  lede(s, "Clean dev inputs: error rises steeply when the text the model sees is small.");
  const bins = META.height_bins, order = ["<32", "32-63", "64-127", ">=128"];
  s.addChart(pres.charts.BAR, [{ name: "CER", labels: ["< 32 px", "32–63 px", "64–127 px", "≥ 128 px"],
    values: order.map((k) => bins[k].cer) }], {
    x: 0.5, y: 1.95, w: 6.9, h: 4.05, barDir: "col", chartColors: [HEX.red, HEX.amber, HEX.teal, HEX.slate],
    barGapWidthPct: 55, showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 18, dataLabelColor: HEX.ink,
    dataLabelFormatCode: "0.00", dataLabelFontBold: true, valAxisMinVal: 0, valAxisMaxVal: 1, valAxisMajorUnit: 0.25,
    valAxisLabelFormatCode: "0.00", catAxisLabelFontSize: 16, valAxisLabelFontSize: 14, showValAxisTitle: true,
    valAxisTitle: "CER (clean dev)", valAxisTitleFontSize: 15, valAxisTitleColor: HEX.slate, showCatAxisTitle: true,
    catAxisTitle: "height of the crop after the upstream resize", catAxisTitleFontSize: 15, catAxisTitleColor: HEX.slate,
    showLegend: false, ...chartQuiet, objectName: "chart_height_cer" });
  txt(s, `n = ${order.map((k) => bins[k].n).join(" / ")} inputs  ·  ≥ 128 px are all GNHK words (very large crops)`,
    { x: 0.6, y: 6.05, w: 6.8, h: 0.3, fontSize: 13, color: SLATE });
  tag(s, 0.6, 6.42, "result", "M6 DEV DIAGNOSIS  ·  245 CLEAN INPUTS", 5);
  // right: three causes with genuine evidence
  const rx = 7.85, rw = 4.88;
  txt(s, [{ text: "1  Small text", options: { bold: true, color: RED, breakLine: true } },
    { text: "Synthetic figures carry text about 14 px tall; genuine GNHK and CVL text sits near 45 px. Synthetic dev fields: 0/72 exact.", options: { fontSize: 16 } }],
  { x: rx, y: 1.95, w: rw, h: 1.15, fontSize: 19, color: INK });
  hline(s, rx, 3.18, rw);
  txt(s, [{ text: "2  Multi-word lines", options: { bold: true, color: AMBER } }], { x: rx, y: 3.28, w: rw, h: 0.35, fontSize: 19 });
  img(s, "m6_syn_words_clean", rx, 3.68, rw);
  txt(s, [{ text: "read as ", options: {} }, { text: "“comansinsuratimen”", options: { bold: true, color: RED, fontFace: "Consolas" } },
    { text: "  ·  all 37 dev lines failed", options: {} }], { x: rx, y: 4.17, w: rw, h: 0.3, fontSize: 14, color: SLATE });
  hline(s, rx, 4.6, rw);
  txt(s, [{ text: "3  Severe degradation", options: { bold: true, color: SLATE } }], { x: rx, y: 4.7, w: rw, h: 0.35, fontSize: 19 });
  const hw = (rw - 0.15) / 2;
  img(s, "m6_cvl_clean", rx, 5.12, hw); img(s, "m6_cvl_contrast", rx + hw + 0.15, 5.12, hw);
  txt(s, [{ text: "clean: ", options: {} }, { text: "608251", options: { bold: true, fontFace: "Consolas" } },
    { text: "    severe contrast: ", options: {} }, { text: "ocergents", options: { bold: true, color: RED, fontFace: "Consolas" } }],
  { x: rx, y: 5.6, w: rw, h: 0.3, fontSize: 14, color: SLATE });
  txt(s, "ground truth 609251; mild corruption levels had little effect", { x: rx, y: 5.9, w: rw, h: 0.3, fontSize: 13, color: SLATE });
  tag(s, rx, 6.42, "genuine", "CROPS FROM THE FROZEN M6 FIGURES", rw);
  s.addNotes(`SPEAKER: Ali · about 45 s

Say: Before changing anything we ran a systematic failure analysis on dev: the clean inputs, 3,675 paired stress variants, and 302 diagnostic inputs. The clearest signal is scale. Bin the clean inputs by the height of the crop after the upstream resize: under 32 pixels the character error rate is 0.89; between 64 and 127 pixels it is 0.22. The synthetic cheque figures sit around 14 px of text height, while the genuine GNHK and CVL text the model reads well is around 45 px. All 72 synthetic dev fields failed.

Two other causes on the right, both real examples from the M6 figures. Multi-word lines: the model is word-level, so a whole written amount comes back as one invented word; all 37 multi-word dev lines failed. And degradation: only severe levels hurt, contrast the most; here a genuine CVL string becomes "ocergents".

Must disclose: the ≥128 px bin is only GNHK words, so it mixes size with that dataset (very large crops get worse again). Rule-line removal did not help.
Likely question: "Why is the largest bin worse than 64–127 px?" Answer: all 31 inputs there are very large GNHK word crops, a different population; height explains the small-text failure, not every error.
Transition: "So why not simply enlarge everything?"`);
}

// 7. Uniform scaling
{
  const s = newSlide("Diagnosis");
  marker(s, "03  ·  WHY NOT SIMPLY UPSCALE?");
  title(s, "A fixed enlargement cannot serve both groups");
  lede(s, "Same 8 dev crops per set, enlarged before the unchanged model: exact readings out of 8.");
  s.addChart(pres.charts.BAR, [
    { name: "original", labels: ["GNHK words (genuine)", "CVL digits (genuine)", "Synthetic figures"], values: [4, 4, 0] },
    { name: "2× enlarged", labels: ["GNHK words (genuine)", "CVL digits (genuine)", "Synthetic figures"], values: [3, 1, 1] },
    { name: "4× enlarged", labels: ["GNHK words (genuine)", "CVL digits (genuine)", "Synthetic figures"], values: [3, 0, 5] }], {
    x: 0.5, y: 1.95, w: 7.7, h: 4.45, barDir: "col", barGrouping: "clustered", chartColors: [HEX.base, "6E8F86", HEX.forest],
    barGapWidthPct: 70, showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 18, dataLabelFontBold: true,
    dataLabelColor: HEX.ink, valAxisMinVal: 0, valAxisMaxVal: 8, valAxisMajorUnit: 2, catAxisLabelFontSize: 16,
    valAxisLabelFontSize: 14, showValAxisTitle: true, valAxisTitle: "exact readings (of 8)", valAxisTitleFontSize: 15,
    valAxisTitleColor: HEX.slate, showLegend: true, legendPos: "t", legendFontSize: 15, legendColor: HEX.ink, ...chartQuiet,
    objectName: "chart_uniform_scaling" });
  tag(s, 0.6, 6.45, "result", "M6 DIAGNOSTIC DX-B  ·  DEV ONLY  ·  n = 8 PER SET", 6);
  const rx = 8.6, rw = 4.13;
  txt(s, [{ text: "0/8 → 5/8", options: { bold: true, fontSize: 34, color: TEAL, breakLine: true } },
    { text: "synthetic figures at 4×", options: { fontSize: 17, color: INK } }], { x: rx, y: 2.0, w: rw, h: 1.1 });
  txt(s, [{ text: "4/8 → 1/8 → 0/8", options: { bold: true, fontSize: 34, color: RED, breakLine: true } },
    { text: "genuine CVL digits at 2× and 4×", options: { fontSize: 17, color: INK } }], { x: rx, y: 3.3, w: rw, h: 1.1 });
  hline(s, rx, 4.65, rw, RULE, 1);
  txt(s, [{ text: "So the scale must be decided per crop, from the image itself, without labels.", options: { bold: true, color: FOREST } }],
    { x: rx, y: 4.8, w: rw, h: 1.0, fontSize: 20 });
  txt(s, "On all 251 dev entries, uniform 2× also failed the genuine guardrails (slide 12).", { x: rx, y: 5.85, w: rw, h: 0.6, fontSize: 14, color: SLATE });
  s.addNotes(`SPEAKER: Ali · about 35 s

Say: The obvious fix is to enlarge the input. We tested that on eight dev crops per set. Enlarging the synthetic figures four times recovers five of eight. But the same enlargement destroys genuine CVL digits: four of eight correct originally, one of eight at 2×, zero at 4×. GNHK words also get slightly worse. The genuine crops were already at the size the model likes, about 70 to 80 pixels after the resize; enlarging pushes them out of it.

So a single global resize helps one group and hurts the other. The correction has to be decided per crop, from the image itself, and without labels or dataset names. That is exactly what our method does.

Must disclose: these are eight crops per cell, a diagnostic, not a significance test. The full-dev ablation on slide 12 confirms it: uniform 2× failed the genuine guardrails.
Likely question: "Why not just choose 4×?" Answer: on this 8-crop probe, 4× takes CVL from 4/8 to 0/8. It is a small diagnostic, not evaluation evidence, but it shows one fixed factor cannot suit both kinds of input.
Transition: "Here is the method, ATHN."`);
}

// 8. ATHN
pres.addSection({ title: "Method" });
{
  const s = newSlide("Method");
  marker(s, "04  ·  OUR CONTRIBUTION");
  title(s, "ATHN: adaptive text-height normalisation");
  lede(s, "Estimate how tall the handwriting is, then rescale the crop only when that height is outside a band.");
  // estimator strip
  txt(s, "Estimate the text height ĥ, without labels", { x: 0.6, y: 1.95, w: 8, h: 0.35, fontSize: 17, bold: true, color: FOREST });
  const steps = [["Otsu", "binarise the crop"], ["Remove rules", "strokes ≥ ½ crop width or height"],
    ["Components", "keep character-like 8-connected ink"], ["ĥ = 80th pct", "of component heights"]];
  const sw = 2.82, sg = 0.27;
  steps.forEach(([h, sub], i) => {
    const x = 0.6 + i * (sw + sg);
    node(s, x, 2.4, sw, 0.95, `${i + 1}  ${h}`, sub, i === 3 ? "teal" : "plain");
    if (i < 3) arrowR(s, x + sw + 0.03, 2.875, sg - 0.06);
  });
  // decision axis: 0..108 px
  const ax0 = 0.9, ax1 = 8.75, vmax = 108, X = (v) => ax0 + (ax1 - ax0) * v / vmax, yb = 4.72, bh = 0.55;
  txt(s, "Decide the scale s", { x: 0.6, y: 3.55, w: 8, h: 0.35, fontSize: 17, bold: true, color: FOREST });
  rect(s, X(0), yb, X(24) - X(0), bh, { fill: { color: TEAL, transparency: 78 } });
  rect(s, X(24), yb, X(72) - X(24), bh, { fill: { color: BASE, transparency: 72 } });
  rect(s, X(72), yb, X(vmax) - X(72), bh, { fill: { color: AMBER, transparency: 78 } });
  txt(s, "enlarge toward 48", { x: X(0), y: yb, w: X(24) - X(0), h: bh, fontSize: 14, bold: true, color: FOREST, align: "center", valign: "middle" });
  txt(s, "keep unchanged", { x: X(24), y: yb, w: X(48) - X(24), h: bh, fontSize: 15, bold: true, color: INK, align: "center", valign: "middle" });
  txt(s, "24–72 px", { x: X(48), y: yb, w: X(72) - X(48), h: bh, fontSize: 15, bold: true, color: INK, align: "center", valign: "middle" });
  txt(s, "reduce toward 48", { x: X(72), y: yb, w: X(vmax) - X(72), h: bh, fontSize: 14, bold: true, color: AMBER, align: "center", valign: "middle" });
  vline(s, X(48), yb - 0.08, bh + 0.16, FOREST, 2, { dashType: "dash" });
  hline(s, X(0), yb + bh, X(vmax) - X(0), INK, 1);
  [0, 24, 48, 72, 96].forEach((v) => {
    vline(s, X(v), yb + bh, 0.08, INK, 1);
    txt(s, `${v}`, { x: X(v) - 0.3, y: yb + bh + 0.1, w: 0.6, h: 0.28, fontSize: 14, color: INK, align: "center" });
  });
  txt(s, "estimated text height ĥ (px)  ·  dashed line: target 48 px", { x: X(0), y: yb + bh + 0.36, w: 7.5, h: 0.28, fontSize: 13, color: SLATE });
  // examples above the axis (frozen ATHN on the demo crops)
  const ex = [["athn_9453", "9453 (synthetic)", "×", TEAL], ["athn_136075", "136075 (genuine)", "=", INK], ["athn_120398", "120398 (genuine)", "×", AMBER]];
  ex.forEach(([k, lab, , col], i) => {
    const m = META[k], v = m.estimated_text_height, x = X(v);
    s.addShape(pres.shapes.OVAL, { x: x - 0.08, y: yb - 0.08, w: 0.16, h: 0.16, fill: { color: col }, line: { color: WHITE, width: 1 }, objectName: id("dot") });
    const res = m.applied ? `ĥ ${Math.round(v)} px → ×${m.scale.toFixed(2)}` : `ĥ ${Math.round(v)} px → unchanged`;
    txt(s, [{ text: lab, options: { bold: true, breakLine: true } }, { text: res }], { x: i === 0 ? x - 0.25 : x - 1.0, y: yb - 0.66,
      w: 2.0, h: 0.52, fontSize: 13, color: col, align: i === 0 ? "left" : "center" });
  });
  // formula
  const fx = 9.45, fw = 3.28;
  rect(s, fx, 3.62, fw, 2.25, { fill: { color: HEX.white }, line: { color: RULE, width: 1 } });
  txt(s, [{ text: "s = 1", options: { bold: true, breakLine: true } }, { text: "if 24 ≤ ĥ ≤ 72", options: { color: SLATE, fontSize: 16, breakLine: true } },
    { text: "s = clip(48 / ĥ, 0.5, 4.0)", options: { bold: true, breakLine: true } }, { text: "otherwise", options: { color: SLATE, fontSize: 16 } }],
  { x: fx + 0.2, y: 3.72, w: fw - 0.3, h: 1.4, fontSize: 19, color: INK, paraSpaceAfter: 2 });
  txt(s, "then capped by the upstream limits (h ≤ 256, w ≤ 1024, sides ≥ 16 px)", { x: fx + 0.2, y: 5.2, w: fw - 0.3, h: 0.6, fontSize: 13, color: SLATE });
  // guarantees
  hline(s, 0.6, 6.05, 12.13, RULE, 0.75);
  const g = ["No training", "No architecture change", "No weight updates", "1.3 ms median per crop"];
  g.forEach((t, i) => {
    txt(s, t, { x: 0.6 + i * 3.03, y: 6.15, w: 2.95, h: 0.45, fontSize: 20, bold: true, color: i < 3 ? FOREST : SLATE, align: "center" });
    if (i) vline(s, 0.6 + i * 3.03, 6.18, 0.4, RULE, 1);
  });
  tag(s, 0.6, 6.62, "schematic", "SCHEMATIC  ·  example heights and scales computed by the frozen ATHN code on the demo crops", 9);
  s.addNotes(`SPEAKER: Ali · about 50 s

Say: ATHN, adaptive text-height normalisation, is our contribution. It has two parts.
First it estimates how tall the handwriting is, with no labels: Otsu binarisation, remove long straight strokes such as printed rules, keep the ink components that are shaped like characters, and take the 80th percentile of their heights.
Then it decides: if the estimate is between 24 and 72 pixels, the crop is left exactly as it is. Below 24 it is enlarged toward a target of 48; above 72 it is reduced toward 48. The scale is clipped to 0.5–4×, and the upstream size limits still apply.

The dots are real: the frozen ATHN code on our demo crops. The synthetic 9453 is estimated at 15 px and enlarged 3.12×; the genuine 136075 is inside the band and is not touched; a large genuine string at 76 px is reduced to 0.63×.

Must stress: this is preprocessing, not fine-tuning. No training, no layers added, no weights changed, no PEFT or LoRA. Only the pixels given to the frozen model change, and baseline mode is the identity. Its median cost is 1.3 ms per crop. The band and target were selected on dev only (slide 12).
Likely question: "Why 80th percentile?" Answer: it is robust to small specks and to a few tall strokes; the band values were compared on dev under a protocol hashed before any run.
Transition: hand over to Abdullah: "What does that look like on real inputs?"`);
}

// 9. Before / after
{
  const s = newSlide("Method");
  marker(s, "04  ·  BASELINE VS ATHN");
  title(s, "Same frozen model, different input scale");
  lede(s, "All crops drawn at one shared scale, so the size change you see is the change the model sees.");
  const k = 0.0095, cx = [0.6, 2.55, 5.85, 6.95, 10.4], y0 = 2.0;
  ["Case", "Input crop", "ATHN", "What the model receives", "Recorded readings"].forEach((h, i) =>
    txt(s, h, { x: cx[i], y: y0, w: i === 3 ? 3.2 : 2.6, h: 0.3, fontSize: 14, bold: true, color: SLATE }));
  hline(s, 0.6, y0 + 0.36, 12.13, INK, 1);
  const rows = [["9453", "synthetic", "“cass”  no value", "“9453”  9,453.00", false, true],
    ["5659", "synthetic", "“can”  no value", "“5659”  5,659.00", false, true],
    ["136075", "genuine", "“136075”  correct", "“136075”  correct", true, true],
    ["120398", "genuine", "“100398”  wrong", "“20998”  wrong", false, false]];
  let y = y0 + 0.5;
  rows.forEach(([key, kind, b, p, bok, pok]) => {
    const m = META[`athn_${key}`];
    const iw = m.in_px[0] * k, ih = m.in_px[1] * k, ow = m.out_px[0] * k, oh = m.out_px[1] * k, rh = Math.max(ih, oh, 0.62);
    txt(s, [{ text: key, options: { bold: true, fontSize: 18, color: INK, breakLine: true } },
      { text: kind, options: { fontSize: 13, bold: true, color: kind === "synthetic" ? AMBER : TEAL } }],
    { x: cx[0], y: y + rh / 2 - 0.3, w: 1.9, h: 0.6 });
    img(s, `athn_${key}_in`, cx[1], y + (rh - ih) / 2, iw, ih);
    txt(s, m.applied ? `×${m.scale.toFixed(2)}` : "unchanged", { x: cx[2] - 0.1, y: y + rh / 2 - 0.36, w: 1.1, h: 0.3,
      fontSize: 15, bold: true, color: m.applied ? TEAL : SLATE, align: "center" });
    arrowR(s, cx[2], y + rh / 2, 0.85, m.applied ? TEAL : BASE, 1.75);
    img(s, `athn_${key}_out`, cx[3], y + (rh - oh) / 2, ow, oh);
    txt(s, [{ text: "Baseline  ", options: { color: SLATE, fontSize: 13 } }, { text: b, options: { bold: true, color: bok ? TEAL : RED, breakLine: true } },
      { text: "ATHN  ", options: { color: SLATE, fontSize: 13 } }, { text: p, options: { bold: true, color: pok ? TEAL : RED } }],
    { x: cx[4], y: y + rh / 2 - 0.33, w: 2.6, h: 0.66, fontSize: 15 });
    y += rh + 0.14;
    hline(s, 0.6, y - 0.08, 12.13, RULE, 0.5);
  });
  tag(s, 0.6, 6.6, "recorded", "RECORDED OUTPUTS OF THE DEPLOYED SYSTEM  ·  SELECTED DEMO CASES, NOT EVALUATION EVIDENCE", 9.5);
  s.addNotes(`SPEAKER: Abdullah · about 30 s

Say: Here are four inputs, drawn at one shared scale. The synthetic 9453 is 23 pixels tall; ATHN enlarges it 3.12 times. The baseline read "cass", which is not an amount; with ATHN the same frozen model reads 9453. The 5659 crop behaves the same way. A genuine CVL string already inside the band is not touched, and both methods read it correctly. And an honest failure: a large genuine string is reduced 0.63 times, and both methods misread it; ATHN is not better everywhere.

Must disclose: these are selected demonstration cases, chosen after seeing results, with outputs recorded from the deployed system (30 Nov and 6 Dec). They illustrate behaviour; the evidence is the locked test on the next slide. We will run the first and the 9453 case live in the demo.
Likely question: "Why show a failure (120398)?" Answer: to be honest about limits. ATHN shrinks it to 0.63× and both readings are wrong; rescaling does not fix wrong characters.
Transition: "So what happened on the locked test?"`);
}

// 10. Main results
pres.addSection({ title: "Results" });
{
  const s = newSlide("Results");
  marker(s, "05  ·  LOCKED TEST, RUN ONCE");
  title(s, "Locked test: synthetic figures 0/77 → 17/77");
  lede(s, "Subset: synthetic (font-rendered) numeric amount fields, n = 77. Metric: exact amount value.");
  txt(s, [{ text: "0 → 17", options: { bold: true, fontSize: 80, color: FOREST } }, { text: "  of 77", options: { fontSize: 30, color: SLATE } }],
    { x: 0.6, y: 1.95, w: 6.3, h: 1.35, valign: "middle" });
  txt(s, "exact values  ·  0% → 22.08% of this subset only", { x: 0.6, y: 3.3, w: 6.3, h: 0.4, fontSize: 18, color: INK });
  const stats = [["17 improved, 0 regressed", "exact McNemar test, p = 1.53 × 10⁻⁵"],
    ["CER 1.0135 → 0.5993", "ΔCER −0.414, 95% CI [−0.534, −0.296]"],
    ["Parseable 5 → 49 of 77", "outputs that form a valid amount"]];
  stats.forEach(([h, sub], i) => {
    const y = 3.95 + i * 0.78;
    hline(s, 0.6, y - 0.08, 6.2, RULE, 0.75);
    txt(s, [{ text: h, options: { bold: true, fontSize: 20, color: INK, breakLine: true } }, { text: sub, options: { fontSize: 15, color: SLATE } }],
      { x: 0.6, y, w: 6.2, h: 0.72 });
  });
  s.addChart(pres.charts.BAR, [{ name: "exact values", labels: ["ATHN", "Baseline"], values: [17, 0] }], {
    x: 7.2, y: 1.95, w: 5.55, h: 2.35, barDir: "bar", chartColors: [HEX.teal, HEX.base], barGapWidthPct: 45, showValue: true,
    dataLabelPosition: "outEnd", dataLabelFormatCode: '0" / 77"', dataLabelFontSize: 18, dataLabelFontBold: true,
    dataLabelColor: HEX.ink, valAxisMinVal: 0, valAxisMaxVal: 77, valAxisMajorUnit: 11, catAxisLabelFontSize: 17,
    valAxisLabelFontSize: 13, showTitle: true, title: "Exact values (axis 0 to 77)",
    titleFontSize: 16, titleColor: HEX.ink, showLegend: false, ...chartQuiet, objectName: "chart_exact_77" });
  s.addChart(pres.charts.BAR, [{ name: "CER", labels: ["ATHN", "Baseline"], values: [0.5993, 1.0135] }], {
    x: 7.2, y: 4.35, w: 5.55, h: 2.2, barDir: "bar", chartColors: [HEX.teal, HEX.base], barGapWidthPct: 45, showValue: true,
    dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0000", dataLabelFontSize: 18, dataLabelFontBold: true,
    dataLabelColor: HEX.ink, valAxisMinVal: 0, valAxisMaxVal: 1.2, valAxisMajorUnit: 0.2, valAxisLabelFormatCode: "0.0",
    catAxisLabelFontSize: 17, valAxisLabelFontSize: 13, showTitle: true,
    title: "Character error rate (lower is better)", titleFontSize: 16, titleColor: HEX.ink, showLegend: false,
    ...chartQuiet, objectName: "chart_cer_77" });
  rect(s, 0.6, 6.2, 0.06, 0.62, { fill: { color: AMBER } });
  txt(s, "Not an overall recognition gain: synthetic written amounts stay at 0/87 for both methods.",
    { x: 0.8, y: 6.2, w: 6.3, h: 0.62, fontSize: 15, bold: true, color: AMBER, valign: "middle" });
  s.addNotes(`SPEAKER: Abdullah · about 45 s

Say: Both methods were run once on the same 621 locked test entries, with nothing tuned afterwards. On the subset ATHN was designed for, synthetic numeric amount fields, exact values went from 0 of 77 to 17 of 77. Seventeen items improved and none regressed; the exact McNemar test gives p = 1.53 × 10⁻⁵. The character error rate fell from 1.0135 to 0.5993; CER can exceed one because insertions count. The 95% cluster-bootstrap interval of the change, −0.534 to −0.296, excludes zero. Outputs that parse as an amount rose from 5 to 49.

Must disclose: this is 22 percentage points on this synthetic numeric subset only, not overall recognition. The synthetic written amounts stay at 0 of 87 for both methods. p-values are descriptive; there is no multiplicity correction.
Likely question: "17 of 77 is still low; why?" Answer: many remaining errors are wrong characters that rescaling cannot fix; ATHN removes the scale failure, not every error.
Transition: "What about genuine handwriting, and what does it cost?"`);
}

// 11. Genuine handwriting and trade-offs
{
  const s = newSlide("Results");
  marker(s, "05  ·  GENUINE HANDWRITING AND TRADE-OFFS");
  title(s, "Genuine handwriting and the cost of ATHN");
  lede(s, "Paired change in CER per subset (ATHN − baseline), 95% cluster-bootstrap interval. Left of zero = better.");
  const rows = [["GNHK words (160)", -0.044, -0.095, 0.005, "11 / 6 · p 0.332", INK],
    ["CVL digits (210)", 0.002, -0.003, 0.009, "2 / 2 · p 1.0", INK],
    ["GNHK numbers (43)", -0.059, -0.160, 0.035, "4 / 1 · p 0.375", INK],
    ["GNHK amount words (26)", -0.021, -0.109, 0.132, "2 / 1 · p 1.0", INK],
    ["All genuine (439)", -0.015, -0.036, 0.002, "19 / 10 · p 0.136", FOREST],
    ["Synthetic numeric (77)", -0.414, -0.534, -0.296, "17 / 0 · p 1.5e-5", TEAL]];
  const lo = -0.6, hi = 0.15, px0 = 3.2, px1 = 5.75, X = (v) => px0 + (px1 - px0) * (v - lo) / (hi - lo), top = 2.3, step = 0.5;
  txt(s, "improved / regressed", { x: 5.85, y: 1.98, w: 1.8, h: 0.3, fontSize: 13, color: SLATE });
  vline(s, X(0), top - 0.15, step * rows.length + 0.05, INK, 1);
  rows.forEach(([lab, est, l, h, right, col], i) => {
    const y = top + i * step + (i === 5 ? 0.12 : 0), bold = i >= 4;
    if (i === 5) hline(s, 0.6, y - 0.12, 7.05, RULE, 0.75, { dashType: "dash" });
    txt(s, lab, { x: 0.6, y: y - 0.02, w: 2.55, h: 0.35, fontSize: 15, bold, color: col });
    hline(s, X(l), y + 0.16, X(h) - X(l), col, 2.25);
    rect(s, X(est) - 0.07, y + 0.09, 0.14, 0.14, { fill: { color: col } });
    txt(s, right, { x: 5.85, y: y - 0.02, w: 1.85, h: 0.35, fontSize: 14, bold, color: col });
  });
  const ay = top + step * rows.length + 0.2;
  hline(s, px0, ay, px1 - px0, SLATE, 0.75);
  [-0.6, -0.4, -0.2, 0, 0.1].forEach((v) => {
    vline(s, X(v), ay, 0.07, SLATE, 0.75);
    txt(s, v === 0 ? "0" : (v > 0 ? `+${v}` : `${v}`).replace("-", "−"), { x: X(v) - 0.3, y: ay + 0.08, w: 0.6, h: 0.26, fontSize: 13, color: SLATE, align: "center" });
  });
  txt(s, "ΔCER", { x: px0, y: ay + 0.32, w: px1 - px0, h: 0.26, fontSize: 13, color: SLATE, align: "center" });
  txt(s, [{ text: "Every genuine interval includes zero. ", options: { bold: true } },
    { text: "p = 0.136 is not significant, and that does not show the two methods are equivalent." }],
  { x: 0.6, y: 6.08, w: 7.05, h: 0.55, fontSize: 15, color: INK });
  // right: decisions and runtime
  const rx = 8.05, rw = 4.68;
  vline(s, 7.82, 1.98, 4.7, RULE, 0.75);
  txt(s, "52 genuine constructed amount pairs", { x: rx, y: 1.98, w: rw, h: 0.32, fontSize: 16, bold: true, color: FOREST });
  s.addChart(pres.charts.BAR, [
    { name: "accept", labels: ["Baseline", "ATHN"], values: [11, 12] },
    { name: "flag", labels: ["Baseline", "ATHN"], values: [13, 15] },
    { name: "review", labels: ["Baseline", "ATHN"], values: [28, 25] }], {
    x: rx - 0.1, y: 2.3, w: rw + 0.1, h: 1.75, barDir: "bar", barGrouping: "stacked", chartColors: [HEX.teal, HEX.red, HEX.amber],
    barGapWidthPct: 35, showValue: true, dataLabelPosition: "ctr", dataLabelFontSize: 15, dataLabelFontBold: true,
    dataLabelColor: HEX.white, valAxisMinVal: 0, valAxisMaxVal: 52, valAxisHidden: true, catAxisLabelFontSize: 15,
    catAxisOrientation: "maxMin", showLegend: true, legendPos: "t", legendFontSize: 13, legendColor: HEX.ink,
    ...chartQuiet, valGridLine: { style: "none" }, objectName: "chart_pairs" });
  txt(s, [{ text: "Decision coverage 46.15% → 51.92%", options: { bold: true, fontSize: 18, color: INK, breakLine: true } },
    { text: "24 → 27 automatic decisions; no incorrect acceptance under either method (not proof of safety)", options: { fontSize: 14, color: SLATE } }],
  { x: rx, y: 4.1, w: rw, h: 0.95 });
  hline(s, rx, 5.12, rw, RULE, 0.75);
  txt(s, "Runtime per input, CPU", { x: rx, y: 5.2, w: rw, h: 0.32, fontSize: 16, bold: true, color: FOREST });
  txt(s, [{ text: "median 0.251 → 0.294 s   ·   p95 1.04 → 19.0 s", options: { bold: true, breakLine: true } },
    { text: "5 of 621 inputs took over 120 s (max 419 s): enlarged long written lines", options: { color: AMBER, fontSize: 14 } }],
  { x: rx, y: 5.55, w: rw, h: 0.95, fontSize: 16, color: INK });
  tag(s, 0.6, 6.62, "result", "M8 LOCKED TEST  ·  621 ENTRIES  ·  CLUSTER BOOTSTRAP, 10,000 RESAMPLES", 9);
  s.addNotes(`SPEAKER: Abdullah · about 45 s

Say: On genuine handwriting the picture is different, and we report it as it is. Each line is the paired CER change with its 95% cluster-bootstrap interval; left of zero is better. GNHK words move slightly in ATHN's favour, CVL digits are essentially unchanged, and the small D5 sets are wide. Over all 439 genuine items: 19 exact improvements, 10 regressions, p = 0.136. Not significant. That means no measurable harm, and possibly a small gain, but we do not claim an improvement, and non-significance is not proof the methods are equivalent. The synthetic numeric row is shown for scale.

On 52 genuine constructed pairs, automatic decisions rose from 24 to 27, coverage 46.15% to 51.92%, with no incorrect acceptance under either method. That is 52 pairs; it does not prove the system is safe in general. Over all 198 labelled pairs the decision change is not significant (6 vs 2, p = 0.289).

The cost: the median latency barely moves, 0.25 to 0.29 s, but the tail grows: p95 19 s, and five inputs took over 120 s, up to 419 s. They are enlarged long written lines where the decoder produces long hallucinated sequences.
Likely question: "How would you fix the tail?" Answer: apply ATHN only to figures fields; that is a new method and would need fresh dev selection.
Transition: "How did we choose this configuration, and what did we reject?"`);
}

// 12. Ablations and reliability
{
  const s = newSlide("Results");
  marker(s, "05  ·  ABLATIONS AND RELIABILITY");
  title(s, "What we kept, and what we rejected");
  txt(s, "Selection on dev  ·  protocol hashed before any run", { x: 0.6, y: 1.45, w: 6.4, h: 0.35, fontSize: 17, bold: true, color: FOREST });
  const hdr = { bold: true, color: SLATE, fontSize: 14 };
  const cell = (t, o = {}) => ({ text: t, options: { fontSize: 15, color: INK, valign: "middle", ...o } });
  const sel = { bold: true, color: FOREST, fill: { color: "E3EEEA" } };
  const tbl = [
    [{ text: "Configuration", options: hdr }, { text: "Synthetic figures (of 35)", options: { ...hdr, align: "center" } }, { text: "Genuine guardrails", options: hdr }],
    [cell("Baseline"), cell("0", { align: "center" }), cell("reference", { color: SLATE })],
    [cell("Uniform 2× (ablation)"), cell("7", { align: "center" }), cell("fail: GNHK 34→27, CVL 38→19", { color: RED })],
    [cell("ATHN 24–72, target 48", sel), cell("18", { ...sel, align: "center" }), cell("pass  ·  selected", sel)],
    [cell("Band 32–64, target 48"), cell("18", { align: "center" }), cell("fail (CVL)", { color: RED })],
    [cell("Band 20–90, target 40"), cell("14", { align: "center" }), cell("pass, fewer values", { color: SLATE })],
    [cell("Enlarge only (ablation)"), cell("18", { align: "center" }), cell("pass, not selectable", { color: SLATE })],
    [cell("Word segmentation"), cell("1 of 37 lines", { align: "center" }), cell("rejected", { color: RED })]];
  s.addTable(tbl, { x: 0.6, y: 1.9, w: 6.5, colW: [2.55, 1.75, 2.2], rowH: 0.5, border: { type: "solid", pt: 0.5, color: HEX.rule },
    fill: { color: HEX.white }, margin: [0.03, 0.08, 0.03, 0.08], objectName: "table_selection" });
  txt(s, "Frozen in commit f836129 before the test split was opened. Word segmentation: written-line CER 0.779 → 0.371, but 1 correct value of 37.",
    { x: 0.6, y: 6.0, w: 6.5, h: 0.62, fontSize: 13, color: SLATE });
  // right: reliability work
  const rx = 7.55, rw = 5.18;
  txt(s, "After the locked test  ·  does not change any result", { x: rx, y: 1.45, w: rw, h: 0.35, fontSize: 17, bold: true, color: FOREST });
  const items = [
    ["REJECTED", RED, "Decoder alternatives (n-best)",
      "Rule: if the top reading does not parse, use the single valid amount among the alternatives. Figures, 40 dev crops: 8 correct / 17 wrong → 9 / 18, one more correct and one more wrong. Written-line run stopped after 10 cheques."],
    ["DISABLED", AMBER, "Missing-space insertion",
      "For readings like “Fivethousandonly”; never changes a letter. Dev: 0 of 37 lines gained a value. Not validated on genuine samples, so it is off in production."],
    ["DEPLOYED", FOREST, "Input safeguards",
      "Single-field warning flagged 0 of 1,376 cheques and 182 of 205 non-cheque inputs. Boxes the model cannot take are refused before inference."]];
  items.forEach(([chip, col, head, body], i) => {
    const y = [1.95, 3.68, 5.18][i];
    rect(s, rx, y + 0.03, 1.2, 0.3, { fill: { color: col } });
    txt(s, chip, { x: rx, y: y + 0.03, w: 1.2, h: 0.3, fontSize: 12, bold: true, color: WHITE, align: "center", valign: "middle", charSpacing: 1 });
    txt(s, head, { x: rx + 1.35, y, w: rw - 1.35, h: 0.38, fontSize: 17, bold: true, color: INK });
    txt(s, body, { x: rx + 1.35, y: y + 0.4, w: rw - 1.35, h: i === 0 ? 1.25 : 1.05, fontSize: 14, color: INK, valign: "top" });
  });
  s.addNotes(`SPEAKER: Abdullah · about 40 s

Say: The left table is the selection, all on dev, under a protocol we hashed before running anything. The uniform 2× ablation recovers 7 synthetic values but fails the genuine guardrails: GNHK exact readings fall from 34 to 27 and CVL from 38 to 19. That is the evidence that adaptivity matters. The selected ATHN band, 24 to 72 with target 48, gets 18 of 35 and passes. A narrower band also gets 18 but hurts CVL; enlarge-only matches it but was not a selectable rule. A word-segmentation variant lowered the written-line CER but produced only one correct value of 37, so the frozen rule rejected it.

Right: work done after the locked test, which does not change any reported number. We tried using the decoder's 20 alternative hypotheses: it added one correct value and one wrong value, so we rejected it; the correct amount was often among 3 to 17 competing valid amounts with no safe way to choose. We stopped that run after 10 cheques. A missing-space module is built but disabled, because it has not been validated on genuine samples. The input safeguards are deployed.
Must disclose: the n-best experiment was rejected and partially stopped. Negative results are reported on purpose.
Likely question: "Why not rank the alternatives by beam score?" Answer: the beam score is not a confidence, and the correct amount often competed with 3 to 17 other valid amounts; choosing among them added a wrong value for every correct one.
Transition: "Now the system that runs all of this."`);
}

// 13. System
pres.addSection({ title: "System" });
{
  const s = newSlide("System");
  marker(s, "06  ·  SYSTEM");
  title(s, "The complete system, deployed");
  lede(s, "Upload  →  check the suggested boxes  →  recognise both fields  →  compare values  →  decision");
  const y = 1.95, h = 0.95;
  node(s, 0.6, y, 2.1, h, "Browser", "React + TypeScript, Vercel", "plain");
  arrowR(s, 2.75, y + h / 2, 0.5);
  txt(s, "HTTPS", { x: 2.7, y: y + h / 2 - 0.33, w: 0.6, h: 0.26, fontSize: 12, bold: true, color: SLATE, align: "center" });
  node(s, 3.3, y, 2.0, h, "nginx", "TLS, rate limits, CORS", "plain");
  arrowR(s, 5.35, y + h / 2, 0.35);
  rect(s, 5.75, y - 0.15, 6.98, h + 0.3, { fill: { color: HEX.white }, line: { color: RULE, width: 1 } });
  txt(s, "FastAPI engine, Azure VM (CPU)", { x: 5.9, y: y - 0.12, w: 6, h: 0.26, fontSize: 12, bold: true, color: SLATE });
  const chain = [["ATHN", "proposed mode", "teal"], ["LoGo-HTR", "frozen", "plain"], ["Grammar", "strict values", "plain"], ["Decision", "accept, flag or review", "plain"]];
  const cw = 1.55, cg = 0.15;
  chain.forEach(([hd, sub, kind], i) => {
    const x = 5.9 + i * (cw + cg);
    node(s, x, y + 0.16, cw, 0.82, hd, sub, kind);
    if (i < 3) arrowR(s, x + cw + 0.01, y + 0.57, cg - 0.02);
  });
  // screenshots, captions above
  const sy = 3.55, sh = 2.9;
  const shots = [["shot_cheque", "1  Full cheque: boxes suggested, user checks"], ["shot_athn", "2  Baseline vs ATHN"], ["shot_match", "3  Decision"]];
  let x = 0.6;
  shots.forEach(([im, cap]) => {
    const [pw, ph] = px(im), w = sh * pw / ph;
    txt(s, cap, { x, y: sy - 0.38, w: Math.max(w, 1.9), h: 0.3, fontSize: 14, color: INK, bold: true });
    rect(s, x - 0.04, sy - 0.04, w + 0.08, sh + 0.08, { fill: { color: HEX.white }, line: { color: RULE, width: 0.75 } });
    img(s, im, x, sy, w, sh);
    x += w + 0.32;
  });
  const tx = x + 0.05, tw = 12.73 - tx;
  txt(s, [
    { text: "1,174 frozen files hash-checked", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "54 backend tests pass", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "120 s request timeout", options: { bullet: { indent: 14 }, breakLine: true } },
    { text: "Production acceptance with fresh inference: 14 checks, 6 Dec 2026", options: { bullet: { indent: 14 } } }],
  { x: tx, y: sy - 0.38, w: tw, h: 3.0, fontSize: 15, color: INK, paraSpaceAfter: 10 });
  tag(s, 0.6, 6.6, "recorded", "SCREENSHOTS OF THE PRODUCTION SITE, RECORDED 6 DEC 2026", 8);
  s.addNotes(`SPEAKER: Abdullah · about 30 s

Say: The research runs inside a complete application. The React frontend is on Vercel; it calls our FastAPI backend over HTTPS through nginx with TLS, rate limits and CORS, on an Azure VM. One engine serves both modes; in proposed mode ATHN runs before the frozen recogniser, then the strict grammars and the three-way decision.

The screenshots are from the production site on 6 December. On a full cheque the app suggests the two amount boxes, and the user checks or redraws them; the crop preview shows exactly what the model will read. A single field can be compared baseline versus ATHN. Two fields give the decision.

Must disclose: automatic field boxes can be wrong, so the user must confirm them. The frozen research files are hash-checked by a guard.
Likely question: "Could a bank use this?" Answer: not as it stands. It is a CPU research system with a 120 s timeout, long written lines can exceed it, and it checks amount consistency only, not authenticity or fraud.
Transition: hand over to Haseeb for the live demo.`);
}

// 14. Live demo
pres.addSection({ title: "Demo" });
{
  const s = newSlide("Demo", "DARK");
  txt(s, "07  ·  LIVE DEMO", { x: 0.75, y: 0.7, w: 6, h: 0.3, fontSize: 13, bold: true, color: "A9CBBE", charSpacing: 2 });
  s.addText("Live demonstration", { placeholder: "title" });
  txt(s, "cheque-verify-beta.vercel.app", { x: 0.75, y: 2.15, w: 11, h: 0.6, fontSize: 30, bold: true, color: "A9CBBE" });
  const steps = [["Genuine digits", "CVL 136075, figures", "we expect 136075 from both"],
    ["Baseline failure, ATHN fix", "synthetic 9453, compare both", "we expect “cass” → 9453"],
    ["Matching amounts", "pair 10 / Ten", "we expect accept"],
    ["Mismatching amounts", "pair 4 / two", "we expect flag"],
    ["Human review", "pair 2 / “fus”", "we expect review"]];
  steps.forEach(([h, inp, exp], i) => {
    const y = 3.05 + i * 0.68;
    txt(s, `${i + 1}`, { x: 0.75, y, w: 0.5, h: 0.55, fontSize: 26, bold: true, color: "A9CBBE" });
    txt(s, h, { x: 1.35, y: y + 0.06, w: 4.2, h: 0.45, fontSize: 21, bold: true, color: WHITE });
    txt(s, inp, { x: 5.6, y: y + 0.08, w: 3.4, h: 0.45, fontSize: 18, color: "D5E2DD" });
    txt(s, exp, { x: 9.05, y: y + 0.08, w: 3.7, h: 0.45, fontSize: 18, color: "D5E2DD" });
    s.addShape(pres.shapes.LINE, { x: 0.75, y: y + 0.62, w: 11.98, h: 0, line: { color: "3C5A57", width: 0.75 }, objectName: id("line") });
  });
  txt(s, "Every result is a fresh call to the frozen model on the Azure CPU. If it differs from what we recorded, we show it as it is.",
    { x: 0.75, y: 6.6, w: 11.5, h: 0.4, fontSize: 15, color: "C9D6D1" });
  s.addNotes(`DEMO · about 4 min 30 s · Haseeb drives the laptop; Ali narrates steps 1–2, Abdullah steps 3–5.
Before the talk: open https://cheque-verify-beta.vercel.app and check the status chip shows the model ready (or GET https://chequeverify-api.indiasouthcentral.cloudapp.azure.com/health → "model_loaded": true). Run one figures crop once to warm up. Keep frontend/samples/presentation/ open in a file browser. Say "we expect", never "it will".

1. Amount recognition → Upload a crop → Figures → Compare both
   File: frontend/samples/presentation/01_numeric_success_CVL_136075.png (ground truth 136075; genuine CVL).
   Recorded: both methods 136075 → 136075.00. Say: genuine digits inside the band; ATHN leaves it unchanged.
2. Amount recognition → Figures → Compare both
   File: frontend/samples/presentation/04_baseline_vs_ATHN_SYN_9453.png (9453; synthetic).
   Recorded: Baseline "cass" (not parsed); ATHN "9453" → 9453.00. Say: ATHN estimates 15 px and scales 3.12× (94×23 → 293×72); same frozen weights. Locked test on this kind of field: 0/77 → 17/77.
3. Cheque verification → Two field crops → Baseline → Compare amounts
   Folder: frontend/samples/presentation/07_matching_pair_10_Ten/ (figures.png, words.png). Recorded: accept. Say: accept means the two readings are equal, nothing about authenticity.
4. Same workflow. Folder: frontend/samples/presentation/08_mismatching_pair_4_two/. Recorded: flag. Say: values differ, so a person checks.
5. Same workflow. Folder: frontend/samples/presentation/09_review_pair_2_fus/. Recorded: review (words read "fus"). Say: when a value cannot be parsed the system never guesses.

If time allows (only then): full cheque frontend/samples/presentation/06_full_cheque_review_SYN_9453.jpg (boxes suggested; written line unreadable → review), or the honest failure 10_wrong_reading_CVL_120398.png (Baseline 100398, ATHN 20998).
Do NOT upload a long written line in ATHN mode live (can take over 120 s). The optional word segmentation is not in the public site.
If the site or network fails: go to the next slide's backup panel, and the Benchmark page shows the saved M8 results labelled as saved. Local fallback: .venv\\Scripts\\python.exe -X utf8 -m uvicorn backend.app:app --host 127.0.0.1 --port 8000`);
}

// 15. Conclusion and backup
pres.addSection({ title: "Close" });
{
  const s = newSlide("Close");
  marker(s, "08  ·  CONCLUSION");
  title(s, "What we showed, and what remains open");
  const blocks = [["CONTRIBUTION", FOREST, "ATHN: a training-free, per-crop rescaling in front of a frozen LoGo-HTR model. No training, no architecture change, no weight updates."],
    ["SUPPORTED", TEAL, "Synthetic figures 0/77 → 17/77 exact values (p = 1.53 × 10⁻⁵). Genuine pairs: coverage 46.15% → 51.92%, no incorrect acceptance on the 52 pairs tested (not proof of safety)."],
    ["OPEN", AMBER, "Genuine-handwriting change not significant (p = 0.136). Synthetic written amounts 0/87. Wrong characters, multi-word and multi-line amounts remain. Suggested boxes need manual confirmation. An accept decision is not proof of authenticity."]];
  blocks.forEach(([h, col, body], i) => {
    const y = 1.55 + i * 1.5;
    txt(s, h, { x: 0.6, y, w: 6.4, h: 0.3, fontSize: 13, bold: true, color: col, charSpacing: 2 });
    txt(s, body, { x: 0.6, y: y + 0.33, w: 6.4, h: 1.1, fontSize: 17, color: INK });
  });
  txt(s, [{ text: "[1] S. Mitra, A. Mondal, C. V. Jawahar. Learning Beyond Labels: Self-Supervised Handwritten Text Recognition. WACV 2026.", options: { breakLine: true } },
    { text: "Code: github.com/Hasee10/ChequeVerify   ·   Live: cheque-verify-beta.vercel.app" }],
  { x: 0.6, y: 6.12, w: 6.6, h: 0.65, fontSize: 12, color: SLATE });
  // backup panel
  const bx = 7.45, bw = 5.28;
  rect(s, bx, 1.5, bw, 5.27, { fill: { color: HEX.white }, line: { color: RULE, width: 1 } });
  tag(s, bx + 0.2, 1.62, "recorded", "BACKUP  ·  RECORDED ON THE LIVE SITE, 6 DEC 2026", 4.9);
  const rows = [[["athn_136075_in"], "Genuine digits", "136075 → 136,075.00 (both)", TEAL],
    [["athn_9453_in"], "Synthetic 9453", "Baseline “cass” → ATHN 9,453.00", TEAL],
    [["pair_match_figures", "pair_match_words"], "10 / Ten", "accept", TEAL],
    [["pair_mismatch_figures", "pair_mismatch_words"], "4 / two", "flag", RED],
    [["pair_review_figures", "pair_review_words"], "2 / “fus”", "review", AMBER]];
  rows.forEach(([ims, lab, res, col], i) => {
    const y = 2.08 + i * 0.9, hh = 0.55;
    let x = bx + 0.2;
    ims.forEach((im) => {
      const [pw, ph] = px(im); let w = hh * pw / ph, h = hh;
      const maxw = ims.length > 1 ? 0.85 : 1.75;
      if (w > maxw) { w = maxw; h = w * ph / pw; }
      img(s, im, x, y + (0.62 - h) / 2, w, h); x += w + 0.08;
    });
    txt(s, [{ text: lab, options: { bold: true, fontSize: 15, color: INK, breakLine: true } }, { text: res, options: { fontSize: 15, bold: true, color: col } }],
      { x: bx + 2.1, y: y - 0.02, w: bw - 2.25, h: 0.68 });
    if (i < 4) hline(s, bx + 0.2, y + 0.77, bw - 0.4, RULE, 0.5);
  });
  s.addNotes(`SPEAKER: Haseeb · about 35 s (then all three take questions)

Say: To sum up. Our contribution is ATHN, a training-free rescaling decided per crop, in front of the frozen LoGo-HTR model, with no training, no architecture change and no weight updates. The supported result: on synthetic cheque figures, exact values from 0 of 77 to 17 of 77 on a locked test run once, p = 1.53 × 10⁻⁵, and on genuine amount pairs coverage up from 46% to 52% with no incorrect acceptance on the 52 pairs we could test.

What remains open: on genuine handwriting the change is not significant; synthetic written amounts stay at 0 of 87; wrong characters and multi-word, multi-line amounts remain; suggested boxes need a person to confirm them; and accept never means a cheque is authentic. Next steps are consented genuine amount samples, ATHN for figures only, and a field detector. Thank you; we are happy to take questions.

Backup panel: if the live demo failed, walk through these five recorded results; they are the same inputs, recorded on the live site on 6 Dec 2026 (screenshots in frontend/.demo-data/rr/browser-prod/).
Likely questions: "Is 0 incorrect acceptance proof it is safe?" No: 52 pairs; two equal misreadings would still be accepted. "Is the beam score a confidence?" No, it is an uncalibrated log-probability; we never show it as confidence.`);
}

(async () => {
  const file = path.join(OUT, "ChequeVerify_Presentation_Final.pptx");
  await pres.writeFile({ fileName: file });
  if (THEME_SCRIPT) {
    const { applyTheme } = require(path.resolve(THEME_SCRIPT));
    await applyTheme(file, THEME);
  } else console.log("no --theme-script: theme colours not written (scheme colours fall back to Office defaults)");
  console.log("->", file);
})();
