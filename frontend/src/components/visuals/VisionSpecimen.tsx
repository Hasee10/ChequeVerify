import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Box, Image, Pause, Play, Ruler } from "lucide-react";
import type { CaptureState } from "../../hooks/useSavedCapture";
import type { BenchmarkResult, FieldResult } from "../../api/results";
import { sampleStudies } from "../../generated/sampleStudies";
const PixelRelief = lazy(() => import("./PixelRelief"));

// A measured comparison of the two recorded model-input sizes. It is drawn
// to scale from the saved responses; it is not a preview of processed pixels.
export function ScaleDiagram({
  baseline,
  proposed,
  targetHeight,
  tone = "dark",
  narrow = false,
}: {
  baseline: FieldResult;
  proposed: FieldResult;
  targetHeight?: number;
  tone?: "dark" | "light";
  narrow?: boolean;
}) {
  const [inputH, inputW] = baseline.model_input_shape.slice(-2),
    [outputH, outputW] = proposed.model_input_shape.slice(-2);
  const ink = tone === "light" ? "#244c36" : "#dce8ca";
  const muted = tone === "light" ? "#66806a" : "#9aad9a";
  const line = tone === "light" ? "#6f8f63" : "#b7cda0";
  const accent = tone === "light" ? "#5d4a6c" : "#d9c9e6";
  const width = narrow ? 340 : 560, height = narrow ? 300 : 250;
  // Drawing area for the rectangles, kept clear of every label.
  const area = narrow ? { x: 42, y: 34, w: 230, h: 104 } : { x: 46, y: 40, w: 260, h: 160 };
  const ratio = Math.min(area.w / Math.max(inputW, outputW), area.h / Math.max(inputH, outputH));
  const ox = area.x, oy = area.y, aw = outputW * ratio, ah = outputH * ratio;
  const bw = inputW * ratio, bh = inputH * ratio;
  const textX = narrow ? 20 : 360, textY = narrow ? 204 : 58;
  // Narrow stages put the scale summary in a second column under the drawing.
  const sumX = narrow ? 178 : textX;
  const tick = (x1: number, y1: number, x2: number, y2: number, vertical = false) =>
    `M${x1} ${y1}L${x2} ${y2}` + (vertical
      ? `M${x1 - 4} ${y1}h8M${x2 - 4} ${y2}h8`
      : `M${x1} ${y1 - 4}v8M${x2} ${y2 - 4}v8`);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      fontFamily="Arial, sans-serif"
      className="scale-diagram"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Recorded image dimensions: baseline ${inputW} by ${inputH} pixels; ATHN ${outputW} by ${outputH} pixels. Scale diagram, not a processed-image preview.`}
    >
      <defs>
        <pattern id="scale-pixel-grid" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M10 0H0V10" fill="none" stroke={line} strokeOpacity=".16" strokeWidth=".7" />
        </pattern>
      </defs>
      {/* ATHN model input, drawn to scale */}
      <rect x={ox} y={oy} width={aw} height={ah} fill="url(#scale-pixel-grid)" stroke={line} strokeWidth="1.4" rx="2" />
      {/* Baseline model input, same scale, anchored top-left */}
      <rect x={ox} y={oy} width={bw} height={bh} fill="#93b7a9" fillOpacity=".38" stroke="#4f7d6c" strokeWidth="1.2" />
      {/* ATHN width and height */}
      <path d={tick(ox, oy - 14, ox + aw, oy - 14)} stroke={line} fill="none" />
      <text x={ox + aw / 2} y={oy - 21} textAnchor="middle" fill={ink} fontSize="13">{outputW} px</text>
      <path d={tick(ox + aw + 14, oy, ox + aw + 14, oy + ah, true)} stroke={line} fill="none" />
      <text x={ox + aw + 22} y={oy + ah / 2 + 4} fill={ink} fontSize="13">{outputH} px</text>
      {/* Baseline label: inside when it fits, otherwise just below */}
      <path d={`M${ox + bw / 2} ${oy + bh}V${oy + ah + 16}`} stroke="#4f7d6c" strokeDasharray="2 3" fill="none" />
      <text x={ox + bw / 2} y={oy + ah + 30} textAnchor={bw < 60 ? "start" : "middle"} dx={bw < 60 ? -4 : 0} fill="#3f6b5b" fontSize="12">
        Baseline {inputW} × {inputH} px
      </text>
      <g fill={ink}>
        <text x={textX} y={textY} fontSize="11" letterSpacing="1.2" fill={muted}>ATHN INPUT</text>
        <text x={textX} y={textY + 24} fontSize="21">{outputW} × {outputH} px</text>
        <text x={textX} y={textY + 54} fontSize="11" letterSpacing="1.2" fill={muted}>BASELINE INPUT</text>
        <text x={textX} y={textY + 76} fontSize="17">{inputW} × {inputH} px</text>
        <text x={sumX} y={narrow ? textY + 24 : textY + 122} fontSize={narrow ? 26 : 32} fill={accent}>
          {String(proposed.preprocessing.scale)}× scale
        </text>
        <text x={sumX} y={narrow ? textY + 54 : textY + 150} fontSize={narrow ? 11 : 12} fill={muted}>
          {narrow ? "Estimated text" : "Estimated text height"}{narrow ? "" : ` ${String(proposed.preprocessing.estimated_text_height)} px`}
        </text>
        {narrow ? (
          <text x={sumX} y={textY + 69} fontSize="11" fill={muted}>
            height {String(proposed.preprocessing.estimated_text_height)} px
          </text>
        ) : null}
        {targetHeight ? (
          <text x={sumX} y={narrow ? textY + 87 : textY + 168} fontSize={narrow ? 11 : 12} fill={muted}>
            Target text height {targetHeight} px
          </text>
        ) : null}
      </g>
    </svg>
  );
}

type View = "relief" | "original" | "scale";
const MODES = [
  { id: "relief", label: "Pixel relief", Icon: Box, dwell: 6000 },
  { id: "original", label: "Original crop", Icon: Image, dwell: 5000 },
  { id: "scale", label: "ATHN scale", Icon: Ruler, dwell: 5000 },
] as const;
const canMatch = (query: string) =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;

export function VisionSpecimen({ capture, active = true }: { capture: CaptureState; active?: boolean }) {
  const [view, setView] = useState<View>("relief");
  const [sampleIndex, setSampleIndex] = useState(1);
  // Automatic tour: relief -> original -> scale. Paused by any interaction,
  // off by default for reduced motion, held while off screen or hidden.
  const [playing, setPlaying] = useState(() => !canMatch("(prefers-reduced-motion: reduce)"));
  const [holding, setHolding] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [stageWidth, setStageWidth] = useState(560);
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null);
  const remaining = useRef<number>(MODES[0].dwell), timedView = useRef<View | null>("relief");
  const running = active && playing && !holding && onScreen && pageVisible;
  useEffect(() => {
    const el = root.current, scene = stage.current;
    if (!el || !scene) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: .25 });
    io.observe(el);
    const ro = new ResizeObserver(([entry]) => setStageWidth(Math.round(entry.contentRect.width)));
    ro.observe(scene);
    const visibility = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => { io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", visibility); };
  }, [capture.manifest]);
  useEffect(() => {
    if (timedView.current !== view) {
      timedView.current = view;
      remaining.current = MODES.find((m) => m.id === view)!.dwell;
    }
    if (!running) return;
    const started = performance.now();
    const timer = window.setTimeout(() => {
      const next = MODES[(MODES.findIndex((m) => m.id === view) + 1) % MODES.length].id;
      setView(next);
    }, remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (performance.now() - started)); };
  }, [running, view]);
  // A chosen view always gets its full dwell when the tour resumes.
  const choose = (next: View) => { timedView.current = null; setPlaying(false); setView(next); };
  const study = sampleStudies[sampleIndex];
  const baseline = study.responses.baseline.result as unknown as FieldResult;
  const proposed = study.responses.proposed.result as unknown as FieldResult;
  const record = { image: study.image };
  const configuration = (
    capture.responses.benchmark as BenchmarkResult | undefined
  )?.proposed_config;
  const targetHeight =
    typeof configuration?.target === "number"
      ? configuration.target
      : undefined;
  if (!baseline || !proposed || !record?.image)
    return (
      <aside
        className="cv-specimen unified-specimen"
        aria-label="Recorded handwriting study"
      >
        <p role="status">
          {capture.error ?? "Loading the recorded handwriting study…"}
        </p>
      </aside>
    );
  // Original crop: the recorded source at an integer zoom where possible, so
  // every source pixel stays a crisp block (no smoothing, no sharpening).
  const sourceW = baseline.image?.width ?? 1, sourceH = baseline.image?.height ?? 1;
  const fit = Math.min((stageWidth - 64) / sourceW, 168 / sourceH);
  const zoom = fit >= 2 ? Math.floor(fit) : Math.max(1, fit);
  const current = MODES.find((m) => m.id === view)!;
  return (
    <aside
      ref={root}
      className="cv-specimen unified-specimen"
      aria-labelledby="specimen-title"
      data-tour={running ? "running" : !playing ? "paused" : holding ? "held" : !onScreen || !pageVisible ? "offscreen" : "inactive"}
    >
      <div className="study-topline">
        <span className="study-label">THE PIXELS BEHIND THE READING</span>
        <span className="recorded-tag">
          <i />
          Recorded DEV example
        </span>
      </div>
      <h2 id="specimen-title" className="study-title">
        One crop. <span>Two preparations.</span>
      </h2>
      <div
        className="specimen-samples"
        role="group"
        aria-label="Recorded development sample"
      >
        {sampleStudies.map((sample, index) => (
          <button
            key={sample.id}
            aria-pressed={sampleIndex === index}
            onClick={() => { setPlaying(false); setSampleIndex(index); }}
          >
            {sample.id === "digits"
              ? "Digit string"
              : sample.id === "handwriting"
                ? "Handwritten field"
                : "Synthetic field"}
          </button>
        ))}
      </div>
      <div className="study-tabbar">
        <div
          className="study-tabs"
          role="group"
          aria-label="Explore the recorded input"
        >
          {MODES.map(({ id, label, Icon }) => (
            <button
              key={id}
              aria-pressed={view === id}
              onClick={() => choose(id)}
            >
              <Icon size={13} aria-hidden="true" />
              {label}
              {view === id ? (
                <i
                  key={`${id}-${sampleIndex}`}
                  className="study-progress"
                  aria-hidden="true"
                  data-running={running ? "true" : "false"}
                  data-playing={playing ? "true" : "false"}
                  style={{ "--dwell": `${current.dwell}ms` } as React.CSSProperties}
                />
              ) : null}
            </button>
          ))}
        </div>
        <button
          className="study-autoplay"
          aria-pressed={!playing}
          aria-label="Pause the automatic tour of the three views"
          title={playing ? "Pause the automatic tour" : "Resume the automatic tour"}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
        </button>
      </div>
      <div
        ref={stage}
        className="study-scene"
        data-view={view}
        onPointerEnter={() => setHolding(true)}
        onPointerLeave={() => setHolding(false)}
        onFocus={() => setHolding(true)}
        onBlur={() => setHolding(false)}
      >
        <div className="study-layer" data-active={view === "relief"} aria-hidden={view !== "relief"}>
          <Suspense
            fallback={<p className="study-loading">Building the pixel view…</p>}
          >
            {active ? (
              <PixelRelief src={record.image} running={view === "relief" && onScreen && pageVisible} />
            ) : (
              <img className="study-relief-poster" src={record.image} alt="Original source crop" />
            )}
          </Suspense>
        </div>
        <figure className="study-layer study-original" data-active={view === "original"} aria-hidden={view !== "original"}>
          <img
            src={record.image}
            width={Math.round(sourceW * zoom)}
            height={Math.round(sourceH * zoom)}
            alt={`Unchanged ${study.synthetic ? "synthetic" : "genuine handwritten"} numeric DEV crop`}
          />
          <figcaption>
            {sourceW} × {sourceH} px · shown at {Number.isInteger(zoom) ? zoom : zoom.toFixed(1)}× · unchanged source pixels
          </figcaption>
        </figure>
        <div className="study-layer" data-active={view === "scale"} aria-hidden={view !== "scale"}>
          <ScaleDiagram
            baseline={baseline}
            proposed={proposed}
            targetHeight={targetHeight}
            tone="light"
            narrow={stageWidth < 470}
          />
        </div>
      </div>
      <div className="study-scene-caption">
        {view === "relief" ? (
          <>
            <span>Source pixels / height follows ink</span>
            <span>One column per pixel</span>
          </>
        ) : view === "original" ? (
          <>
            <span>
              {study.synthetic ? "Synthetic" : "Handwritten"} numeric field
            </span>
            <span>Original pixels</span>
          </>
        ) : (
          <>
            <span>
              Recorded scale diagram · not a processed-image preview
            </span>
            <a
              href={study.responses.proposed.path}
              target="_blank"
              rel="noreferrer"
            >
              Open SVG ↗
            </a>
          </>
        )}
      </div>
      <div className="study-fork" aria-hidden="true">
        <span>Same frozen LoGo-HTR</span>
        <svg viewBox="0 0 600 52" preserveAspectRatio="none">
          <path
            d="M300 14v8M150 46V31q0-9 9-9h282q9 0 9 9v15"
            fill="none"
            stroke="currentColor"
          />
          <circle cx="150" cy="46" r="2" />
          <circle cx="450" cy="46" r="2" />
        </svg>
      </div>
      <div className="study-results" aria-label="Actual saved model readings">
        <div className="study-result baseline">
          <span className="study-method">
            <i />
            Baseline
          </span>
          <span className="study-dimensions">
            {baseline.model_input_shape.at(-1)} ×{" "}
            {baseline.model_input_shape.at(-2)} px input
          </span>
          <strong>{baseline.raw_text}</strong>
          <small>Parsed {baseline.parsed_value ?? "Not parsed"}</small>
        </div>
        <div className="study-result athn">
          <span className="study-method">
            <i />
            With ATHN{" "}
            <span className="study-scale-tag">
              {String(proposed.preprocessing.scale)}×
            </span>
          </span>
          <span className="study-dimensions">
            {proposed.model_input_shape.at(-1)} ×{" "}
            {proposed.model_input_shape.at(-2)} px input
          </span>
          <strong>
            {proposed.raw_text.split("").map((char, i) => (
              <span
                key={i}
                className={
                  char !== baseline.raw_text[i] ? "changed-reading" : ""
                }
              >
                {char}
              </span>
            ))}
          </strong>
          <small>Parsed {proposed.parsed_value ?? "Not parsed"}</small>
        </div>
      </div>
      <div className="study-source">
        <p>
          {study.synthetic ? "Synthetic" : "Genuine handwriting"} DEV example; not an accuracy claim. Relief shows pixels, not model attention.
        </p>
        <a
          href={study.responses.proposed.path}
          target="_blank"
          rel="noreferrer"
        >
          Inspect the recorded result{" "}
          <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}
