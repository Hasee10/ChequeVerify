import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ScanLine,
  CaseSensitive,
  GitCompareArrows,
} from "lucide-react";
import type { CaptureState } from "../../hooks/useSavedCapture";
import type { VerifyResult } from "../../api/results";
import { roiRect } from "../../lib/presentation";
import { useAutoTour } from "../../hooks/useAutoTour";

const cases = [
  { id: "sheet_accept", label: "Agreement" },
  { id: "sheet_flag", label: "Mismatch" },
  { id: "sheet_review", label: "Human review" },
] as const;
const decisions = {
  accept: {
    title: "Amounts agree",
    label: "Agreement",
    symbol: "=",
    description: "Both readings parse to the same value.",
  },
  flag: {
    title: "Amounts differ",
    label: "Mismatch",
    symbol: "≠",
    description: "Both fields parse, but their recognised values differ.",
  },
  review: {
    title: "Needs human review",
    label: "Human review",
    symbol: "?",
    description:
      "The written reading is unparseable. Human review is required.",
  },
};

// Deck geometry (viewBox units). The deck is a trapezoid seen from the front
// and slightly above: its far edge (at the hinge) is narrower than the front.
const DECK = { far: 185, near: 231, farL: 76, farR: 324, nearL: 44, nearR: 356 };
const deckX = (y: number, u: number) => {
  const k = (y - DECK.far) / (DECK.near - DECK.far);
  const l = DECK.farL + (DECK.nearL - DECK.farL) * k, r = DECK.farR + (DECK.nearR - DECK.farR) * k;
  return l + (r - l) * u;
};
const quad = (y0: number, y1: number, u0: number, u1: number) => {
  const f = (n: number) => n.toFixed(2);
  return `M${f(deckX(y0, u0))} ${f(y0)}L${f(deckX(y0, u1))} ${f(y0)}L${f(deckX(y1, u1))} ${f(y1)}L${f(deckX(y1, u0))} ${f(y1)}Z`;
};
// A compact laptop layout: function row, number row, three letter rows and a
// bottom row with a long space bar. Widths are in key units per row.
const KEY_ROWS: { h: number; keys: number[] }[] = [
  { h: .62, keys: Array(14).fill(1) },
  { h: 1, keys: [...Array(13).fill(1), 1.5] },
  { h: 1, keys: [1.5, ...Array(13).fill(1)] },
  { h: 1, keys: [1.8, ...Array(11).fill(1), 1.7] },
  { h: 1, keys: [2.3, ...Array(10).fill(1), 2.2] },
  { h: 1, keys: [1, 1, 1, 1.25, 5.2, 1.25, 1, 1, 1, 1] },
];
const KEY_AREA = { y0: 189.4, y1: 214.2, u0: .145, u1: .855, gap: .0026, rowGap: .55 };
const keyboard = (() => {
  const totalH = KEY_ROWS.reduce((s, r) => s + r.h, 0);
  const span = KEY_AREA.y1 - KEY_AREA.y0 - KEY_AREA.rowGap * (KEY_ROWS.length - 1);
  let y = KEY_AREA.y0;
  const paths: string[] = [];
  for (const row of KEY_ROWS) {
    const h = span * row.h / totalH, units = row.keys.reduce((s, k) => s + k, 0);
    let u = KEY_AREA.u0;
    for (const width of row.keys) {
      const du = (KEY_AREA.u1 - KEY_AREA.u0) * width / units;
      paths.push(quad(y, y + h, u + KEY_AREA.gap, u + du - KEY_AREA.gap));
      u += du;
    }
    y += h + KEY_AREA.rowGap;
  }
  return paths.join("");
})();
const KEY_WELL = quad(KEY_AREA.y0 - 1.6, KEY_AREA.y1 + 1.4, KEY_AREA.u0 - .012, KEY_AREA.u1 + .012);
const TRACKPAD = quad(216.6, 229.2, .335, .665);

/**
 * A miniature brushed-aluminium laptop whose screen shows the saved comparison.
 * The chassis is fixed; only the screen content changes between cases.
 */
