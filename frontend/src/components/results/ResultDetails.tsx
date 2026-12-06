import type {
  FieldResult,
  CaptureRecord,
  CaptureManifest,
} from "../../api/results";
import { formatJson } from "../../hooks/useSavedCapture";
import { diagnoseField } from "../../lib/fieldDiagnosis";
import { amountSegmentationEnabled, decimalToCents, segmentAmountText } from "../../lib/amountWords";

/** Why an unparsed field failed (crop, recognition or strict parser). Display only. */
export function FieldDiagnosisNote({ result }: { result: FieldResult }) {
  const d = diagnoseField(result);
  if (!d) return null;
  return <p className={`field-diagnosis ${d.category}`} data-diagnosis={d.category}><strong>{d.title}</strong>{d.detail}</p>;
}

/** Optional amount-word segmentation (evaluation builds only). Never replaces the raw text, value or decision. */
export function OptionalNormalisation({ result }: { result: FieldResult }) {
  if (!amountSegmentationEnabled() || result.field_type !== "written" || result.parse_status === "parsed") return null;
  const s = segmentAmountText(result.raw_text ?? "");
  if (s.status === "unique")
    return (
      <p className="field-normalised" data-normalisation="unique">
        Optional normalisation, evaluation only and not used in the decision: spaces inserted into the raw text give
        “{s.normalised}” = <strong>{s.value}</strong> (the only valid reading under the strict grammar).
      </p>
    );
  if (s.status === "ambiguous")
    return <p className="field-normalised" data-normalisation="ambiguous">Optional normalisation refused: {s.interpretations.length} valid readings ({s.interpretations.join(" | ")}).</p>;
  return null;
}

/** Optional comparison: only when the figures parsed AND the words have a unique optional reading. Never the decision. */
export function OptionalComparison({ numeric, written }: { numeric: FieldResult; written: FieldResult }) {
  if (!amountSegmentationEnabled() || numeric.parsed_value === null || written.parse_status === "parsed") return null;
  const s = segmentAmountText(written.raw_text ?? "");
  const figures = decimalToCents(numeric.parsed_value);
  if (s.status !== "unique" || figures === null) return null;
  const agree = figures === s.cents; // integer cents: no floating-point comparison
  return (
    <p className="field-normalised" data-optional-comparison={agree ? "agree" : "differ"}>
      Optional comparison, evaluation only: figures {numeric.parsed_value} and normalised words {s.value} would
      {agree ? " agree" : " differ"}. The decision above is unchanged.
    </p>
  );
}
export function FieldResultCard({
  result,
  title,
  compact = false,
}: {
  result: FieldResult;
  title: string;
  compact?: boolean;
}) {
  if (compact)
    return (
      <article className="field-result-card compact-result">
        <div className="result-card-title">
          <h3>{title}</h3>
          <span className="parse-indicator">{result.parse_status}</span>
        </div>
        <p className="result-label">Parsed value</p>
        <div className="compact-value">
          {result.parsed_value ?? "Not parsed"}
        </div>
        <p className="result-label">Raw model text</p>
        <pre className="compact-raw">{result.raw_text || "(empty output)"}</pre>
        <FieldDiagnosisNote result={result} />
        <OptionalNormalisation result={result} />
        <p className="compact-timing">
          Inference{" "}
          <strong>{String(result.latency_seconds.inference)} s</strong> · Total{" "}
          {String(result.latency_seconds.total)} s
          <br />
          Preprocessing {String(result.latency_seconds.preprocess)} s
        </p>
        <details className="response-detail">
          <summary>Model details</summary>
          <p>Mode: {result.mode}</p>
          <p>
            Model score (uncalibrated, not confidence):{" "}
            {String(result.beam_log_probability)}
          </p>
          <p>Input shape: {JSON.stringify(result.model_input_shape)}</p>
          <pre>
            {formatJson({
              preprocessing: result.preprocessing,
              latency_seconds: result.latency_seconds,
              image: result.image ?? null,
              request_id: result.request_id ?? null,
            })}
          </pre>
        </details>
      </article>
    );
  return (
    <article className="field-result-card">
      <div className="result-card-title">
        <h3>{title}</h3>
        <span className="capture-chip">{result.mode}</span>
      </div>
      <p className="result-label">Raw model text</p>
      <pre className="raw-output">
        {result.raw_text === "" ? (
          <span className="empty-output">(empty output)</span>
        ) : (
          result.raw_text
        )}
      </pre>
      <dl className="parsed-values">
        <div>
          <dt>Parsed value</dt>
          <dd>{result.parsed_value ?? "Not parsed"}</dd>
        </div>
        <div>
          <dt>Parse status</dt>
          <dd>{result.parse_status}</dd>
        </div>
      </dl>
      <FieldDiagnosisNote result={result} />
      <OptionalNormalisation result={result} />
      <div className="latency-grid">
        {Object.entries(result.latency_seconds).map(([key, value]) => (
          <div key={key}>
            <span>{key.replace("_", " ")}</span>
            <strong>{String(value)} s</strong>
          </div>
        ))}
      </div>
      <details className="response-detail">
        <summary>Preprocessing & model details</summary>
        <p>Model score (uncalibrated): {String(result.beam_log_probability)}</p>
        <p>Input shape: {JSON.stringify(result.model_input_shape)}</p>
        {result.image && (
          <p>
            Image: {result.image.width} × {result.image.height} px
          </p>
        )}
        <pre>{formatJson(result.preprocessing)}</pre>
      </details>
    </article>
  );
}
export function CaptureProvenance({
  record,
  manifest,
}: {
  record: CaptureRecord;
  manifest: CaptureManifest;
}) {
  return (
    <details className="capture-provenance">
      <summary>Capture provenance & original JSON</summary>
      <dl>
        <dt>Saved request</dt>
        <dd>
          {record.method} {record.endpoint} · HTTP {record.http_status}
        </dd>
        <dt>Captured (UTC)</dt>
        <dd>{record.captured_at}</dd>
        <dt>Request ID</dt>
        <dd>
          <code>{record.request_id}</code>
        </dd>
        <dt>Checkpoint SHA-256</dt>
        <dd>
          <code>{manifest.checkpoint_sha256}</code>
        </dd>
        <dt>Response SHA-256</dt>
        <dd>
          <code>{record.response_sha256}</code>
        </dd>
        {record.image_sha256 && (
          <>
            <dt>Input image SHA-256</dt>
            <dd>
              <code>{record.image_sha256}</code>
            </dd>
          </>
        )}
        {record.licences && (
          <>
            <dt>Source licences</dt>
            <dd>{record.licences.join("; ")}</dd>
          </>
        )}
      </dl>
      <a href={record.response} download>
        Download the original saved JSON
      </a>
    </details>
  );
}
