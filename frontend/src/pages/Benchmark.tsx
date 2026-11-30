import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, isModelInfo } from "../api/client";
import type { BenchmarkResult, FieldResult, PairMetrics, VerifyResult } from "../api/results";
import { formatJson, useCaptureContext } from "../hooks/useSavedCapture";
import { CaptureProvenance } from "../components/results/ResultDetails";
import { DecisionExplorer, RecognitionExplorer, ResearchLimits } from "../components/research/BenchmarkExplorer";
import { useSessionRuns } from "../lib/sessionRuns";
import { historicalLatency } from "../lib/historicalLatency";
import { TimingChart, type TimingGroup } from "../components/research/TimingChart";
import { MethodPipeline } from "../components/research/MethodPipeline";

const names: Record<string, string> = {
  D1_gnhk_words_genuine: "GNHK words",
  D4_cvl_numeric_genuine: "CVL digit strings",
  D5_gnhk_numeric_genuine: "GNHK numeric crops",
  D5_gnhk_words_genuine: "GNHK number words",
  D6_syn_numeric_SYNTHETIC: "Synthetic numeric fields",
  D6_syn_words_SYNTHETIC: "Synthetic written fields",
  gnhk_pairs_genuine_constructed: "Constructed pairs of genuine GNHK crops",
  syn_all_SYNTHETIC: "All synthetic pairs",
  syn_natural_SYNTHETIC: "Natural synthetic pairs",
  syn_constructed_SYNTHETIC: "Constructed synthetic pairs",
};
const show = (v: unknown) => (v === null ? "n/a" : v === undefined ? "Not reported" : String(v));
const tabs = [
  { id: "recognition", label: "Recognition" },
  { id: "decisions", label: "Decisions" },
  { id: "performance", label: "Performance" },
  { id: "methodology", label: "Methodology" },
] as const;
type Tab = (typeof tabs)[number]["id"];

