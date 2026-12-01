import { useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { Download, Library, Minus, Play, Plus, Square, UploadCloud } from "lucide-react";
import { api, ApiError } from "../../api/client";
import type { FieldResult, VerifyResult, CaptureRecord } from "../../api/results";
import type { useModelStatus } from "../../hooks/useModelStatus";
import { useCaptureContext, formatJson } from "../../hooks/useSavedCapture";
import { labSamples } from "../../lib/sampleLibrary";
import { recordRun } from "../../lib/sessionRuns";
import { FieldResultCard, OptionalComparison } from "./ResultDetails";
import { ChequeRoiEditor, roiField, roiToPixels, type Roi, type RoiField } from "./ChequeRoiEditor";
import { cropShapeProblem, imageSize } from "../../lib/inputCheck";
import { Drawer } from "../ui/Drawer";
import { publishLab, reasonCodes } from "../../lib/pipContext";

/** Upload limits from the API contract: PNG/JPEG, 8 MiB per file. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export function validateUpload(file: Pick<File, "type" | "size">): string | null {
  if (!["image/png", "image/jpeg"].includes(file.type)) return "Choose a PNG or JPEG image.";
  if (file.size > MAX_UPLOAD_BYTES) return "Choose an image of 8 MB or less.";
  if (!file.size) return "This image is empty.";
  return null;
}
function usePreview(file: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
function UploadField({ label, file, onFile, disabled, pipTarget }: {
  label: string; file: File | null; onFile: (f: File) => void; disabled: boolean; pipTarget?: string;
}) {
  return (
    <label className="lab-upload ws-upload" data-pip-target={pipTarget}>
      <UploadCloud size={18} />
      <strong>{label}</strong>
      <span>{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : "PNG or JPEG · up to 8 MB"}</span>
      <input
        type="file"
        accept="image/png,image/jpeg"
        aria-label={label}
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
function ResultDownload({ value, name }: { value: unknown; name: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [value]);
  return (
    <a className="button ghost" href={url} download={name}>
      <Download size={14} /> Download JSON
    </a>
  );
}
/** Zoomable view of an input image; zoom uses nearest-neighbour pixels. */
function ZoomPreview({ src, alt }: { src: string; alt: string }) {
  const [zoom, setZoom] = useState(1);
  useEffect(() => setZoom(1), [src]);
  return (
    <div className="ws-zoom-preview">
      <div className="ws-zoom-frame" data-zoom={zoom}>
        <img src={src} alt={alt} style={zoom > 1 ? { width: `${zoom * 100}%`, maxWidth: "none", maxHeight: "none" } : undefined} />
      </div>
      <div className="ws-zoom" role="group" aria-label="Zoom">
        <button className="icon-button" onClick={() => setZoom((z) => Math.max(1, z / 2))} disabled={zoom <= 1} aria-label="Zoom out"><Minus size={14} /></button>
        <span>{zoom === 1 ? "Fit" : `${zoom}×`}</span>
        <button className="icon-button" onClick={() => setZoom((z) => Math.min(8, z * 2))} disabled={zoom >= 8} aria-label="Zoom in"><Plus size={14} /></button>
      </div>
    </div>
  );
}
function ErrorPanel({ error }: { error: ApiError | Error }) {
  const api = error instanceof ApiError ? error : null;
  return (
    <div className="error-list" role="alert">
      <p>{error.message}</p>
      {api && (api.status || api.code || api.requestId) && (
        <p className="ws-muted">
          {api.status ? `HTTP ${api.status}` : ""}{api.code ? ` · ${api.code}` : ""}{api.requestId ? ` · request ${api.requestId}` : ""}
        </p>
      )}
      {api?.code === "busy" && <p>The server is processing another recognition. Try again manually in a moment.</p>}
      {api?.code === "inference_timeout" && (
        <p>The model call exceeded the server's time limit. It may still be running and keep the server busy; try again later. Baseline is usually faster on long written lines.</p>
      )}
      {api?.kind === "network" && <p>Start the backend, then use the recheck button in the header.</p>}
    </div>
  );
}

type Source = "sample" | "upload" | "cheque" | "crops";
type Stamp = { label: string; mode: string; at: string };

export function LiveLab({ kind }: { kind: "recognition" | "verification" }) {
  const system = useOutletContext<ReturnType<typeof useModelStatus>>(),
    capture = useCaptureContext();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [source, setSource] = useState<Source>(() =>
    kind === "recognition" ? (params.get("upload") ? "upload" : "sample") : "cheque",
  );
  const [sampleId, setSampleId] = useState(
    () => labSamples.find((s) => s.id === params.get("sample"))?.id ?? labSamples[0].id,
  );
  const [sheetId, setSheetId] = useState("sheet_flag");
  const [library, setLibrary] = useState(false);
  const sample = labSamples.find((s) => s.id === sampleId)!;
  const sheets = capture.manifest?.records.filter((r) => r.kind === "verification") ?? [];
  const sheet = sheets.find((r) => r.id === sheetId) ?? sheets[0];
  const [file, setFile] = useState<File | null>(null),
    [written, setWritten] = useState<File | null>(null),
    [cheque, setCheque] = useState<File | null>(null),
    [rois, setRois] = useState<Partial<Record<RoiField, Roi>>>({}),
    [chequeSize, setChequeSize] = useState<{ w: number; h: number } | null>(null),
    // Decoded sizes of uploaded crops, so a crop the model cannot take is refused here instead of failing on the server.
    [cropSizes, setCropSizes] = useState<Partial<Record<"field" | "written", { w: number; h: number }>>>({});
  const preview = usePreview(file), writtenPreview = usePreview(written);
  const [fieldType, setFieldType] = useState<"numeric" | "written">("numeric"),
    [mode, setMode] = useState<"baseline" | "proposed" | "both">(kind === "recognition" ? "both" : "proposed");
  const [busy, setBusy] = useState(false), [elapsed, setElapsed] = useState(0), [step, setStep] = useState("");
  const [error, setError] = useState<ApiError | Error | null>(null),
    [fresh, setFresh] = useState<Partial<Record<"baseline" | "proposed", FieldResult>>>({}),
    [verification, setVerification] = useState<VerifyResult | null>(null),
    [stamp, setStamp] = useState<Stamp | null>(null),
    [sentRois, setSentRois] = useState<Partial<Record<RoiField, ReturnType<typeof roiToPixels>>> | null>(null);
  const controller = useRef<AbortController | null>(null), running = useRef(false), output = useRef<HTMLElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(timer);
  }, [busy]);
  // Natural (EXIF-rotated) size of the cheque, for pixel checks.
  useEffect(() => {
    if (!cheque) { setChequeSize(null); return; }
    let live = true;
    createImageBitmap(cheque, { imageOrientation: "from-image" })
      .then((b) => { if (live) setChequeSize({ w: b.width, h: b.height }); b.close(); })
      .catch(() => live && setChequeSize(null));
    return () => { live = false; };
  }, [cheque]);
  /** Any change to input or method clears earlier results so they cannot be mistaken for the new request. */
  function reset() {
    setFresh({}); setVerification(null); setStamp(null); setSentRois(null); setError(null);
  }
  function chooseFile(value: File, slot: "field" | "written" | "cheque") {
    const message = validateUpload(value);
    if (message) { setError(new Error(message)); return; }
    reset();
    if (slot === "written") setWritten(value);
    else if (slot === "cheque") { setCheque(value); setRois({}); }
    else setFile(value);
    if (slot !== "cheque") {
      setCropSizes((s) => ({ ...s, [slot]: undefined }));
      imageSize(value).then((size) => setCropSizes((s) => ({ ...s, [slot]: size }))).catch(() => undefined);
    }
  }
  async function savedFile(record: Pick<CaptureRecord, "image">, signal: AbortSignal) {
    const response = await fetch(record.image!, { signal });
    if (!response.ok) throw new Error("Sample image is unavailable.");
    const blob = await response.blob();
    return new File([blob], record.image!.split("/").pop()!, { type: blob.type || "image/png" });
  }
  const verifyMode = mode === "both" ? "proposed" : mode;
  const ready = system.readiness === "ready";
  function inputProblem(): string | null {
    if (kind === "recognition") {
      if (source !== "upload") return null;
      if (!file) return "Choose a field crop first.";
      return cropSizes.field ? cropShapeProblem(cropSizes.field.w, cropSizes.field.h, "crop") : null;
    }
    if (source === "crops" && (!file || !written)) return "Choose both a figures crop and a words crop.";
    if (source === "crops") for (const [slot, what] of [["field", "figures crop"], ["written", "words crop"]] as const) {
      const s = cropSizes[slot];
      const problem = s && cropShapeProblem(s.w, s.h, what);
      if (problem) return problem;
    }
    if (source === "sample" && !sheet) return "The saved input is still loading.";
    if (source === "cheque") {
      if (!cheque) return "Upload a cheque image first.";
      // A box the model cannot take is reported as soon as it is drawn, before asking for the other box.
      if (chequeSize) for (const f of ["numeric", "written"] as const) {
        if (!rois[f]) continue;
        const px = roiToPixels(rois[f]!, chequeSize.w, chequeSize.h);
        const problem = cropShapeProblem(px.w, px.h, f === "numeric" ? "figures box" : "words box");
        if (problem) return problem;
      }
      if (!rois.numeric || !rois.written) return "Draw both boxes: the amount in figures and the amount in words.";
    }
    return null;
  }
  async function run() {
    if (running.current || !ready) return;
    const problem = inputProblem();
    if (problem) { setError(new Error(problem)); return; }
    running.current = true;
    const c = new AbortController();
    controller.current = c;
    reset();
    setBusy(true);
    setElapsed(0);
    try {
      if (kind === "recognition") {
        const input = source === "upload" ? file! : await savedFile(sample, c.signal);
        const label = source === "sample" ? sample.title : input.name;
        // Identical source bytes for both methods; the calls run one after another.
        for (const next of mode === "both" ? (["baseline", "proposed"] as const) : [mode]) {
          setStep(next === "baseline" ? "Reading with baseline" : "Reading with ATHN");
          const body = new FormData();
          body.append("image", input);
          body.append("mode", next);
          body.append("field_type", source === "sample" ? sample.field_type : fieldType);
          const result = await api.recognize(body, c.signal);
          if (c.signal.aborted) return;
          setFresh((old) => ({ ...old, [next]: result }));
          recordRun("recognition", label, result);
        }
        setStamp({ label, mode: mode === "both" ? "Baseline and ATHN" : mode === "baseline" ? "Baseline" : "ATHN", at: new Date().toLocaleTimeString() });
      } else {
        setStep("Reading figures, then words");
        const body = new FormData();
        body.append("mode", verifyMode);
        let label: string;
        if (source === "sample") {
          body.append("cheque_image", await savedFile(sheet, c.signal));
          body.append("numeric_roi", sheet.fields!.numeric_roi);
          body.append("written_roi", sheet.fields!.written_roi);
          label = sheet.description ?? sheet.id;
        } else if (source === "cheque") {
          body.append("cheque_image", cheque!);
          body.append("numeric_roi", roiField(rois.numeric!));
          body.append("written_roi", roiField(rois.written!));
          label = `${cheque!.name} (drawn boxes)`;
          if (chequeSize) setSentRois({
            numeric: roiToPixels(rois.numeric!, chequeSize.w, chequeSize.h),
            written: roiToPixels(rois.written!, chequeSize.w, chequeSize.h),
          });
        } else {
          body.append("numeric_image", file!);
          body.append("written_image", written!);
          label = `${file!.name} + ${written!.name}`;
        }
        const result = await api.verify(body, c.signal);
        if (c.signal.aborted) return;
        setVerification(result);
        recordRun("verification", label, result);
        setStamp({ label, mode: result.mode === "baseline" ? "Baseline" : "ATHN", at: new Date().toLocaleTimeString() });
      }
      requestAnimationFrame(() => output.current?.focus({ preventScroll: true }));
    } catch (e) {
      if (c.signal.aborted)
        setError(new Error("Stopped waiting. A model call that had already started may still finish on the server."));
      else {
        setError(e instanceof Error ? e : new Error("The request failed."));
        if (e instanceof ApiError && (e.kind === "network" || e.code === "model_unavailable")) void system.refresh();
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  const responses = fresh;
  const hasResult = kind === "recognition" ? Object.keys(responses).length > 0 : Boolean(verification);
  const problem = inputProblem();
  // Verification progress: each step is done only when its input really exists.
  const steps = kind === "recognition" ? [] : source === "cheque"
    ? [{ label: "Upload a cheque", done: Boolean(cheque) }, { label: "Draw both fields", done: Boolean(cheque && rois.numeric && rois.written) }, { label: "Compare amounts", done: Boolean(verification) }]
    : source === "crops"
      ? [{ label: "Figures crop", done: Boolean(file) }, { label: "Words crop", done: Boolean(written) }, { label: "Compare amounts", done: Boolean(verification) }]
      : [{ label: "Choose a recorded sheet", done: Boolean(sheet) }, { label: "Compare amounts", done: Boolean(verification) }];
  const current = steps.findIndex((s) => !s.done);
  const methods = mode === "both" ? (["baseline", "proposed"] as const) : [mode];
  const both = responses.baseline && responses.proposed;
  // Pip sees enumerations and codes only: never images, file names, raw text or amounts.
  const errorInfo = error instanceof ApiError ? { status: error.status, code: error.code } : error ? { status: null, code: "client_error" } : null;
  const resultInfo = kind === "verification"
    ? verification && { requestId: verification.request_id, decision: verification.decision, reasons: reasonCodes(verification.reasons),
        parseStatus: [verification.numeric.parse_status, verification.written.parse_status] }
    : hasResult ? { requestId: (responses.baseline ?? responses.proposed)?.request_id ?? null, reasons: [],
        parseStatus: (["baseline", "proposed"] as const).flatMap((m) => (responses[m] ? [responses[m]!.parse_status] : [])) } : null;
  useEffect(() => {
    publishLab({
      kind, source, mode: kind === "verification" ? verifyMode : mode, inputReady: !problem, busy,
      ...(source === "cheque" ? { boxes: { figures: Boolean(rois.numeric), words: Boolean(rois.written) } } : {}),
      lastError: errorInfo, result: resultInfo || null,
    });
  });
  useEffect(() => () => publishLab(null), []);
  useEffect(() => {
    const open = (e: Event) => { if ((e as CustomEvent).detail?.drawer === "sample-library" && kind === "recognition") setLibrary(true); };
    window.addEventListener("pip:open-drawer", open);
    return () => window.removeEventListener("pip:open-drawer", open);
  }, [kind]);
  const sources: { id: Source; label: string }[] = kind === "recognition"
    ? [{ id: "sample", label: "Sample library" }, { id: "upload", label: "Upload a crop" }]
    : [{ id: "cheque", label: "Full cheque" }, { id: "crops", label: "Two field crops" }, { id: "sample", label: "Sample library" }];
  return (
    <div className="ws-lab">
      <section className="ws-panel ws-lab-input" aria-labelledby={`${kind}-input-title`}>
        <div className="ws-panel-head">
          <h2 id={`${kind}-input-title`}>Input evidence</h2>
          <div className="segmented" role="group" aria-label="Input source" data-pip-target="lab.input-source">
            {sources.map((v) => (
              <button key={v.id} aria-pressed={source === v.id} disabled={busy} onClick={() => { setSource(v.id); reset(); }}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
        {steps.length > 0 && (
          <ol className="ws-steps" aria-label="Verification steps" data-pip-target="verify.steps">
            {steps.map((s, i) => (
              <li key={s.label} data-state={s.done ? "done" : i === current ? "current" : "todo"} aria-current={i === current ? "step" : undefined}>
                <span aria-hidden="true">{s.done ? "✓" : i + 1}</span>
                {s.label}
              </li>
            ))}
          </ol>
        )}

        {kind === "recognition" && source === "sample" && (
          <div className="ws-sample-picker">
            <label>
              <span>Sample</span>
              <select data-pip-target="recognize.sample" aria-label="Development sample" value={sample.id} disabled={busy}
                onChange={(e) => { const s = labSamples.find((x) => x.id === e.target.value)!; setSampleId(s.id); reset(); setMode(s.field_type === "written" ? "baseline" : "both"); }}>
                {labSamples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.synthetic ? "synthetic" : "handwritten"} · {s.field_type}
                  </option>
                ))}
              </select>
            </label>
            <button className="button ghost" onClick={() => setLibrary(true)} disabled={busy}>
              <Library size={14} /> Browse {labSamples.length}
            </button>
          </div>
        )}
        {kind === "recognition" && source === "upload" && (
          <UploadField label="Field crop" file={file} onFile={(f) => chooseFile(f, "field")} disabled={busy} />
        )}
        {kind === "verification" && source === "crops" && (
          <div className="ws-upload-pair">
            <UploadField label="Figures crop" file={file} onFile={(f) => chooseFile(f, "field")} disabled={busy} />
            <UploadField label="Words crop" file={written} onFile={(f) => chooseFile(f, "written")} disabled={busy} />
          </div>
        )}
        {kind === "verification" && source === "sample" && (
          <label className="ws-inline-select">
            <span>Recorded sheet</span>
            <select data-pip-target="verify.sample" aria-label="Verification sample" value={sheet?.id ?? ""} disabled={busy}
              onChange={(e) => { setSheetId(e.target.value); reset(); }}>
              {sheets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id === "sheet_flag" ? "Different amounts · genuine handwriting" : s.id === "sheet_accept" ? "Matching amounts · genuine handwriting" : "Unreadable words · synthetic input"}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === "verification" && source === "cheque" && (
          cheque ? (
            <>
              <ChequeRoiEditor file={cheque} rois={rois} onChange={(next) => { setRois(next); reset(); }} disabled={busy}
                onUseCrops={() => { setSource("crops"); reset(); }}
                onUseRecognition={() => navigate("/recognize?upload=1")} />
              <div className="ws-replace">
                <UploadField label="Replace cheque" file={cheque} onFile={(f) => chooseFile(f, "cheque")} disabled={busy} />
              </div>
            </>
          ) : (
            <UploadField pipTarget="verify.upload" label="Upload a cheque image" file={null} onFile={(f) => chooseFile(f, "cheque")} disabled={busy} />
          )
        )}

        {kind === "recognition" && (
          source === "sample" || preview ? (
            <ZoomPreview src={source === "sample" ? sample.image : preview} alt="Selected input pixels" />
          ) : (
            <div className="ws-empty-frame"><UploadCloud size={26} /><span>Your original pixels appear here.</span></div>
          )
        )}
        {kind === "verification" && source === "crops" && (preview || writtenPreview) && (
          <div className="ws-pair-previews">
            {preview && <ZoomPreview src={preview} alt="Figures crop" />}
            {writtenPreview && <ZoomPreview src={writtenPreview} alt="Words crop" />}
          </div>
        )}
        {kind === "verification" && source === "sample" && sheet?.image && <ZoomPreview src={sheet.image} alt="Recorded constructed DEV sheet" />}

        <div className="ws-settings">
          {kind === "recognition" && (
            <label>
              <span>Field type</span>
              <select data-pip-target="recognize.field-type" aria-label="Field type" value={source === "sample" ? sample.field_type : fieldType} disabled={busy || source === "sample"}
                onChange={(e) => { setFieldType(e.target.value as typeof fieldType); reset(); }}>
                <option value="numeric">Figures (numeric)</option>
                <option value="written">Words (English amount)</option>
              </select>
            </label>
          )}
          <label>
            <span>Preparation</span>
            <select data-pip-target="lab.mode" aria-label="Recognition preparation" value={kind === "verification" ? verifyMode : mode} disabled={busy}
              onChange={(e) => { setMode(e.target.value as typeof mode); reset(); }}>
              {kind === "recognition" && <option value="both">Compare both methods</option>}
              <option value="baseline">Baseline</option>
              <option value="proposed">ATHN</option>
            </select>
          </label>
          <div className="ws-run">
            <button className="button primary" data-pip-target={kind === "recognition" ? "recognize.run" : "verify.run"} onClick={() => void run()} disabled={busy || !ready || Boolean(problem)}>
              <Play size={15} />
              {kind === "recognition" ? "Run recognition" : "Compare amounts"}
            </button>
            {busy && (
              <button className="button secondary" onClick={() => controller.current?.abort()}>
                <Square size={12} /> Stop waiting
              </button>
            )}
          </div>
        </div>
        {busy && (
          <p className="ws-progress" role="status">
            {step} · {elapsed} s elapsed. Long written lines can take minutes on this CPU.
          </p>
        )}
        {ready && !busy && problem && <p className="ws-hint" role="status">{problem}</p>}
        {!ready && !busy && (
          <p className="ws-muted" role="status">
            Live requests are unavailable while the backend or model is not ready. Archived comparisons remain available.
          </p>
        )}
        {error && <ErrorPanel error={error} />}
        <p className="ws-footnote">
          Use synthetic or consented images only. Uploads are processed in memory and not stored.
          {kind === "recognition" ? " Compare both sends identical bytes, one method after the other." : " Both boxes are suggested from the layout and the ink; check them before comparing."}
        </p>
      </section>

      <section className="ws-panel ws-lab-output" ref={output} tabIndex={-1} aria-label="Model result" aria-live="polite" data-pip-target="lab.result">
        <div className="ws-panel-head">
          <h2>Result</h2>
          {stamp ? (
            <span className="capture-chip fresh" title={`Completed ${stamp.at}`}>Live · {stamp.mode} · {stamp.at}</span>
          ) : (
            <span className="capture-chip">{busy ? "Waiting for the model" : "No result for the current input"}</span>
          )}
        </div>
        {stamp && <p className="ws-stamp">For <strong>{stamp.label}</strong></p>}
        {kind === "recognition" ? (
          hasResult ? (
            <>
              {both && (
                // Derived only from the two responses shown below; no score or confidence is implied.
                <dl className="ws-compare-strip" aria-label="Baseline and ATHN compared" data-pip-target="recognize.compare-summary">
                  <div>
                    <dt>Raw text</dt>
                    <dd>{responses.baseline!.raw_text === responses.proposed!.raw_text ? "Same text from both methods" : "The methods read different text"}</dd>
                  </div>
                  <div>
                    <dt>Parsed value</dt>
                    <dd>
                      {responses.baseline!.parsed_value === null && responses.proposed!.parsed_value === null
                        ? "Neither reading parsed"
                        : responses.baseline!.parsed_value === responses.proposed!.parsed_value
                          ? `Both ${responses.baseline!.parsed_value}`
                          : "Values differ"}
                    </dd>
                  </div>
                  <div>
                    <dt>Total time</dt>
                    <dd>{responses.baseline!.latency_seconds.total.toFixed(2)} s → {responses.proposed!.latency_seconds.total.toFixed(2)} s</dd>
                  </div>
                </dl>
              )}
              <div className="ws-result-grid">
                {(["baseline", "proposed"] as const).map((m) => responses[m] && (
                  <FieldResultCard key={m} title={m === "baseline" ? "Baseline" : "With ATHN"} result={responses[m]!} compact />
                ))}
              </div>
              <div className="ws-result-foot">
                <span className="ws-muted">Raw text is shown unchanged; a null parsed value stays unresolved.</span>
                <ResultDownload name="chequeverify-recognition.json" value={{ source: "live", sample: source === "sample" ? sample.source_id : undefined, responses }} />
              </div>
            </>
          ) : (
            <div className="ws-empty-result">
              <strong>A reading, with its evidence.</strong>
              <p>Run the model to see the raw text, the strict parsed value and the measured time.</p>
              <div className="ws-slots">
                {methods.map((m) => (
                  <div key={m} className={`ws-slot ${m}`}>
                    <h3>{m === "baseline" ? "Baseline" : "With ATHN"}</h3>
                    <dl>
                      <div><dt>Raw text</dt><dd>—</dd></div>
                      <div><dt>Parsed value</dt><dd>—</dd></div>
                      <div><dt>Total time</dt><dd>—</dd></div>
                    </dl>
                    <small>{busy ? "Waiting for the model" : "Not run yet"}</small>
                  </div>
                ))}
              </div>
            </div>
          )
        ) : verification ? (
          <>
            <div className={`lab-decision ws-decision-block ${verification.decision}`}>
              <span aria-hidden="true">{verification.decision === "accept" ? "=" : verification.decision === "flag" ? "≠" : "?"}</span>
              <div>
                <h3>{verification.decision === "accept" ? "Amounts agree" : verification.decision === "flag" ? "Amounts differ" : "Needs human review"}</h3>
                {verification.reasons.map((r) => <p key={r}>{r}</p>)}
              </div>
            </div>
            <div className="ws-result-grid">
              <FieldResultCard title="Amount in figures" result={verification.numeric} compact />
              <FieldResultCard title="Amount in words" result={verification.written} compact />
            </div>
            <OptionalComparison numeric={verification.numeric} written={verification.written} />
            <dl className="ws-facts inline">
              <div><dt>Preparation</dt><dd>{verification.mode === "baseline" ? "Baseline" : "ATHN"}</dd></div>
              <div><dt>Total time</dt><dd>{verification.total_latency_seconds.toFixed(2)} s</dd></div>
              <div><dt>Request</dt><dd><code>{verification.request_id}</code></dd></div>
            </dl>
            <p className="authenticity-notice">{verification.notice}</p>
            <details className="ws-details">
              <summary>Request details and original JSON</summary>
              {verification.rois && (
                <div className="ws-roi-check">
                  <p>Server crop boxes (pixels):</p>
                  <ul>
                    {(["numeric", "written"] as const).map((f) => {
                      const server = verification.rois![`${f}_px`], sent = sentRois?.[f];
                      const same = sent && server && sent.x0 === server[0] && sent.y0 === server[1] && sent.x1 === server[2] && sent.y1 === server[3];
                      return (
                        <li key={f}>
                          {f === "numeric" ? "Figures" : "Words"}: [{server.join(", ")}]
                          {sent && (same ? " · matches the preview" : ` · preview was [${sent.x0}, ${sent.y0}, ${sent.x1}, ${sent.y1}]`)}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              <pre>{formatJson(verification)}</pre>
            </details>
            <div className="ws-result-foot">
              <span className="ws-muted">Agreement compares values. It does not establish authenticity.</span>
              <ResultDownload name="chequeverify-verification.json" value={verification} />
            </div>
          </>
        ) : (
          <div className="ws-empty-result">
            <strong>Agreement needs both readings.</strong>
            <p>The comparison appears once each field has been read and parsed by the model.</p>
          </div>
        )}
      </section>

      <Drawer open={library} title="Sample library" onClose={() => setLibrary(false)}>
        <ul className="ws-sample-list">
          {labSamples.map((s) => (
            <li key={s.id}>
              <button
                aria-pressed={s.id === sample.id}
                onClick={() => { setSampleId(s.id); setSource("sample"); reset(); setMode(s.field_type === "written" ? "baseline" : "both"); setLibrary(false); }}
              >
                <img src={s.image} alt="" />
                <span>
                  <strong>{s.title}</strong>
                  <small>{s.synthetic ? "Synthetic" : "Genuine handwriting"} · {s.field_type} · DEV</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="ws-footnote">Constructed DEV examples, not accuracy evidence.</p>
      </Drawer>
    </div>
  );
}
