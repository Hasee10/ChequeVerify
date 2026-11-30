import { useOutletContext, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Cpu,
  Download,
  FileJson,
  Library,
  RefreshCw,
  ScanLine,
  TextSearch,
  Trash2,
} from "lucide-react";
import type { useModelStatus } from "../hooks/useModelStatus";
import { useCaptureContext, formatJson } from "../hooks/useSavedCapture";
import type { BenchmarkResult } from "../api/results";
import { useSessionRuns, sessionStats, clearRuns, type SessionRun } from "../lib/sessionRuns";
import { labSamples } from "../lib/sampleLibrary";
import { ResearchHighlights } from "../components/research/BenchmarkVisuals";
import { Drawer } from "../components/ui/Drawer";

const decisionText = { accept: "Amounts agree", flag: "Amounts differ", review: "Human review" } as const;
/** Four library crops for the Live Lab panel: two genuine, two synthetic, one of them a written amount. */
const specimens = ["digit-string-02", "synthetic-02", "written-02", "handwriting"]
  .map((id) => labSamples.find((s) => s.id === id))
  .filter((s): s is (typeof labSamples)[number] => Boolean(s));
const seconds = (r: SessionRun) =>
  "decision" in r.result ? r.result.total_latency_seconds : r.result.latency_seconds.total;