function Confusion({ data }: { data: PairMetrics }) {
  return (
    <table className="confusion-table">
      <caption>Ground-truth relation → model decision</caption>
      <thead>
        <tr>
          <th scope="col">Relation</th>
          {["accept", "flag", "review"].map((c) => <th key={c} scope="col">{c}</th>)}
        </tr>
      </thead>
      <tbody>
        {["match", "mismatch"].map((r) => (
          <tr key={r}>
            <th scope="row">{r}</th>
            {["accept", "flag", "review"].map((c) => <td key={c}>{data.confusion[`${r}->${c}`] ?? 0}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RecognitionTables({ data }: { data: BenchmarkResult }) {
  return (
    <details className="ws-details benchmark-tables">
      <summary>Detailed recognition metrics (values as returned by the API)</summary>
      {[false, true].map((synthetic) => (
        <section className="benchmark-group" key={String(synthetic)}>
          <div className="benchmark-group-heading">
            <span className="capture-chip">{synthetic ? "SYNTHETIC" : "GENUINE HANDWRITING"}</span>
            <h3>{synthetic ? "Font-rendered cheque fields" : "Handwritten words and digits"}</h3>
          </div>
          <div className="results-table-wrap" role="region" aria-label={`${synthetic ? "Synthetic" : "Genuine"} recognition metrics`} tabIndex={0}>
            <table className="results-table">
              <thead>
                <tr>
                  {["Subset", "Mode", "Items", "CER", "WER", "Exact", "Exact rate", "Value exact", "Value items", "Parseable"].map((h) => (
                    <th scope="col" key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.datasets)
                  .filter(([key]) => key.includes("SYNTHETIC") === synthetic)
                  .flatMap(([key, d]) =>
                    (["baseline", "proposed"] as const).map((mode) => (
                      <tr key={key + mode}>
                        <th scope="row">{names[key] ?? key}</th>
                        <td>{mode === "proposed" ? "ATHN" : mode}</td>
                        <td>{d.n_eligible}</td>
                        <td>{show(d.cer[mode])}</td>
                        <td>{show(d.wer[mode])}</td>
                        <td>{show(d.exact[mode])}</td>
                        <td>{show(d.exact_rate[mode])}</td>
                        <td>{show(d.value_exact?.[mode])}</td>
                        <td>{show(d.value_exact?.n)}</td>
                        <td>{show(d.value_exact?.parseable?.[mode])}</td>
                      </tr>
                    )),
                  )}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className="ws-footnote">CER can exceed 1 (100%) because insertions are counted. It is not capped.</p>
    </details>
  );
}

function PairTables({ data }: { data: BenchmarkResult }) {
  return (
    <details className="ws-details benchmark-tables">
      <summary>Pair decision tables and confusion matrices</summary>
      <p className="ws-footnote">
        Genuine pair results use constructed pairs of genuine crops, not real cheques. Decision counts include
        unresolved pairs; eligible-pair metrics and confusion tables exclude them.
      </p>
      {[false, true].map((synthetic) => (
        <div className="pair-group" key={String(synthetic)}>
          <h3>{synthetic ? "Synthetic pairs" : "Genuine handwriting · constructed pairs"}</h3>
          <div className="results-table-wrap" role="region" aria-label={`${synthetic ? "Synthetic" : "Genuine"} pair decisions`} tabIndex={0}>
            <table className="results-table">
              <thead>
                <tr>
                  {["Group", "Mode", "Eligible pairs", "Unresolved", "Accept", "Flag", "Review", "Review rate", "Decision coverage", "Incorrect acceptance", "Incorrect rejection", "Mismatch detection", "Auto-accepted matches"].map((h) => (
                    <th scope="col" key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.pairs)
                  .filter(([key]) => key.includes("SYNTHETIC") === synthetic)
                  .flatMap(([key, p]) =>
                    (["baseline", "proposed"] as const).map((mode) => (
                      <tr key={key + mode}>
                        <th scope="row">{names[key] ?? key}</th>
                        <td>{mode === "proposed" ? "ATHN" : mode}</td>
                        <td>{p[mode].n_eligible}</td>
                        <td>{p[mode].unresolved}</td>
                        {(["accept", "flag", "review"] as const).map((d) => <td key={d}>{p[mode].decisions[d] ?? 0}</td>)}
                        <td>{show(p[mode].review_rate)}</td>
                        <td>{show(p[mode].decision_coverage)}</td>
                        <td>{show(p[mode].incorrect_acceptance_rate)}</td>
                        <td>{show(p[mode].incorrect_rejection_rate)}</td>
                        <td>{show(p[mode].explicit_mismatch_detection)}</td>
                        <td>{show(p[mode].auto_accepted_matches)}</td>
                      </tr>
                    )),
                  )}
              </tbody>
            </table>
          </div>
          {Object.entries(data.pairs)
            .filter(([key]) => key.includes("SYNTHETIC") === synthetic)
            .map(([key, p]) => (
              <details className="response-detail" key={key}>
                <summary>{names[key] ?? key} — confusion matrices</summary>
                <div className="confusion-grid">
                  {(["baseline", "proposed"] as const).map((mode) => (
                    <div key={mode}>
                      <h4>{mode === "proposed" ? "ATHN" : "Baseline"}</h4>
                      <Confusion data={p[mode]} />
                    </div>
                  ))}
                </div>
              </details>
            ))}
        </div>
      ))}
    </details>
  );
}

function Performance() {
  const capture = useCaptureContext();
  const runs = useSessionRuns();
  const recorded = (capture.manifest?.records ?? []).filter((r) => r.kind === "recognition" || r.kind === "verification");
  const timing = (v: unknown) => {
    const field = v as FieldResult, verify = v as VerifyResult;
    if (field?.latency_seconds) return [field.latency_seconds.preprocess, field.latency_seconds.queue_wait, field.latency_seconds.inference, field.latency_seconds.total, field.mode];
    if (verify?.numeric) {
      const s = (k: "preprocess" | "queue_wait" | "inference") => verify.numeric.latency_seconds[k] + verify.written.latency_seconds[k];
      return [s("preprocess"), s("queue_wait"), s("inference"), verify.total_latency_seconds, verify.mode];
    }
    return null;
  };
  const sessionTimes = runs.map((r) => ("decision" in r.result ? r.result.total_latency_seconds : r.result.latency_seconds.total));
  const sorted = [...sessionTimes].sort((a, b) => a - b);
  const h = historicalLatency;
  const groups: TimingGroup[] = [
    {
      id: "recorded",
      title: "Saved API capture",
      rows: recorded.flatMap((r) => {
        const t = timing(capture.responses[r.id]);
        return t ? [{ label: r.id, seconds: Number(t[3]), note: t[4] === "proposed" ? "ATHN" : "Baseline" }] : [];
      }),
    },
    {
      id: "session",
      title: "This tab's live requests",
      rows: sorted.length
        ? [
            { label: "Median", seconds: sorted[Math.floor((sorted.length - 1) / 2)], note: `${sorted.length} request${sorted.length === 1 ? "" : "s"}` },
            { label: "Slowest", seconds: sorted.at(-1)! },
          ]
        : [],
    },
    {
      id: "historical",
      title: "Historical evaluation (locked test, per input)",
      rows: [
        { label: "Baseline median", seconds: h.baseline.median, note: `n = ${h.baseline.n}` },
        { label: "Baseline 95th percentile", seconds: h.baseline.p95 },
        { label: "ATHN median", seconds: h.proposed.median, note: `n = ${h.proposed.n}` },
        { label: "ATHN 95th percentile", seconds: h.proposed.p95 },
        { label: "Longest written line (ATHN)", seconds: h.writtenLines.maxSeconds, note: "documented" },
      ],
    },
  ];
  return (
    <div className="ws-perf">
      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h2>How long a reading takes</h2>
            <p className="ws-muted">Three separate sources, kept apart: a saved capture, this tab, and the frozen evaluation.</p>
          </div>
        </div>
        <TimingChart groups={groups} timeout={h.serverTimeoutSeconds} />
      </section>
      <div className="ws-tab-grid">
        <section className="ws-panel">
          <div className="ws-panel-head"><h2>Latency limits</h2></div>
          <ul className="ws-limits-list">
            <li>
              Historical timings come from one machine ({h.machine}) and one run. They are not this machine's timings.
            </li>
            <li>
              Enlarged written lines can be slow with ATHN: {h.writtenLines.over120s} of {h.writtenLines.total} took more
              than {h.serverTimeoutSeconds} s, and the longest took {h.writtenLines.maxSeconds} s.
            </li>
            <li>
              The server stops waiting at its {h.serverTimeoutSeconds} s inference limit and returns 504. The model call
              itself cannot be interrupted and may keep the server busy until it finishes.
            </li>
            <li>Baseline stays available for every request and is the faster choice for full verifications in a live demo.</li>
          </ul>
        </section>
        <section className="ws-panel">
          <details className="ws-details">
            <summary>Detailed timings from the saved capture</summary>
            <div className="ws-table-wrap">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th scope="col">Saved request</th><th scope="col">Mode</th>
                    <th scope="col" className="num">Preprocess</th><th scope="col" className="num">Queue</th>
                    <th scope="col" className="num">Inference</th><th scope="col" className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recorded.map((r) => {
                    const t = timing(capture.responses[r.id]);
                    return t && (
                      <tr key={r.id}>
                        <th scope="row">{r.id}</th>
                        <td>{t[4] === "proposed" ? "ATHN" : "Baseline"}</td>
                        {t.slice(0, 4).map((v, i) => <td className="num" key={i}>{Number(v).toFixed(3)} s</td>)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="ws-footnote">Backend-reported seconds from the saved capture ({capture.manifest?.captured_at ?? "—"} UTC). Verification rows sum both fields.</p>
          </details>
          <details className="ws-details">
            <summary>Historical runtime report</summary>
            <pre>{formatJson({ source: h.source, baseline: h.baseline, proposed: h.proposed, written_lines: h.writtenLines, machine: h.machine })}</pre>
          </details>
        </section>
      </div>
    </div>
  );
}

const subsetSources = [
  { id: "gnhk", name: "GNHK", detail: "genuine handwriting, page crops", keys: ["D1_gnhk_words_genuine", "D5_gnhk_numeric_genuine", "D5_gnhk_words_genuine"] },
  { id: "cvl", name: "CVL", detail: "genuine handwritten digit strings", keys: ["D4_cvl_numeric_genuine"] },
  { id: "syn", name: "Synthetic cheque fields", detail: "one public, font-rendered set", keys: ["D6_syn_numeric_SYNTHETIC", "D6_syn_words_SYNTHETIC"] },
];

function Methodology({ data }: { data: BenchmarkResult }) {
  const capture = useCaptureContext();
  const model = capture.responses["model-info"];
  const record = capture.manifest?.records.find((r) => r.id === "benchmark");
  const config = data.proposed_config as Record<string, unknown>;
  return (
    <div className="ws-method">
      <section className="ws-panel">
        <div className="ws-panel-head">
          <div>
            <h2>One recogniser, two preparations</h2>
            <p className="ws-muted">S. Mitra, A. Mondal, C. V. Jawahar, “Learning Beyond Labels: Self-Supervised Handwritten Text Recognition”, WACV 2026.</p>
          </div>
        </div>
        <MethodPipeline target={Number(config.target ?? 48)} bandLo={Number(config.band_lo ?? 24)} bandHi={Number(config.band_hi ?? 72)} />
      </section>
      <div className="ws-tab-grid">
        <section className="ws-panel">
          <div className="ws-panel-head"><h2>Study design</h2></div>
          <dl className="ws-facts">
            <div><dt>Recogniser</dt><dd>LoGo-HTR released checkpoint, inference only; beam 10, max length 200; no retraining</dd></div>
            <div><dt>Split</dt><dd>{data.split} (locked test)</dd></div>
            <div><dt>ATHN</dt><dd>
              Estimates text height from the pixels; crops between {String(config.band_lo ?? 24)} and {String(config.band_hi ?? 72)} px are left alone,
              others are resized toward {String(config.target ?? 48)} px with scale limited to {String(config.min_scale ?? 0.5)}–{String(config.max_scale ?? 4)}.
            </dd></div>
          </dl>
          <h3 className="ws-subhead">Three data sources, six evaluation subsets</h3>
          <div className="ws-sources">
            {subsetSources.map((s) => (
              <div key={s.id} className={`ws-source ${s.id}`}>
                <p><strong>{s.name}</strong> <span className="ws-muted">· {s.detail}</span></p>
                <ul>
                  {s.keys.filter((k) => data.datasets[k]).map((k) => (
                    <li key={k}>
                      <span>{names[k] ?? k}</span>
                      <span className="ws-muted">{data.datasets[k].n_eligible} eligible</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="ws-footnote">The subsets come from three sources, so they are not six independent datasets. Pair groups are constructed from these crops.</p>
        </section>
        <section className="ws-panel">
          <div className="ws-panel-head"><h2>Limitations and provenance</h2></div>
          <ul className="ws-limits-list">
            <li>No real handwritten cheques were available or evaluated.</li>
            <li>The genuine-handwriting CER change is not statistically significant; that does not show the methods are equivalent.</li>
            <li>No synthetic written amount was read to the correct value; every synthetic pair goes to human review.</li>
            <li>Small genuine test groups; one CPU machine; one run. CVL writer ids were inferred.</li>
            {isModelInfo(model) && model.limitations.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <details className="ws-details">
            <summary>Frozen ATHN configuration</summary>
            <pre>{formatJson(data.proposed_config)}</pre>
          </details>
          <details className="ws-details">
            <summary>Improvements versus regressions (as reported)</summary>
            <pre>{formatJson((data as unknown as Record<string, unknown>).improvements_vs_regressions ?? null)}</pre>
          </details>
          {record && capture.manifest && <CaptureProvenance record={record} manifest={capture.manifest} />}
        </section>
      </div>
    </div>
  );
}

export function Benchmark() {
  const capture = useCaptureContext();
  const [tab, setTab] = useState<Tab>("recognition");
  const [live, setLive] = useState<BenchmarkResult | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null), running = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  async function refresh() {
    if (running.current) return;
    running.current = true;
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError(null);
    try {
      const data = await api.benchmark(c.signal);
      if (!c.signal.aborted) setLive(data);
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : "Unable to fetch benchmark.");
    } finally {
      running.current = false;
      if (!c.signal.aborted) setBusy(false);
    }
  }
  const data = live ?? (capture.responses.benchmark as BenchmarkResult | undefined);
  if (capture.loading) return <p role="status">Loading the captured research results…</p>;
  if (!data || !capture.manifest)
    return <div className="error-list" role="alert">{capture.error ?? "No saved research response is available."}</div>;
  return (
    <div className="ws-page benchmark-page">
      <header className="ws-head ws-head-tabs">
        <div>
          <p className="eyebrow">FROZEN RESEARCH · LOCKED TEST SPLIT</p>
          <h1>Research benchmarks</h1>
        </div>
        <div className="ws-head-meta">
          <span className="capture-chip">{live ? "Live API · saved metrics file" : "Saved API capture"}</span>
          <button className="button ghost" data-pip-target="benchmarks.refresh" disabled={busy} onClick={() => void refresh()}>
            <RefreshCw size={14} aria-hidden="true" /> {busy ? "Reading metrics…" : "Refresh from backend"}
          </button>
        </div>
      </header>
      {error && <div className="error-list" role="alert">{error} The earlier capture remains shown.</div>}
      <div className="ws-tabs" role="tablist" aria-label="Research console" data-pip-target="benchmarks.tabs">
        {tabs.map((t) => (
          <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="ws-tabpanel">
        {tab === "recognition" && (
          <>
            <RecognitionExplorer data={data} />
            <RecognitionTables data={data} />
          </>
        )}
        {tab === "decisions" && (
          <>
            <DecisionExplorer data={data} />
            <PairTables data={data} />
          </>
        )}
        {tab === "performance" && <Performance />}
        {tab === "methodology" && <Methodology data={data} />}
      </div>
      <ResearchLimits />
      <p className="ws-footnote">
        Source: <code>{data.source}</code>. Read from the saved file; no evaluation is rerun. Measurements describe the
        research method, not product accuracy.
      </p>
    </div>
  );
}