export function ComparisonLaptop({ result, caseId }: { result: VerifyResult; caseId: string }) {
  const decision = decisions[result.decision];
  const value = (v: string | null) => v ?? "Not parsed";
  return (
    <figure
      className={`trace-laptop ${result.decision}`}
      aria-label={`Laptop screen: figures ${result.numeric.raw_text} parse to ${value(result.numeric.parsed_value)}; words "${result.written.raw_text}" parse to ${value(result.written.parsed_value)}. Decision: ${decision.label}.`}
    >
      <svg viewBox="40 0 320 252" aria-hidden="true" className="trace-laptop-body">
        <defs>
          {/* Brushed aluminium: a muted silver with a faint sage cast. */}
          <linearGradient id="lap-lid" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#e3e7e1" /><stop offset=".5" stopColor="#c9cfc7" /><stop offset="1" stopColor="#b3bab1" />
          </linearGradient>
          <linearGradient id="lap-deck" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#bfc6bd" /><stop offset=".18" stopColor="#d6dbd4" /><stop offset=".75" stopColor="#dfe3dc" /><stop offset="1" stopColor="#cdd3cb" />
          </linearGradient>
          <linearGradient id="lap-sheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0" /><stop offset=".42" stopColor="#ffffff" stopOpacity=".38" /><stop offset=".58" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lap-lip" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c3c9c1" /><stop offset=".45" stopColor="#9aa298" /><stop offset="1" stopColor="#7d857c" />
          </linearGradient>
          <linearGradient id="lap-hinge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4b514d" /><stop offset=".5" stopColor="#2a2e2c" /><stop offset="1" stopColor="#141716" />
          </linearGradient>
          <linearGradient id="lap-pad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#cbd1c9" /><stop offset="1" stopColor="#d9ded6" />
          </linearGradient>
          <filter id="lap-brush" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".9 .004" numOctaves="2" seed="7" />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .09 0" />
          </filter>
          <filter id="lap-shadow" x="-20%" y="-300%" width="140%" height="700%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <clipPath id="lap-deck-clip"><path d={`M${DECK.farL} ${DECK.far}H${DECK.farR}L${DECK.nearR} ${DECK.near}H${DECK.nearL}Z`} /></clipPath>
          <clipPath id="lap-lid-clip"><rect x="71" y="9" width="258" height="171" rx="7" /></clipPath>
        </defs>
        {/* Soft contact shadow under the thin base */}
        <ellipse cx="200" cy="238.5" rx="150" ry="6" fill="#2f3a33" opacity=".28" filter="url(#lap-shadow)" />
        <path d="M58 235.6H342" stroke="#2a332d" strokeOpacity=".22" strokeWidth="1.6" strokeLinecap="round" />
        {/* Lid: slim aluminium rim around black glass with thin bezels */}
        <rect x="71" y="9" width="258" height="171" rx="7" fill="url(#lap-lid)" />
        <rect x="71" y="9" width="258" height="171" fill="#000" filter="url(#lap-brush)" clipPath="url(#lap-lid-clip)" />
        <rect x="72.6" y="10.6" width="254.8" height="168.4" rx="5.6" fill="#0e1110" />
        <rect x="81" y="19" width="238" height="149" rx="1.4" fill="#f6f4ec" />
        <circle cx="200" cy="14.9" r=".95" fill="#2c3330" />
        <circle cx="200" cy="14.9" r=".38" fill="#5b6b74" />
        <rect x="71.5" y="9.5" width="257" height="170" rx="6.6" fill="none" stroke="#ffffff" strokeOpacity=".5" strokeWidth=".7" />
        {/* Hinge: a dark barrel recessed into the base */}
        <rect x="90" y="179.2" width="220" height="6.4" rx="3.2" fill="url(#lap-hinge)" />
        <path d="M95 180.4H305" stroke="#6a716c" strokeWidth=".5" strokeOpacity=".7" />
        {/* Base: tapered deck in restrained perspective */}
        <path d={`M${DECK.farL} ${DECK.far}H${DECK.farR}L${DECK.nearR} ${DECK.near}H${DECK.nearL}Z`} fill="url(#lap-deck)" />
        <rect x="40" y={DECK.far} width="320" height={DECK.near - DECK.far} fill="#000" filter="url(#lap-brush)" clipPath="url(#lap-deck-clip)" />
        <path d={`M${DECK.farL} ${DECK.far}H${DECK.farR}L${DECK.nearR} ${DECK.near}H${DECK.nearL}Z`} fill="url(#lap-sheen)" opacity=".55" />
        <path d={`M${DECK.farL + 1} ${DECK.far + .4}H${DECK.farR - 1}`} stroke="#ffffff" strokeOpacity=".65" strokeWidth=".6" />
        {/* Thin front edge, tapering at the corners, with a thumb notch */}
        <path d={`M${DECK.nearL} ${DECK.near}H${DECK.nearR}Q358 ${DECK.near} 357 ${DECK.near + 2}L355.6 ${DECK.near + 3.6}Q355 ${DECK.near + 4.4} 353 ${DECK.near + 4.4}H47Q45 ${DECK.near + 4.4} 44.4 ${DECK.near + 3.6}L43 ${DECK.near + 2}Q42 ${DECK.near} ${DECK.nearL} ${DECK.near}Z`} fill="url(#lap-lip)" />
        <path d={`M${DECK.nearL + 1} ${DECK.near + .3}H${DECK.nearR - 1}`} stroke="#eef1ec" strokeOpacity=".8" strokeWidth=".5" />
        <path d={`M186 ${DECK.near}Q200 ${DECK.near + 3.6} 214 ${DECK.near}Z`} fill="#8a9288" opacity=".7" />
        {/* Keyboard: recessed well with individual dark keys */}
        <path d={KEY_WELL} fill="#a9b0a7" opacity=".55" />
        <path d={keyboard} fill="#262a28" stroke="#0d0f0e" strokeWidth=".25" strokeLinejoin="round" />
        <path d={keyboard} fill="none" stroke="#5c645f" strokeWidth=".22" strokeOpacity=".55" transform="translate(0 -.18)" />
        {/* Large glass trackpad */}
        <path d={TRACKPAD} fill="url(#lap-pad)" stroke="#9fa79d" strokeWidth=".45" strokeLinejoin="round" />
        <path d={quad(216.9, 217.3, .337, .663)} fill="#ffffff" opacity=".5" />
      </svg>
      {/* The screen: HTML over the SVG glass, fed only by the saved response. */}
      <div className="trace-laptop-screen">
        <div className="trace-screen-content" key={caseId}>
          <div className="trace-screen-bar">
            <img src="/brand/emblem-dimensional.svg" alt="" aria-hidden="true" />
            <span>Cheque<b>Verify</b></span>
            <small>Recorded comparison</small>
          </div>
          <div className="trace-screen-values">
            <div className="trace-screen-field">
              <small>Figures</small>
              <span className="trace-screen-raw">{result.numeric.raw_text || "(empty)"}</span>
              <strong className={value(result.numeric.parsed_value).length > 7 ? "long" : ""}>{value(result.numeric.parsed_value)}</strong>
            </div>
            <span className="trace-screen-symbol" aria-hidden="true">{decision.symbol}</span>
            <div className="trace-screen-field">
              <small>Words</small>
              <span className="trace-screen-raw">“{result.written.raw_text || "(empty)"}”</span>
              <strong className={result.written.parsed_value === null ? "unparsed" : value(result.written.parsed_value).length > 7 ? "long" : ""}>{value(result.written.parsed_value)}</strong>
            </div>
          </div>
          <p className="trace-screen-decision">
            <i aria-hidden="true">{decision.symbol}</i>
            {decision.label}
          </p>
        </div>
      </div>
    </figure>
  );
}

