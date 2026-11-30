import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PIP_DRAWERS, PIP_ROUTES, PIP_TARGETS, PIP_TOURS } from "../src/lib/pipRegistry";
import { actionLabel, validateAction } from "../src/lib/pipActions";
import { buildPipContext, publishLab, publishStatus, reasonCodes } from "../src/lib/pipContext";

const reg = JSON.parse(readFileSync(new URL("../assistant/actions/actions.json", import.meta.url), "utf8"));

describe("Pip action allowlist", () => {
  it("matches the server's actions.json exactly", () => {
    expect(Object.keys(PIP_ROUTES).sort()).toEqual(reg.routes.map((r: { id: string }) => r.id).sort());
    expect(Object.keys(PIP_TARGETS).sort()).toEqual(reg.targets.map((t: { id: string }) => t.id).sort());
    expect(PIP_DRAWERS).toEqual(Object.fromEntries(reg.drawers.map((d: { id: string; route: string }) => [d.id, d.route])));
    for (const t of reg.tours) expect(PIP_TOURS[t.id].steps).toEqual(t.steps);
  });
  it("accepts allowlisted actions and rejects everything else", () => {
    expect(validateAction({ type: "navigate", route: "benchmarks" })).toEqual({ type: "navigate", route: "benchmarks" });
    expect(validateAction({ type: "navigate", route: "recognize", query: { sample: "synthetic-02" } })).not.toBeNull();
    expect(validateAction({ type: "highlight", target: "verify.run", requires_user_click: true })).toEqual({ type: "highlight", target: "verify.run" });
    for (const bad of [
      { type: "navigate", route: "https://example.invalid" },
      { type: "navigate", route: "recognize", query: { sample: "../../etc" } },
      { type: "navigate", route: "recognize", query: { evil: "1" } },
      { type: "highlight", target: "body" },
      { type: "run_inference" }, { type: "export" }, { type: "clear_session" }, { type: "execute_script", code: "alert(1)" },
      null, "navigate",
    ]) expect(validateAction(bad)).toBeNull();
  });
  it("labels actions without promising to press anything", () => {
    expect(actionLabel({ type: "highlight", target: "dashboard.export" })).toBe("Show me: Where to export");
    expect(actionLabel({ type: "start_tour", tour: "verify-full-cheque" })).toContain("Guide me");
  });
});

describe("Pip context", () => {
  it("carries codes and states, never values or file names, and shares a result only on request", () => {
    publishStatus("ok", "ok");
    publishLab({ kind: "verification", source: "cheque", mode: "baseline", inputReady: true, busy: false,
      boxes: { figures: true, words: true }, lastError: null,
      result: { requestId: "abc123", decision: "review", reasons: ["written_amount_unparseable"], parseStatus: ["parsed", "unparseable"] } });
    const hidden = buildPipContext("/verify", false);
    expect(hidden.resultShared).toBe(false);
    expect(hidden).not.toHaveProperty("result");
    expect(hidden.lab).toEqual({ kind: "verification", source: "cheque", mode: "baseline", inputReady: true, busy: false, boxes: { figures: true, words: true } });
    const shared = buildPipContext("/verify", true);
    expect(shared.result).toEqual({ provenance: "live", decision: "review", reasons: ["written_amount_unparseable"],
      fields: [{ parseStatus: "parsed" }, { parseStatus: "unparseable" }] });
    expect(JSON.stringify(shared)).not.toMatch(/\.png|\.jpg|raw|parsed_value|\d{3,}/);
    publishLab(null);
  });
  it("reduces backend reasons to their codes", () => {
    expect(reasonCodes(["values_disagree: numeric 25000.00 != written 1.00", "bad reason!"])).toEqual(["values_disagree"]);
  });
});
