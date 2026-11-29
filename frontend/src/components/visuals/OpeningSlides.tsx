import { ScanLine, Layers3, GitCompareArrows } from "lucide-react";
import { labSamples } from "../../lib/sampleLibrary";
import { percent } from "../../lib/presentation";
import benchmark from "../../generated/openingEvidence.json";

export const openingFrames = [
  { title: "One cheque. Two amounts.", lines: ["One cheque.", "Two amounts."], label: "THE QUESTION", accent: "#816790", color: [243, 239, 246], side: 1 },
  { title: "Change the scale. Keep the model.", lines: ["Change the scale.", "Keep the model."], label: "OUR METHOD", accent: "#537e70", color: [237, 243, 238], side: -1 },
  { title: "Measured gains. Visible limits.", lines: ["Measured gains.", "Visible limits."], label: "THE EVIDENCE", accent: "#8a7152", color: [247, 243, 236], side: 1 },
  { title: "An answer you can inspect.", lines: ["An answer", "you can inspect."], label: "THE OUTCOME", accent: "#77618b", color: [242, 239, 246], side: -1 },
];
export const slideDescriptions = [
  "Read the amount in figures and words. Compare their values, with the original evidence always in view.",
  "Adaptive text-height normalisation prepares small text before the frozen LoGo-HTR recogniser. No retraining.",
  "Evaluate the preparation on a locked test split. Keep genuine handwriting and synthetic fields separate.",
  "Inspect the image, the raw reading and the parsed value. An unreadable field stays unresolved.",
];
export const slideNotes = [
  "ChequeVerify · A computer vision research prototype",
  "One synthetic DEV example · recorded backend readings · not an accuracy claim",
  "Overall genuine-handwriting change: not statistically significant. No real handwritten cheques evaluated.",
  "Agreement checks recognised amounts. It does not establish cheque authenticity.",
];

function ChequeDiagram() {
  return <div className="presentation-cheque" role="img" aria-label="Explanatory diagram: select the figures and words fields, recognise the handwriting, then compare the parsed amounts.">
    <div className="presentation-paper">
      <span className="diagram-bank"><span /> SELECTED AMOUNT FIELDS</span>
      <div className="diagram-field words"><small>AMOUNT IN WORDS</small>
        <svg viewBox="0 0 340 55" aria-hidden="true"><path d="M8 34q15-28 19-4t13-4q7-17 8 1t11-2q4-26 10-3t10 1q7-22 11-5t14-3m15 13q7-27 12-6t9 0q6-25 12-4t12-4q4-25 11-4t12-2q9-23 13-3t14-5m13 12q5-21 11-8t13-3q8-23 14-2t13-5q7-22 13-1t11-4" /></svg>
      </div>
      <div className="diagram-field figures"><small>AMOUNT IN FIGURES</small>
        <svg viewBox="0 0 120 55" aria-hidden="true"><path d="M12 34l16-23-7 28m17-18q-2-15 12-11t-5 17q-15 16 1 12l9-2m13-22q15-10 9 4L65 39m28-27q-18-6-13 13t16 3q3-12-12-9" /></svg>
      </div>
      <div className="diagram-rule" /><div className="diagram-rule short" />
    </div>
    <div className="diagram-compare"><GitCompareArrows size={29} /><span>Compare<br /><b>parsed values</b></span></div>
    <span className="diagram-disclosure">Explanatory diagram</span>
  </div>;
}

function MethodExample() {
  const sample = labSamples[1], base = sample.responses.baseline.result,
    athn = sample.responses.proposed.result;
  return <div className="presentation-method">
    <div className="method-source"><span>ONE ORIGINAL INPUT</span><img src={sample.image} alt="Original synthetic DEV numeric crop reading 8312" />
      <small>{base.model_input_shape.at(-1)} × {base.model_input_shape.at(-2)} px</small></div>
    <div className="method-branches" aria-hidden="true"><i /><span>SAME FROZEN LoGo-HTR</span><i /></div>
    <div className="method-readings">
      <div><span>Baseline</span><strong>{base.raw_text}</strong><small>{base.parsed_value ?? "Not parsed"}</small></div>
      <div className="method-athn"><span>With ATHN</span><strong>{athn.raw_text}</strong><small>Parsed {athn.parsed_value}</small></div>
    </div>
  </div>;
}

function ResearchSummary() {
  const items = [
    { title: "Synthetic numeric fields", note: "Font-rendered · 77 crops", data: benchmark.datasets.D6_syn_numeric_SYNTHETIC, domain: 1.1 },
    { title: "GNHK handwritten words", note: "Genuine handwriting · 160 crops", data: benchmark.datasets.D1_gnhk_words_genuine, domain: .5 },
  ];
  return <div className="presentation-research">{items.map(item => <section key={item.title}>
    <span>{item.note}</span><h3>{item.title}</h3><p>Character error rate · lower is better</p>
    {(["baseline", "proposed"] as const).map(mode => <div className={`presentation-bar ${mode}`} key={mode}>
      <label>{mode === "baseline" ? "Baseline" : "ATHN"}</label><b>{percent(item.data.cer[mode])}</b>
      <div><i style={{ width: `${item.data.cer[mode] / item.domain * 100}%` }} /></div>
    </div>)}<small>Scale: 0–{Math.round(item.domain * 100)}% CER</small>
  </section>)}</div>;
}

export function OpeningSlideBody({ index }: { index: number }) {
  if (index === 0) return <>
    <div className="presentation-question"><ChequeDiagram /><div className="presentation-stages">
      <div><ScanLine /><span><b>Select the fields</b><small>Keep the original pixels.</small></span></div>
      <div><Layers3 /><span><b>Read the handwriting</b><small>Retain the raw model output.</small></span></div>
      <div><GitCompareArrows /><span><b>Compare the amounts</b><small>Make an inspectable decision.</small></span></div>
    </div></div>
  </>;
  if (index === 1) return <>
    <MethodExample />
  </>;
  if (index === 2) return <>
    <ResearchSummary /><p className="presentation-counterweight"><b>{benchmark.datasets.D6_syn_words_SYNTHETIC.value_exact.proposed} / {benchmark.datasets.D6_syn_words_SYNTHETIC.value_exact.n}</b> written synthetic values correct with ATHN. All synthetic pairs required review.</p>
  </>;
  return <>
    <div className="presentation-outcomes">{[
      { symbol: "=", title: "Amounts agree", text: "Both readings parse to the same value.", cls: "agree" },
      { symbol: "≠", title: "Amounts differ", text: "Both parse, but the recognised values differ.", cls: "differ" },
      { symbol: "?", title: "Human review", text: "A reading cannot be parsed reliably.", cls: "review" },
    ].map(item => <div key={item.cls} className={item.cls}><span>{item.symbol}</span><h3>{item.title}</h3><p>{item.text}</p></div>)}</div>
  </>;
}
