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

// Keyboard keys laid out on the deck's perspective trapezoid.
const DECK = { top: 191, bottom: 219, topLeft: 96, topRight: 304, bottomLeft: 72, bottomRight: 328 };
const KEY_ROWS = 5, KEY_COLS = 13;
const keyboard = Array.from({ length: KEY_ROWS * KEY_COLS }, (_, i) => {
  const row = Math.floor(i / KEY_COLS), col = i % KEY_COLS;
  const y0 = DECK.top + (DECK.bottom - DECK.top) * row / KEY_ROWS;
  const y1 = DECK.top + (DECK.bottom - DECK.top) * (row + 1) / KEY_ROWS - 1.1;
  const edge = (y: number, side: "Left" | "Right") => {
    const k = (y - DECK.top) / (DECK.bottom - DECK.top);
    return DECK[`top${side}`] + (DECK[`bottom${side}`] - DECK[`top${side}`]) * k;
  };
  const x = (y: number, c: number) => edge(y, "Left") + (edge(y, "Right") - edge(y, "Left")) * c / KEY_COLS;
  const gap = .9, f = (n: number) => n.toFixed(1);
  return `M${f(x(y0, col) + gap)} ${f(y0)}L${f(x(y0, col + 1) - gap)} ${f(y0)}L${f(x(y1, col + 1) - gap)} ${f(y1)}L${f(x(y1, col) + gap)} ${f(y1)}Z`;
}).join("");

/**
 * A miniature satin-finish laptop whose screen shows the saved comparison.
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
          <linearGradient id="lap-lid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9e0d5" /><stop offset="1" stopColor="#b6c1b1" />
          </linearGradient>
          <linearGradient id="lap-deck" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c6cfc1" /><stop offset=".55" stopColor="#dce3d7" /><stop offset="1" stopColor="#c4cec0" />
          </linearGradient>
          <linearGradient id="lap-edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a8b4a4" /><stop offset="1" stopColor="#879485" />
          </linearGradient>
          <filter id="lap-shadow" x="-20%" y="-300%" width="140%" height="700%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {/* Soft contact shadow */}
        <ellipse cx="200" cy="240" rx="142" ry="7" fill="#33463a" opacity=".26" filter="url(#lap-shadow)" />
        <ellipse cx="200" cy="237.5" rx="140" ry="2.6" fill="#2d3d33" opacity=".2" />
        {/* Lid: satin frame with a thin graphite bezel */}
        <rect x="70" y="8" width="260" height="172" rx="9" fill="url(#lap-lid)" />
        <rect x="70.5" y="8.5" width="259" height="171" rx="8.5" fill="none" stroke="#ffffff" strokeOpacity=".6" />
        <rect x="76" y="14" width="248" height="160" rx="5" fill="#222b26" />
        <rect x="81" y="19" width="238" height="149" rx="2" fill="#f6f4ec" />
        <circle cx="200" cy="16.5" r="1.1" fill="#4a564e" />
        {/* Hinge */}
        <path d="M84 180h232l-3 5H87z" fill="#8f9c8c" />
        {/* Deck in restrained perspective */}
        <path d="M84 185H316L352 229H48Z" fill="url(#lap-deck)" />
        <path d="M84 185.4H316" stroke="#ffffff" strokeOpacity=".7" />
        <path d="M48 229H352L349 235Q348 237 344 237H56Q52 237 51 235Z" fill="url(#lap-edge)" />
        <path d="M180 229h40l-2 2.6h-36z" fill="#76847a" opacity=".5" />
        {/* Keyboard well and keys */}
        <path d={`M${DECK.topLeft - 3} ${DECK.top - 2.5}H${DECK.topRight + 3}L${DECK.bottomRight + 3} ${DECK.bottom + 1}H${DECK.bottomLeft - 3}Z`} fill="#b1bcac" />
        <path d={keyboard} fill="#e7ece2" stroke="#97a494" strokeWidth=".35" />
        {/* Trackpad */}
        <path d="M160 221.6H240L243 227.6H157Z" fill="#d0d8cb" stroke="#a7b2a3" strokeWidth=".6" />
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

export function WorkflowSection({ capture }: { capture: CaptureState }) {
  const [selected, setSelected] = useState<string>(cases[0].id);
  const record = capture.manifest?.records.find((r) => r.id === selected);
  const result = capture.responses[selected] as VerifyResult | undefined;
  const decision = result ? decisions[result.decision] : null;
  return (
    <section
      className="landing-workflow workflow-trace"
      id="workflow"
      aria-labelledby="workflow-title"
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
              onClick={() => setSelected(item.id)}
            >
              {item.label}
            </button>
          ))}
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
