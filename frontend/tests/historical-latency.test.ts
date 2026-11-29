import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { historicalLatency } from "../src/lib/historicalLatency";
import { TimingChart } from "../src/components/research/TimingChart";
import { MethodPipeline } from "../src/components/research/MethodPipeline";

const read = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

describe("Historical latency shown on the Performance tab", () => {
  it("matches the frozen M8 runtime report exactly", () => {
    const report = JSON.parse(read(historicalLatency.source));
    for (const m of ["baseline", "proposed"] as const) {
      expect(historicalLatency[m]).toEqual({ n: report[m].n, median: report[m].median, p95: report[m].p95 });
    }
    const run = JSON.parse(read("artifacts/M8/runs/proposed/RUNTIME_REPORT.json"));
    expect(run.cpu).toBe(historicalLatency.machine);
  });
  it("labels every bar with its exact value and keeps the groups apart", () => {
    const html = renderToStaticMarkup(createElement(TimingChart, {
      timeout: 120,
      groups: [
        { id: "recorded", title: "Saved API capture", rows: [{ label: "numeric-baseline", seconds: 0.1934 }] },
        { id: "session", title: "This tab's live requests", rows: [] },
        { id: "historical", title: "Historical evaluation", rows: [{ label: "ATHN 95th percentile", seconds: 19.0139 }] },
      ],
    }));
    expect(html).toContain("0.193 s");
    expect(html).toContain("19.0 s");
    expect(html).toContain("No live requests in this tab yet.");
    expect(html).toContain("120 s inference limit");
    expect(html).toContain("Logarithmic scale");
  });
  it("draws one recogniser with two preparations", () => {
    const html = renderToStaticMarkup(createElement(MethodPipeline, { target: 48, bandLo: 24, bandHi: 72 }));
    expect(html).toContain("same frozen checkpoint");
    expect(html).toContain("toward 48 px");
    expect(html).toContain("text 24–72 px: unchanged");
  });
  it("keeps the documented written-line latency limits", () => {
    const handover = read("HANDOVER.md");
    expect(handover).toContain("75 of 89 such lines took over 10 s, 5 took over 120 s, and the longest took 419 s");
    expect(handover).toContain("The default timeout is 120 s");
  });
});
