import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight } from "lucide-react";
import type { BenchmarkResult, PairMetrics } from "../../api/results";
import { decisionCounts, percent } from "../../lib/presentation";
import { researchDatasets } from "../visuals/ResearchEvidence";

export function DecisionDonut({ metrics }: { metrics: PairMetrics }) {
  const counts = decisionCounts(metrics),
    total = counts.reduce((n, d) => n + d.count, 0);
  let offset = 0;
  const colors = { accept: "#597f6b", flag: "#b77960", review: "#9683a7" };
  return (
    <div className="decision-donut-wrap">
      <svg
        viewBox="0 0 220 220"
        className="decision-donut"
        role="img"
        aria-label={
          counts.map((d) => `${d.count} ${d.key}`).join(", ") +
          `; ${total} total decisions`
        }
      >
        <circle
          cx="110"
          cy="110"
          r="82"
          fill="none"
          stroke="#eee8e1"
          strokeWidth="23"
        />
        {counts.map((d) => {
          const length = total ? (d.count / total) * 100 : 0,
            start = offset;
          offset += length;
          return (
            <circle
              key={d.key}
              cx="110"
              cy="110"
              r="82"
              fill="none"
              stroke={colors[d.key]}
              strokeWidth="23"
              pathLength="100"
              strokeDasharray={`${length} ${100 - length}`}
              strokeDashoffset={-start}
              transform="rotate(-90 110 110)"
            >
              <title>{`${d.count} ${d.key} / ${total}`}</title>
            </circle>
          );
        })}
        <text x="110" y="108" textAnchor="middle" className="donut-number">
          {total}
        </text>
        <text x="110" y="132" textAnchor="middle" className="donut-label">
          decisions
        </text>
      </svg>
      <div className="donut-legend">
        {counts.map((d) => (
          <div key={d.key}>
            <i style={{ background: colors[d.key] }} />
            <span>
              {d.key === "accept"
                ? "Amounts agree"
                : d.key === "flag"
                  ? "Amounts differ"
                  : "Human review"}
            </span>
            <strong>{d.count}</strong>
            <small>{total ? percent(d.count / total) : "0%"}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
export function ConfusionHeatmap({ metrics }: { metrics: PairMetrics }) {
  const highest = Math.max(1, ...Object.values(metrics.confusion));
  return (
    <div className="heatmap-wrap">
      <table className="decision-heatmap">
        <caption>Known relation → model decision</caption>
        <thead>
          <tr>
            <th scope="col">Relation</th>
            <th scope="col">Agree</th>
            <th scope="col">Differ</th>
            <th scope="col">Review</th>
          </tr>
        </thead>
        <tbody>
          {(["match", "mismatch"] as const).map((row) => (
            <tr key={row}>
              <th scope="row">
                {row === "match" ? "Matching values" : "Different values"}
              </th>
              {(["accept", "flag", "review"] as const).map((col) => {
                const n = metrics.confusion[`${row}->${col}`] ?? 0;
                const wrong =
                  (row === "match" && col === "flag") ||
                  (row === "mismatch" && col === "accept");
                return (
                  <td
                    key={col}
                    data-outcome={col === "review" ? "review" : wrong ? "incorrect" : "correct"}
                    style={{
                      background:
                        col === "review"
                          ? `rgba(132,104,153,${0.07 + (n / highest) * 0.48})`
                          : wrong
                            ? `rgba(174,78,65,${0.035 + (n / highest) * 0.55})`
                            : `rgba(78,121,103,${0.06 + (n / highest) * 0.48})`,
                    }}
                    title={`${row} to ${col}: ${n}`}
                  >
                    <strong>{n}</strong>
                    <small>{col === "review" ? "Human review" : wrong ? "Incorrect decision" : "Correct decision"}</small>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {metrics.n_eligible} eligible pairs · {metrics.unresolved} unresolved
        excluded from this matrix.
      </p>
    </div>
  );
}
/** Both research views together (kept for compact embeds and tests). */
export function BenchmarkExplorer({ data }: { data: BenchmarkResult }) {
  return (
    <div className="benchmark-explorer">
      <RecognitionExplorer data={data} />
      <DecisionExplorer data={data} />
      <ResearchLimits />
    </div>
  );
}
export function ResearchLimits() {
  return (
    <aside className="explorer-limits">
      <strong>Results, with the limits in view.</strong>
      <p>
        No real handwritten cheques were evaluated. The overall
        genuine-handwriting change was not statistically significant. All
        synthetic pairs require human review; synthetic written parsed-value
        accuracy remains zero.
      </p>
      <span>
        Saved locked-test measurements. Changing a filter does not run an
        evaluation.
      </span>
    </aside>
  );
}
export function RecognitionExplorer({ data }: { data: BenchmarkResult }) {
  const [domain, setDomain] = useState("all"),
    [metric, setMetric] = useState<"cer" | "wer" | "exact_rate">("cer"),
    [selected, setSelected] = useState<string>(researchDatasets[0].id);
  const visible = researchDatasets.filter(
      (d) => domain === "all" || d.domain === domain,
    ),
    active = researchDatasets.find((d) => d.id === selected)!,
    item = data.datasets[selected];
  const maximum =
    metric === "exact_rate"
      ? 1
      : Math.ceil(
          Math.max(
            1,
            ...researchDatasets.flatMap((d) => [
              data.datasets[d.id][metric].baseline,
              data.datasets[d.id][metric].proposed,
            ]),
          ) * 10,
        ) / 10;
  const delta = item[metric].proposed - item[metric].baseline,
    improved = metric === "exact_rate" ? delta > 0 : delta < 0;
  return (
      <section className="polish-card explorer-comparison">
        <header className="explorer-title">
          <div>
            <p className="eyebrow">01 / RECOGNITION</p>
            <h2>Same recogniser. Measured differences.</h2>
            <p>
              Six evaluation subsets drawn from GNHK, CVL and one synthetic
              cheque-field set, on a shared axis. Select a row to inspect it.
            </p>
          </div>
          <div className="chart-controls">
            <label>
              Measure
              <select
                aria-label="Chart measure"
                data-pip-target="benchmarks.measure"
                value={metric}
                onChange={(e) => setMetric(e.target.value as typeof metric)}
              >
                <option value="cer">Character error rate</option>
                <option value="wer">Word error rate</option>
                <option value="exact_rate">Exact transcription rate</option>
              </select>
            </label>
            <label>
              Subset source
              <select
                aria-label="Chart subset source"
                data-pip-target="benchmarks.subset-source"
                value={domain}
                onChange={(e) => {
                  setDomain(e.target.value);
                  const first = researchDatasets.find(
                    (d) =>
                      e.target.value === "all" || d.domain === e.target.value,
                  )!;
                  setSelected(first.id);
                }}
              >
                <option value="all">All evaluation subsets</option>
                <option value="genuine">Genuine handwriting</option>
                <option value="synthetic">Synthetic fields</option>
              </select>
            </label>
          </div>
        </header>
        <div className="explorer-body">
          <div className="explorer-chart">
            <div className="chart-legend">
              <span className="baseline">Baseline</span>
              <span className="proposed">ATHN</span>
              <small>
                {metric === "exact_rate"
                  ? "Higher is better"
                  : "Lower is better"}
              </small>
            </div>
            <div className="bar-axis">
              <span>0%</span>
              {/* Gridline labels only; every bar keeps its exact two-decimal value. */}
              <span>{`${+(maximum * 50).toFixed(1)}%`}</span>
              <span>{`${+(maximum * 100).toFixed(1)}%`}</span>
            </div>
            {visible.map((d) => {
              const values = data.datasets[d.id][metric];
              return (
                <button
                  className={`explorer-bar-row${selected === d.id ? " selected" : ""}`}
                  key={d.id}
                  aria-pressed={selected === d.id}
                  onClick={() => setSelected(d.id)}
                >
                  <span className="bar-name">
                    <strong>{d.title}</strong>
                    <small>
                      {d.domain === "synthetic" ? "Synthetic" : "Handwritten"} ·{" "}
                      {data.datasets[d.id].n_eligible} crops
                    </small>
                  </span>
                  <span className="bar-pair">
                    {(["baseline", "proposed"] as const).map((mode) => (
                      <span
                        className={`explorer-bar ${mode}`}
                        key={mode}
                        style={{
                          width: `${(values[mode] / maximum) * 100}%`,
                        }}
                      />
                    ))}
                  </span>
                  <span className="bar-direct">
                    <span>{percent(values.baseline)}</span>
                    <strong>{percent(values.proposed)}</strong>
                  </span>
                  <ChevronRight size={14} />
                </button>
              );
            })}
          </div>
          <aside className="explorer-insight" aria-live="polite">
            <span className="chart-kicker">
              {active.domain === "synthetic"
                ? "SYNTHETIC / FONT RENDERED"
                : "GENUINE / HANDWRITTEN"}
            </span>
            <h3>{active.title}</h3>
            <div
              className={`metric-change ${improved ? "improved" : "regressed"}`}
            >
              {delta < 0 ? (
                <ArrowDownRight size={24} />
              ) : (
                <ArrowUpRight size={24} />
              )}
              <strong>
                {Math.abs(delta * 100).toFixed(2)}
                <small>pp</small>
              </strong>
            </div>
            <p>
              {delta === 0
                ? "No change in this measure."
                : `${metric === "exact_rate" ? "Exact transcription rate" : metric === "cer" ? "Character error rate" : "Word error rate"} ${delta < 0 ? "decreased" : "increased"} with ATHN.`}
            </p>
            <dl>
              <div>
                <dt>Exact transcriptions</dt>
                <dd>
                  {item.exact.baseline} → {item.exact.proposed}
                  <small> / {item.n_eligible}</small>
                </dd>
              </div>
              {item.value_exact && (
                <div>
                  <dt>Exact parsed values</dt>
                  <dd>
                    {item.value_exact.baseline} → {item.value_exact.proposed}
                    <small> / {item.value_exact.n}</small>
                  </dd>
                </div>
              )}
            </dl>
            <p className="insight-limit">
              {active.domain === "genuine"
                ? "One subset; the overall genuine-handwriting change was not statistically significant."
                : "Font-rendered data. These results do not establish real handwritten cheque performance."}
            </p>
          </aside>
        </div>
        <footer className="chart-foot">
          {metric === "exact_rate"
            ? "Complete transcription matches / eligible crops."
            : metric === "cer"
              ? "CER = substitutions + deletions + insertions, divided by reference characters. Insertions can take CER above 100%."
              : "WER counts word-level substitutions, deletions and insertions per reference word."}
        </footer>
      </section>
  );
}
export function DecisionExplorer({ data }: { data: BenchmarkResult }) {
  const [cohort, setCohort] = useState("gnhk_pairs_genuine_constructed"),
    [method, setMethod] = useState<"baseline" | "proposed">("proposed");
  const pair = data.pairs[cohort][method];
  return (
      <section className="polish-card pair-explorer">
        <header className="explorer-title">
          <div>
            <p className="eyebrow">02 / AMOUNT COMPARISON</p>
            <h2>Where decisions go.</h2>
            <p>Decision distribution and the underlying outcomes, connected.</p>
          </div>
          <div className="chart-controls">
            <label>
              Pair source
              <select
                aria-label="Pair source"
                data-pip-target="benchmarks.pair-source"
                value={cohort}
                onChange={(e) => setCohort(e.target.value)}
              >
                <option value="gnhk_pairs_genuine_constructed">
                  Genuine crops / constructed pairs
                </option>
                <option value="syn_all_SYNTHETIC">All synthetic pairs</option>
              </select>
            </label>
            <div className="segmented" role="group" aria-label="Pair method" data-pip-target="benchmarks.pair-method">
              {(["baseline", "proposed"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  aria-pressed={method === m}
                >
                  {m === "baseline" ? "Baseline" : "ATHN"}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="pair-chart-grid">
          <div>
            <h3>Decision distribution</h3>
            <DecisionDonut metrics={pair} />
            <p className="chart-foot">
              Distribution includes {pair.unresolved} unresolved pairs. Review
              is an outcome, not a prediction of authenticity.
            </p>
          </div>
          <div>
            <h3>Outcome matrix</h3>
            <ConfusionHeatmap metrics={pair} />
            {/* Colour = kind of outcome; depth = how many pairs. */}
            <ul className="matrix-key" aria-label="Outcome matrix colour key" data-pip-target="benchmarks.matrix-key">
              <li><i className="correct" /> Correct automatic decision</li>
              <li><i className="incorrect" /> Incorrect automatic decision (dashed border)</li>
              <li><i className="review" /> Sent to human review</li>
              <li className="ws-muted">Deeper shade = more pairs</li>
            </ul>
          </div>
        </div>
      </section>
  );
}
