import type { BenchmarkResult, PairMetrics } from "../../api/results";
import {
  automaticDecisions,
  decisionCounts,
  percent,
} from "../../lib/presentation";

const names: Record<string, string> = {
  D1_gnhk_words_genuine: "GNHK words",
  D4_cvl_numeric_genuine: "CVL digits",
  D5_gnhk_numeric_genuine: "GNHK numeric",
  D5_gnhk_words_genuine: "GNHK number words",
  D6_syn_numeric_SYNTHETIC: "Cheque numeric",
  D6_syn_words_SYNTHETIC: "Cheque written",
};
function DecisionStack({
  metrics,
  label,
}: {
  metrics: PairMetrics;
  label: string;
}) {
  const counts = decisionCounts(metrics),
    total = counts.reduce((sum, item) => sum + item.count, 0);
  return (
    <div className="decision-stack-group">
      <div className="chart-line-label">
        <strong>{label}</strong>
        <span>{automaticDecisions(metrics)} automatic</span>
      </div>
      <div
        className="decision-stack"
        role="img"
        aria-label={`${label}: ${counts.map((c) => `${c.count} ${c.key}`).join(", ")}; ${total} total decisions`}
      >
        {counts
          .filter((c) => c.count > 0)
          .map((c) => (
            <span className={c.key} key={c.key} style={{ flex: c.count }}>
              <span>{c.count}</span>
            </span>
          ))}
      </div>
      <p className="chart-denominator">
        {metrics.n_eligible} eligible · {metrics.unresolved} unresolved ·{" "}
        {total} decisions
      </p>
    </div>
  );
}
export function ResearchHighlights({ data }: { data: BenchmarkResult }) {
  const numeric = data.datasets.D6_syn_numeric_SYNTHETIC,
    genuine = data.pairs.gnhk_pairs_genuine_constructed,
    synthetic = data.pairs.syn_all_SYNTHETIC;
  const synTotal = decisionCounts(synthetic.proposed).reduce(
    (n, c) => n + c.count,
    0,
  );
  return (
    <div className="research-highlights">
      <article>
        <span>Synthetic numeric · CER</span>
        <strong>
          {percent(numeric.cer.baseline)} <i>→</i>{" "}
          {percent(numeric.cer.proposed)}
        </strong>
        <small>Lower is better · {numeric.n_eligible} eligible crops</small>
      </article>
      <article>
        <span>Synthetic numeric · exact values</span>
        <strong>
          {numeric.value_exact?.baseline} <i>→</i>{" "}
          {numeric.value_exact?.proposed} <em>/ {numeric.value_exact?.n}</em>
        </strong>
        <small>Font-rendered fields, not genuine handwriting</small>
      </article>
      <article>
        <span>Genuine constructed pairs · automatic decisions</span>
        <strong>
          {automaticDecisions(genuine.baseline)} <i>→</i>{" "}
          {automaticDecisions(genuine.proposed)}{" "}
          <em>/ {genuine.proposed.n_eligible}</em>
        </strong>
        <small>
          {synthetic.proposed.decisions.review} / {synTotal} synthetic decisions
          require review
        </small>
      </article>
    </div>
  );
}
export function BenchmarkVisuals({ data }: { data: BenchmarkResult }) {
  const entries = Object.entries(data.datasets);
  const domain =
    Math.ceil(
      Math.max(
        1,
        ...entries.flatMap(([, d]) => [d.cer.baseline, d.cer.proposed]),
      ) * 10,
    ) / 10;
  const genuine = data.pairs.gnhk_pairs_genuine_constructed,
    synthetic = data.pairs.syn_all_SYNTHETIC;
  return (
    <>
      <ResearchHighlights data={data} />
      <div className="analytics-grid">
        <section className="polish-card cer-chart">
          <div className="panel-heading">
            <h2>Character error rate</h2>
            <span>Common scale: 0–{percent(domain)}</span>
          </div>
          <p className="chart-caption">
            Lower is better. Insertions can push CER above 100%.
          </p>
          <div className="chart-legend">
            <span className="baseline">Baseline</span>
            <span className="proposed">ATHN</span>
          </div>
          {[false, true].map((syn) => (
            <div className="cer-chart-section" key={String(syn)}>
              <h3>{syn ? "Synthetic fields" : "Genuine handwriting"}</h3>
              {entries
                .filter(([key]) => key.includes("SYNTHETIC") === syn)
                .map(([key, d]) => (
                  <figure key={key} className="cer-dataset">
                    <figcaption>
                      {names[key] ?? key}
                      <span>n = {d.n_eligible}</span>
                    </figcaption>
                    {(["baseline", "proposed"] as const).map((mode) => (
                      <div className="metric-bar-row" key={mode}>
                        <span>{mode === "baseline" ? "Baseline" : "ATHN"}</span>
                        <svg
                          viewBox="0 0 320 14"
                          preserveAspectRatio="none"
                          role="img"
                          aria-label={`${names[key]} ${mode}: ${percent(d.cer[mode])}`}
                        >
                          <rect
                            width="320"
                            height="14"
                            rx="3"
                            className="bar-track"
                          />
                          <rect
                            width={(d.cer[mode] / domain) * 320}
                            height="14"
                            rx="3"
                            className={mode}
                          />
                        </svg>
                        <strong>{percent(d.cer[mode])}</strong>
                      </div>
                    ))}
                  </figure>
                ))}
            </div>
          ))}
        </section>
        <div className="analytics-secondary">
          <section className="polish-card">
            <div className="panel-heading">
              <h2>Amount decisions</h2>
              <span>Constructed genuine pairs</span>
            </div>
            <div className="chart-legend">
              <span className="accept">Agree</span>
              <span className="flag">Differ</span>
              <span className="review">Review</span>
            </div>
            <DecisionStack metrics={genuine.baseline} label="Baseline" />
            <DecisionStack metrics={genuine.proposed} label="ATHN" />
            <h3 className="chart-subheading">Synthetic pairs · both methods</h3>
            <DecisionStack metrics={synthetic.proposed} label="All synthetic" />
            <p className="chart-caption">
              Decision counts include unresolved pairs. Eligible metrics and
              confusion matrices exclude them.
            </p>
          </section>
          <section className="polish-card value-exact-chart">
            <div className="panel-heading">
              <h2>Exact parsed values</h2>
              <span>Counts, not confidence</span>
            </div>
            {entries
              .filter(([, d]) => d.value_exact)
              .map(([key, d]) => (
                <div key={key}>
                  <span>
                    {names[key]}{" "}
                    <small>
                      {key.includes("SYNTHETIC") ? "· synthetic" : "· genuine"}
                    </small>
                  </span>
                  <strong>
                    {d.value_exact!.baseline} → {d.value_exact!.proposed}
                    <small> / {d.value_exact!.n}</small>
                  </strong>
                </div>
              ))}
          </section>
        </div>
      </div>
      <aside
        className="compact-research-limits"
        aria-label="Research limitations"
        data-pip-target="benchmarks.limitations"
      >
        <strong>Read the limits with the results.</strong>
        <ul>
          <li>
            The overall genuine-handwriting change is not statistically
            significant.
          </li>
          <li>
            All synthetic pairs require review; synthetic written amount
            accuracy remains zero.
          </li>
          <li>
            ATHN has a historical inference-latency tail on enlarged written
            lines.
          </li>
          <li>No real handwritten cheques were evaluated.</li>
        </ul>
      </aside>
    </>
  );
}
