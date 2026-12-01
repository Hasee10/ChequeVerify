import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Minus, Plus, RotateCcw, Scan, WandSparkles } from "lucide-react";
import { suggestFromBitmap } from "../../lib/fieldSuggest";
import { classifyChequeImage } from "../../lib/inputCheck";

/** Normalised [x0, y0, x1, y1] against the EXIF-rotated image, as the API expects. */
export type Roi = [number, number, number, number];
export type RoiField = "numeric" | "written";
export const ROI_LABELS: Record<RoiField, string> = { numeric: "Amount in figures", written: "Amount in words" };
/** Smallest box side accepted here, in source pixels (the server applies its own check). */
export const MIN_ROI_PX = 8;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** Integer source-pixel rectangle covered by a normalised ROI. */
/** Python's round(): nearest integer, exact halves go to the even neighbour. */
export function roundHalfEven(v: number) {
  const f = Math.floor(v), d = v - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
}
const quantise = (v: number) => Math.round(v * 1e6) / 1e6;
/** Pixel box the backend will crop: same 6-decimal values it receives, same rounding as backend/app.py crop(). */
export function roiToPixels(roi: Roi, width: number, height: number) {
  const [a, b, c, d] = roi.map(quantise);
  const x0 = roundHalfEven(a * width), y0 = roundHalfEven(b * height);
  const x1 = roundHalfEven(c * width), y1 = roundHalfEven(d * height);
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
/** The JSON string sent as numeric_roi / written_roi. */
export function roiField(roi: Roi) {
  return JSON.stringify(roi.map(quantise));
}
export function normaliseRoi(a: { x: number; y: number }, b: { x: number; y: number }): Roi {
  return [clamp(Math.min(a.x, b.x)), clamp(Math.min(a.y, b.y)), clamp(Math.max(a.x, b.x)), clamp(Math.max(a.y, b.y))];
}

type Drag =
  | { kind: "draw"; field: RoiField; start: { x: number; y: number } }
  | { kind: "move"; field: RoiField; start: { x: number; y: number }; roi: Roi }
  | { kind: "resize"; field: RoiField; corner: 0 | 1 | 2 | 3; roi: Roi };

function RoiPreview({ bitmap, roi, field }: { bitmap: ImageBitmap; roi: Roi | undefined; field: RoiField }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const px = roi ? roiToPixels(roi, bitmap.width, bitmap.height) : null;
  useEffect(() => {
    const c = canvas.current;
    if (!c || !px || px.w < 1 || px.h < 1) return;
    // Exactly the source pixels the server will crop; scaled for display only.
    const scale = Math.min(1, 260 / px.w, 90 / px.h) || 1;
    c.width = Math.max(1, Math.round(px.w * Math.max(scale, Math.min(4, 90 / px.h))));
    c.height = Math.max(1, Math.round(c.width * px.h / px.w));
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, px.x0, px.y0, px.w, px.h, 0, 0, c.width, c.height);
  }, [bitmap, px?.x0, px?.y0, px?.w, px?.h]);
  return (
    <figure className={`ws-roi-preview ${field}`}>
      <figcaption>
        <span>{ROI_LABELS[field]}</span>
        <small>{px ? `${px.w} × ${px.h} px · x ${px.x0}, y ${px.y0}` : "Not drawn yet"}</small>
      </figcaption>
      {px ? <canvas ref={canvas} aria-label={`Preview of the ${ROI_LABELS[field].toLowerCase()} pixels to be sent`} /> : <div className="ws-roi-empty">Draw this box on the cheque</div>}
    </figure>
  );
}

