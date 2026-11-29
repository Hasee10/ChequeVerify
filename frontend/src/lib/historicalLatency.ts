/**
 * Historical per-input latency from the frozen M8 evaluation (locked test split).
 * Copied exactly from artifacts/M8/RUNTIME_REPORT.json, which the browser cannot load;
 * tests/historical-latency.test.ts re-reads that file so these values cannot drift.
 * Latency = model forward pass + beam search per unique input, on one CPU machine.
 */
export const historicalLatency = {
  source: "artifacts/M8/RUNTIME_REPORT.json",
  /** From artifacts/M8/runs/proposed/RUNTIME_REPORT.json. */
  machine: "Intel Core i7-1265U, 10 torch threads, batch 1",
  baseline: { n: 621, median: 0.2509, p95: 1.0404 },
  proposed: { n: 621, median: 0.2936, p95: 19.0139 },
  /** Documented in HANDOVER.md (known latency limitation), not in the runtime report. */
  writtenLines: { total: 89, over120s: 5, maxSeconds: 419 },
  serverTimeoutSeconds: 120,
} as const;