/** Compact log of this tab's live requests (no images are kept). */
export function ActivityTable({ runs, compact = false }: { runs: SessionRun[]; compact?: boolean }) {
  return (
    <div className="ws-table-wrap">
      <table className={`ws-table${compact ? " compact" : ""}`}>
        <thead>
          <tr>
            <th scope="col">Request</th>
            <th scope="col">Input</th>
            <th scope="col">Method</th>
            <th scope="col">Result</th>
            <th scope="col" className="num">{compact ? "Time" : "Backend time"}</th>
            {!compact && <th scope="col" className="num">Completed</th>}
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id}>
              <td>{r.kind === "verification" ? "Verification" : "Recognition"}</td>
              <th scope="row" title={r.source}>{r.source}</th>
              <td>{r.result.mode === "baseline" ? "Baseline" : "ATHN"}</td>
              <td>
                {"decision" in r.result ? (
                  <span className={`ws-decision ${r.result.decision}`}>{decisionText[r.result.decision]}</span>
                ) : (
                  <>
                    <code>{r.result.raw_text || "(empty)"}</code>{" "}
                    <span className="ws-muted">→ {r.result.parsed_value ?? "not parsed"}</span>
                  </>
                )}
              </td>
              <td className="num">{seconds(r).toFixed(2)} s</td>
              {!compact && (
                <td className="num">
                  {new Date(r.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Dashboard() {
  const system = useOutletContext<ReturnType<typeof useModelStatus>>(),
    capture = useCaptureContext();
  const runs = useSessionRuns(),
    stats = sessionStats(runs);
  const benchmark = capture.responses.benchmark as BenchmarkResult | undefined;
  const [download, setDownload] = useState("");
  const [drawer, setDrawer] = useState<"activity" | "samples" | "provenance" | null>(null);
  // Pip may ask to open a read-only drawer; nothing else.
  useEffect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent).detail?.drawer;
      if (d === "samples" || d === "activity" || d === "provenance") setDrawer(d);
    };
    window.addEventListener("pip:open-drawer", open);
    return () => window.removeEventListener("pip:open-drawer", open);
  }, []);
  useEffect(() => {
    const next = URL.createObjectURL(
      new Blob([JSON.stringify(runs, null, 2)], { type: "application/json" }),
    );
    setDownload(next);
    return () => URL.revokeObjectURL(next);
  }, [runs]);
  const ready = system.readiness === "ready";
  const proposed = system.info?.modes.proposed.config;
  return (
    <div className="ws-page ws-dashboard">
      <header className="ws-head">
        <div>
          <p className="eyebrow">CHEQUEVERIFY / OBSERVATION DESK</p>
          <h1>Your evidence. In focus.</h1>
        </div>
        <section className="ws-kpis" aria-label="Live session indicators" data-pip-target="dashboard.kpis">
          <div>
            <span>Live requests</span>
            <strong>{stats.requests}</strong>
            <small>Completed in this tab</small>
          </div>
          <div>
            <span>Fields parsed</span>
            <strong>
              {stats.parsed}
              <em> / {stats.fields}</em>
            </strong>
            <small>Strict parse, not accuracy</small>
          </div>
          <div>
            <span>Human review</span>
            <strong>{stats.review}</strong>
            <small>Live verification decisions</small>
          </div>
          <div>
            <span>Mean backend time</span>
            <strong>
              {stats.meanSeconds === null ? "—" : stats.meanSeconds.toFixed(2)}
              {stats.meanSeconds !== null && <em> s</em>}
            </strong>
            <small>{stats.meanSeconds === null ? "No live request yet" : "Measured per request"}</small>
          </div>
        </section>
      </header>

      <div className="ws-row ws-row-launch">
        <section className="ws-panel ws-launch" aria-labelledby="ws-launch-title">
          <div className="ws-launch-copy">
            <p className="eyebrow">THE LIVE LAB</p>
            <h2 id="ws-launch-title">Give the model something new to read.</h2>
            <p>
              {ready
                ? "The model is ready. Each request runs the frozen checkpoint on this machine."
                : "Live requests need the backend. Archived comparisons and research remain available."}
            </p>
          </div>
          {/* Real DEV crops from the sample library; each opens in Amount recognition. */}
          <ul className="ws-specimens" aria-label="Development samples">
            {specimens.map((s) => (
              <li key={s.id}>
                <Link to={`/recognize?sample=${s.id}`} title={`Open ${s.title} in Amount recognition`}>
                  <span className="ws-specimen-paper"><img src={s.image} alt="" /></span>
                  <span className="ws-specimen-meta">
                    <strong>{s.title}</strong>
                    <small>{s.synthetic ? "Synthetic" : "Genuine handwriting"} · {s.field_type}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="ws-launch-actions">
            <Link className="button primary" to="/verify" data-pip-target="dashboard.verify">
              <ScanLine size={17} /> Verify a cheque
            </Link>
            <Link className="button primary alt" to="/recognize" data-pip-target="dashboard.recognise">
              <TextSearch size={17} /> Recognise a field
            </Link>
            <button className="button ghost" onClick={() => setDrawer("samples")}>
              <Library size={16} /> Sample library · {labSamples.length}
            </button>
          </div>
        </section>
        <section className="ws-panel ws-engine" aria-labelledby="ws-engine-title">
          <div className="ws-panel-head">
            <h2 id="ws-engine-title">Recognition engine</h2>
            <Cpu size={18} aria-hidden="true" />
          </div>
          <dl className="ws-facts">
            <div>
              <dt>Model</dt>
              <dd>LoGo-HTR · frozen checkpoint</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd className="ws-state" data-state={system.readiness}>
                {system.readiness === "ready"
                  ? "Ready"
                  : system.readiness === "loading"
                    ? "Checking…"
                    : system.readiness === "offline"
                      ? "Backend offline"
                      : system.readiness === "unavailable"
                        ? "Model unavailable"
                        : "Connection error"}
              </dd>
            </div>
            <div>
              <dt>Parameters</dt>
              <dd>{system.info?.parameter_count?.toLocaleString("en-US") ?? "—"}</dd>
            </div>
            <div>
              <dt>Device</dt>
              <dd>{system.info?.device?.toUpperCase() ?? "—"}</dd>
            </div>
            <div>
              <dt>Preparation</dt>
              <dd>
                Baseline · ATHN
                {proposed ? ` (target ${proposed.target} px)` : ""}
                {system.info ? <span className="ws-muted"> · default {system.info.default_mode === "proposed" ? "ATHN" : "Baseline"}</span> : null}
              </dd>
            </div>
            <div>
              <dt>Checkpoint</dt>
              <dd>
                {system.info ? (
                  <code title={system.info.checkpoint_sha256}>sha256 {system.info.checkpoint_sha256.slice(0, 12)}…</code>
                ) : "—"}
              </dd>
            </div>
          </dl>
          <div className="ws-engine-actions">
            <button
              className="button secondary"
              data-pip-target="dashboard.check-connection"
              disabled={system.loading}
              onClick={() => void system.refresh()}
            >
              <RefreshCw size={14} /> Check connection
            </button>
            <button className="button ghost" onClick={() => setDrawer("provenance")}>
              <FileJson size={14} /> Model provenance
            </button>
          </div>
        </section>
      </div>

      <div className="ws-row ws-row-activity">
        <section className="ws-panel ws-activity" aria-labelledby="ws-activity-title" data-pip-target="dashboard.activity">
          <div className="ws-panel-head">
            <div>
              <p className="eyebrow">THIS TAB / LIVE ACTIVITY</p>
              <h2 id="ws-activity-title">Recent requests</h2>
            </div>
            <div className="ws-actions">
              {runs.length > 5 && (
                <button className="button ghost" onClick={() => setDrawer("activity")}>
                  View all {runs.length}
                </button>
              )}
              <a
                href={download}
                download="chequeverify-session.json"
                data-pip-target="dashboard.export"
                className="button secondary"
                aria-disabled={!runs.length}
                onClick={(e) => { if (!runs.length) e.preventDefault(); }}
              >
                <Download size={14} /> Export session
              </a>
              <button
                className="icon-button"
                disabled={!runs.length}
                aria-label="Clear session history"
                data-pip-target="dashboard.clear"
                title="Clear session history"
                onClick={clearRuns}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
          {runs.length ? (
            <ActivityTable runs={runs.slice(0, 5)} compact />
          ) : (
            <p className="ws-empty">
              No live requests in this tab yet.{" "}
              <Link to="/recognize">
                Start a live run <ArrowUpRight size={13} />
              </Link>
            </p>
          )}
          <p className="ws-footnote">
            Response metadata stays in this tab's session storage. Uploaded images are not saved.
          </p>
        </section>
        <section className="ws-panel ws-research" aria-labelledby="ws-research-title" data-pip-target="dashboard.research">
          <div className="ws-panel-head">
            <div>
              <p className="eyebrow">FROZEN RESEARCH · SEPARATE FROM YOUR SESSION</p>
              <h2 id="ws-research-title">Research snapshot</h2>
            </div>
            <Link to="/benchmarks" className="ws-link">
              Open console <ArrowUpRight size={14} />
            </Link>
          </div>
          {benchmark ? (
            <ResearchHighlights data={benchmark} />
          ) : (
            <p role="status">{capture.error ?? "Loading recorded research…"}</p>
          )}
        </section>
      </div>
      <p className="ws-footnote">
        Agreement compares recognised values; it does not establish cheque authenticity. No real
        handwritten cheques were evaluated.
      </p>

      <Drawer open={drawer === "activity"} title="All live requests in this tab" onClose={() => setDrawer(null)} wide>
        <ActivityTable runs={runs} />
      </Drawer>
      <Drawer open={drawer === "provenance"} title="Model provenance" onClose={() => setDrawer(null)} wide>
        <p className="ws-footnote">As reported by the running backend's /api/model-info.</p>
        <pre className="ws-provenance">{system.info ? formatJson(system.info) : "Not available while the backend is offline."}</pre>
      </Drawer>
      <Drawer open={drawer === "samples"} title="Sample library" onClose={() => setDrawer(null)}>
        <ul className="ws-sample-list">
          {labSamples.map((s) => (
            <li key={s.id}>
              <Link to={`/recognize?sample=${s.id}`}>
                <img src={s.image} alt="" />
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    {s.synthetic ? "Synthetic" : "Genuine handwriting"} · {s.field_type} · DEV
                  </small>
                </span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="ws-footnote">Constructed DEV examples, not accuracy evidence.</p>
      </Drawer>
    </div>
  );
}