export function ChequeRoiEditor({ file, rois, onChange, disabled, onUseCrops, onUseRecognition }: {
  file: File;
  rois: Partial<Record<RoiField, Roi>>;
  onChange: (next: Partial<Record<RoiField, Roi>>) => void;
  disabled?: boolean;
  /** Switch this page to two separate field crops (offered when the image looks like a single field). */
  onUseCrops?: () => void;
  /** Go to single-field recognition (offered when the image looks like a single field). */
  onUseRecognition?: () => void;
}) {
  const [url, setUrl] = useState("");
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState("");
  const [active, setActive] = useState<RoiField>("numeric");
  const [zoom, setZoom] = useState(1);
  const [viewW, setViewW] = useState(600);
  const stage = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Roi | null>(null);
  const [suggestNote, setSuggestNote] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next); setBitmap(null); setError(""); setZoom(1); setSuggestNote("");
    let cancelled = false;
    // The decoded bitmap follows EXIF orientation, like the server's crop.
    createImageBitmap(file, { imageOrientation: "from-image" })
      .then((b) => { if (!cancelled) setBitmap(b); else b.close(); })
      .catch(() => { if (!cancelled) setError("This image could not be decoded in the browser."); });
    return () => { cancelled = true; URL.revokeObjectURL(next); };
  }, [file]);
  useEffect(() => () => bitmap?.close(), [bitmap]);
  // Place suggested boxes once per new image, only when the user has not drawn any yet.
  const suggest = (b: ImageBitmap) => {
    const s = suggestFromBitmap(b);
    const next = { ...(s.numeric ? { numeric: s.numeric } : {}), ...(s.written ? { written: s.written } : {}) };
    const found = Object.keys(next).length;
    const base = found === 2 ? "Boxes suggested automatically. Check that each one holds only its amount, adjust if needed, then compare."
      : found === 1 ? `Only the ${s.numeric ? "figures" : "words"} box could be suggested. Draw the other one.`
      : "No boxes could be suggested for this image. Draw them by hand.";
    setSuggestNote(s.numericSingleSmallMark
      ? `${base} The figures box holds a single small mark: fine if the amount is one digit, otherwise it may be a fragment of a word, so redraw it.`
      : base);
    if (found) onChange(next);
  };
  const shape = bitmap ? classifyChequeImage(bitmap.width, bitmap.height) : null;
  // Cheque layout priors make no sense on a single field, so nothing is placed automatically then (the user can still
  // draw both boxes or press Suggest boxes).
  useEffect(() => {
    if (bitmap && !disabled && !rois.numeric && !rois.written && classifyChequeImage(bitmap.width, bitmap.height).kind === "cheque") suggest(bitmap);
  }, [bitmap]); // eslint-disable-line
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setViewW(Math.max(200, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [bitmap]);
  // Advance to the field that still needs a box.
  useEffect(() => { if (rois[active] && !rois[active === "numeric" ? "written" : "numeric"]) setActive(active === "numeric" ? "written" : "numeric"); }, [rois]); // eslint-disable-line
  if (error) return <div className="error-list" role="alert">{error}</div>;
  if (!bitmap) return <p className="ws-muted" role="status">Decoding the cheque image…</p>;
  const viewH = 300;
  const fit = Math.min((viewW - 2) / bitmap.width, viewH / bitmap.height);
  const scale = fit * zoom;
  const point = (e: ReactPointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };
  const minW = MIN_ROI_PX / bitmap.width, minH = MIN_ROI_PX / bitmap.height;
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    const target = e.target as HTMLElement, field = target.closest<HTMLElement>("[data-field]")?.dataset.field as RoiField | undefined;
    const corner = target.dataset.corner;
    const p = point(e);
    if (field && corner !== undefined) drag.current = { kind: "resize", field, corner: Number(corner) as 0 | 1 | 2 | 3, roi: rois[field]! };
    else if (field) drag.current = { kind: "move", field, start: p, roi: rois[field]! };
    else drag.current = { kind: "draw", field: active, start: p };
    if (field) setActive(field);
    stage.current!.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    let next: Roi;
    if (d.kind === "draw") next = normaliseRoi(d.start, p);
    else if (d.kind === "move") {
      const dx = clamp(p.x - d.start.x, -d.roi[0], 1 - d.roi[2]), dy = clamp(p.y - d.start.y, -d.roi[1], 1 - d.roi[3]);
      next = [d.roi[0] + dx, d.roi[1] + dy, d.roi[2] + dx, d.roi[3] + dy];
    } else {
      const fixed = { x: d.corner === 0 || d.corner === 3 ? d.roi[2] : d.roi[0], y: d.corner === 0 || d.corner === 1 ? d.roi[3] : d.roi[1] };
      next = normaliseRoi(fixed, p);
    }
    setDraft(next);
    if (d.kind !== "draw") onChange({ ...rois, [d.field]: next });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === "draw" && draft && draft[2] - draft[0] >= minW && draft[3] - draft[1] >= minH)
      onChange({ ...rois, [d.field]: draft });
    setDraft(null);
  };
  const key = (field: RoiField) => (e: React.KeyboardEvent) => {
    const roi = rois[field];
    if (!roi || disabled) return;
    const step = (e.altKey ? 0.002 : 0.01);
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const next: Roi = e.shiftKey
      ? [roi[0], roi[1], clamp(roi[2] + d[0], roi[0] + minW), clamp(roi[3] + d[1], roi[1] + minH)]
      : (() => { const dx = clamp(d[0], -roi[0], 1 - roi[2]), dy = clamp(d[1], -roi[1], 1 - roi[3]); return [roi[0] + dx, roi[1] + dy, roi[2] + dx, roi[3] + dy] as Roi; })();
    onChange({ ...rois, [field]: next });
  };
  const box = (field: RoiField, roi: Roi, ghost = false) => (
    <div
      key={field + (ghost ? "-draft" : "")}
      // Keep the label inside the image near its right or top edge, so it never adds scrollable overflow.
      className={`ws-roi-box ${field}${ghost ? " draft" : ""}${active === field ? " active" : ""}${roi[0] > 0.8 ? " edge-right" : ""}${roi[1] < 0.12 ? " edge-top" : ""}`}
      data-field={ghost ? undefined : field}
      style={{ left: `${roi[0] * 100}%`, top: `${roi[1] * 100}%`, width: `${(roi[2] - roi[0]) * 100}%`, height: `${(roi[3] - roi[1]) * 100}%` }}
      tabIndex={ghost ? -1 : 0}
      role={ghost ? undefined : "group"}
      aria-label={ghost ? undefined : `${ROI_LABELS[field]} box. Arrow keys move it; Shift and arrows resize it.`}
      onKeyDown={ghost ? undefined : key(field)}
    >
      <span>{field === "numeric" ? "Figures" : "Words"}</span>
      {!ghost && [0, 1, 2, 3].map((c) => <i key={c} data-corner={c} className={`c${c}`} />)}
    </div>
  );
  return (
    <div className="ws-roi-editor">
      <div className="ws-roi-toolbar">
        <div className="segmented" role="group" aria-label="Box to draw" data-pip-target="verify.box-toggle">
          {(["numeric", "written"] as const).map((f) => (
            <button key={f} aria-pressed={active === f} onClick={() => setActive(f)} disabled={disabled}>
              <Scan size={13} /> {f === "numeric" ? "Figures box" : "Words box"} {rois[f] ? "✓" : ""}
            </button>
          ))}
        </div>
        <div className="ws-zoom" role="group" aria-label="Zoom">
          <button className="icon-button" onClick={() => setZoom((z) => Math.max(1, z / 2))} disabled={zoom <= 1} aria-label="Zoom out"><Minus size={14} /></button>
          <span>{zoom === 1 ? "Fit" : `${zoom}×`}</span>
          <button className="icon-button" onClick={() => setZoom((z) => Math.min(8, z * 2))} disabled={zoom >= 8} aria-label="Zoom in" data-pip-target="verify.zoom"><Plus size={14} /></button>
          <button className="button ghost" onClick={() => suggest(bitmap)} disabled={disabled} data-pip-target="verify.suggest"
            title="Place both boxes from the cheque layout and the ink on the image. Always check them.">
            <WandSparkles size={13} /> Suggest boxes
          </button>
          <button className="button ghost" onClick={() => onChange({ ...rois, [active]: undefined })} disabled={disabled || !rois[active]}>
            <RotateCcw size={13} /> Redraw {active === "numeric" ? "figures" : "words"}
          </button>
        </div>
      </div>
      {shape?.kind === "single_field" && (
        <div className="ws-single-field" role="alert" data-pip-target="verify.single-field">
          <p>
            <strong>This looks like a single field, not a whole cheque</strong> ({bitmap.width} × {bitmap.height} px,
            {shape.reason === "wide" ? ` ${shape.aspect.toFixed(1)} times wider than tall` : " less than 120 px tall"}).
            Boxes were not suggested, because the cheque layout would pick parts of the same line as figures and words.
          </p>
          <p>For one amount, use Amount recognition. To compare amounts, upload the figures and the words as two crops.
            If this really is a whole cheque, draw both boxes yourself.</p>
          <div className="ws-single-field-actions">
            {onUseRecognition && <button className="button" onClick={onUseRecognition} disabled={disabled}>Open Amount recognition</button>}
            {onUseCrops && <button className="button" onClick={onUseCrops} disabled={disabled}>Use two field crops</button>}
          </div>
        </div>
      )}
      <div className="ws-roi-view" ref={view} style={{ height: viewH }}>
        <div
          ref={stage}
          className="ws-roi-stage"
          style={{ width: bitmap.width * scale, height: bitmap.height * scale, cursor: disabled ? "default" : "crosshair" }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <img src={url} alt="Uploaded cheque; draw a box around each amount field" draggable={false} />
          {(Object.entries(rois) as [RoiField, Roi | undefined][]).map(([f, r]) => r && box(f, r))}
          {draft && drag.current?.kind === "draw" && box(drag.current.field, draft, true)}
        </div>
      </div>
      {suggestNote && <p className="ws-suggest-note" role="status">{suggestNote}</p>}
      <p className="ws-footnote">
        {bitmap.width} × {bitmap.height} px after EXIF orientation · drag to draw the {active === "numeric" ? "figures" : "words"} box; drag a box to move it, its corners to resize. Keep each box tight to the handwriting: a few extra pixels of margin can change what the model reads. Suggested boxes come from the layout and the ink, not from the recognition model; on synthetic cheques both were usable about 6 times in 10, so always check them.
      </p>
      <div className="ws-roi-previews">
        <RoiPreview bitmap={bitmap} roi={rois.numeric} field="numeric" />
        <RoiPreview bitmap={bitmap} roi={rois.written} field="written" />
      </div>
    </div>
  );
}