function WorkflowCrop({
  src,
  box,
  field,
}: {
  src: string;
  box: number[];
  field: "numeric" | "written";
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const bounds = roiRect(box);
  return (
    <figure className={`trace-crop ${field}`}>
      <figcaption>
        <span>{field === "numeric" ? "Figures" : "Words"}</span>
        <small>
          {bounds.width} × {bounds.height} px
        </small>
      </figcaption>
      <img
        className="trace-image-loader"
        src={src}
        alt=""
        aria-hidden="true"
        onLoad={(event) =>
          setSize({
            width: event.currentTarget.naturalWidth,
            height: event.currentTarget.naturalHeight,
          })
        }
      />
      {size ? (
        <svg
          viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
          preserveAspectRatio="xMinYMid meet"
          role="img"
          aria-label={`Original ${field} crop from the selected constructed DEV sheet`}
        >
          {/* The nested viewport clips to the field itself, so neighbouring
              sheet pixels never show in the letterbox. */}
          <svg x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height}
            viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}>
            <image href={src} width={size.width} height={size.height} />
          </svg>
        </svg>
      ) : (
        <span className="trace-crop-loading">Loading original pixels…</span>
      )}
    </figure>
  );
}

// The three recorded cases play in turn, like the hero's views.
export const WORKFLOW_TOUR = cases.map((c) => ({ id: c.id, dwell: 4500 }));

