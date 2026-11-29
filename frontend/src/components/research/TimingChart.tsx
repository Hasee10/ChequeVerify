/**
 * Horizontal timing bars on one logarithmic seconds axis, so a 0.2 s crop and a 120 s timeout
 * can be read on the same chart. Each row states its exact value; groups keep their provenance.
 */
export type TimingRow = { label: string; seconds: number; note?: string };
export type TimingGroup = { id: "recorded" | "session" | "historical"; title: string; rows: TimingRow[] };

const MIN = 0.1, MAX = 1000;
const position = (s: number) => (Math.log10(Math.min(MAX, Math.max(MIN, s))) - Math.log10(MIN)) / (Math.log10(MAX) - Math.log10(MIN));
const ticks = [0.1, 1, 10, 100, 1000];
const fmt = (s: number) => (s < 10 ? s.toFixed(s < 1 ? 3 : 2) : s.toFixed(1)) + " s";

export function TimingChart({ groups, timeout }: { groups: TimingGroup[]; timeout: number }) {
  return (
    <figure className="timing-chart">
      <div className="timing-axis" aria-hidden="true">
        <span className="timing-label-col" />
        <div className="timing-track">
          {ticks.map((t) => (
            <span key={t} style={{ left: `${position(t) * 100}%` }}>{t.toLocaleString("en-US")} s</span>
          ))}        </div>
      </div>
      {groups.map((g) => (
        <div className={`timing-group ${g.id}`} key={g.id} role="group" aria-label={g.title}>
          <h3>{g.title}</h3>
          {g.rows.length ? g.rows.map((r) => (
            <div className="timing-row" key={r.label}>
              <span className="timing-label-col">
                {r.label}
                {r.note && <small>{r.note}</small>}
              </span>
              <div className="timing-track">
                <i className="timing-timeout" style={{ left: `${position(timeout) * 100}%` }} />
                <b style={{ width: `${Math.max(0.6, position(r.seconds) * 100)}%` }} />
                {/* The value sits just past its bar; long bars carry it inside so it never reaches the right edge. */}
                <em className={position(r.seconds) > 0.7 ? "inside" : undefined} style={{ left: `${Math.max(0.6, position(r.seconds) * 100)}%` }}>{fmt(r.seconds)}</em>
              </div>
            </div>
          )) : <p className="ws-empty">No live requests in this tab yet.</p>}
        </div>
      ))}
      <figcaption>
        Logarithmic scale from 0.1 s to 1,000 s; each gridline is ten times the previous one. The dashed line marks the
        server's {timeout} s inference limit. Values below 0.1 s are drawn at the left edge and labelled exactly.
      </figcaption>
    </figure>
  );
}