export function WorkflowSection({ capture }: { capture: CaptureState }) {
  const tour = useAutoTour<(typeof cases)[number]["id"]>(WORKFLOW_TOUR);
  const selected = tour.current;
  const record = capture.manifest?.records.find((r) => r.id === selected);
  const result = capture.responses[selected] as VerifyResult | undefined;
  const decision = result ? decisions[result.decision] : null;
  return (
    <section
      ref={tour.rootRef}
      className="landing-workflow workflow-trace"
      id="workflow"
      aria-labelledby="workflow-title"
      data-tour={tour.state}
      {...tour.holdProps}
    >
      <div className="trace-section-heading">
        <div>
          <p className="section-label">THE WORKFLOW / FOLLOW THE EVIDENCE</p>
          <h2 id="workflow-title">
            From pixels <span>to a decision.</span>
          </h2>
        </div>
        <p>
          Original fields, raw readings and parsed values, kept together.
        </p>
      </div>
      <div className="trace-toolbar">
        <p>
          <i aria-hidden="true" />
          Explore a recorded comparison
        </p>
        <div role="group" aria-label="Choose a recorded workflow example">
          {cases.map((item) => (
            <button
              key={item.id}
              aria-pressed={selected === item.id}
              onClick={() => tour.choose(item.id)}
            >
              {item.label}
              {selected === item.id ? (
                <i
                  key={`${item.id}-${tour.tourKey}`}
                  className="trace-progress"
                  aria-hidden="true"
                  data-running={tour.running ? "true" : "false"}
                  data-playing={tour.playing ? "true" : "false"}
                  style={{ "--dwell": `${tour.dwell}ms` } as React.CSSProperties}
                />
              ) : null}
            </button>
          ))}
          {/* Hidden until it receives keyboard focus: stops or restarts motion. */}
          <button
            className="trace-tour-toggle"
            aria-pressed={!tour.playing}
            onClick={() => tour.setPlaying((value) => !value)}
          >
            {tour.playing ? "Stop automatic tour" : "Start automatic tour"}
          </button>
        </div>
      </div>
      {record?.image && result?.rois && decision ? (
        <>
          <div className="trace-pipeline">
            <section
              className="trace-stage trace-input"
              aria-labelledby="trace-input-title"
            >
              <div className="trace-step-label">
                <span>01 / SELECT</span>
                <ScanLine size={18} aria-hidden="true" />
              </div>
              <h3 id="trace-input-title">Original image.</h3>
              <p>Selected fields from the saved input.</p>
              <div className="trace-crop-stack">
                <WorkflowCrop
                  key={`${selected}-numeric`}
                  src={record.image}
                  box={result.rois.numeric_px}
                  field="numeric"
                />
                <WorkflowCrop
                  key={`${selected}-written`}
                  src={record.image}
                  box={result.rois.written_px}
                  field="written"
                />
              </div>
            </section>
            <section
              className="trace-stage trace-recognition"
              aria-labelledby="trace-reading-title"
            >
              <div className="trace-step-label">
                <span>02 / RECOGNISE & PARSE</span>
                <CaseSensitive size={19} aria-hidden="true" />
              </div>
              <h3 id="trace-reading-title">Recognition.</h3>
              <p>Model text beside its parsed value.</p>
              <div className="trace-readings" aria-live="polite">
                {(["numeric", "written"] as const).map((field) => (
                  <div className={`trace-reading ${field}`} key={`${selected}-${field}`}>
                    <span>{field === "numeric" ? "Figures" : "Words"}</span>
                    <div className="trace-reading-values">
                      <div className="trace-raw">
                        <small>Raw reading</small>
                        <code
                          className={
                            result[field].raw_text.length > 9
                              ? "long-reading"
                              : ""
                          }
                        >
                          {result[field].raw_text || "(empty)"}
                        </code>
                      </div>
                      <span className="trace-parse-arrow" aria-hidden="true">
                        <svg viewBox="0 0 40 10"><path d="M1 5h36m-5-4 5 4-5 4" fill="none" stroke="currentColor" /></svg>
                      </span>
                      <div className="trace-parsed">
                        <small>Parsed value</small>
                        <strong
                          className={
                            result[field].parsed_value === null
                              ? "unparsed-reading"
                              : ""
                          }
                        >
                          {result[field].parsed_value ?? "Not parsed"}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
            <section
              className={`trace-stage trace-decision ${result.decision}`}
              aria-labelledby="trace-decision-title"
            >
              <div className="trace-step-label">
                <span>03 / COMPARE</span>
                <GitCompareArrows size={18} aria-hidden="true" />
              </div>
              <ComparisonLaptop result={result} caseId={selected} />
              <div className="trace-decision-copy" aria-live="polite">
                <h3 id="trace-decision-title">{decision.title}</h3>
                <p>{decision.description}</p>
              </div>
              <Link to={`/verify?example=${selected}`}>
                Inspect this comparison{" "}
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            </section>
          </div>
          <div className="trace-provenance">
            <p>
              <span>
                {record.synthetic
                  ? "Synthetic font-rendered input"
                  : "Genuine handwriting"}
              </span>{" "}
              · Constructed DEV pair · {result.mode}
            </p>
            <a href={record.response} target="_blank" rel="noreferrer">
              Saved request <code>{result.request_id}</code>{" "}
              <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </div>
          <p className="trace-authenticity">
            Agreement compares recognised amounts. It does not establish cheque
            authenticity.
          </p>
        </>
      ) : (
        <p className="trace-loading" role="status">
          {capture.error ?? "Loading the recorded comparison…"}
        </p>
      )}
    </section>
  );
}
