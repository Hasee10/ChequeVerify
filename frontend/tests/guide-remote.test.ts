import { describe, expect, it } from "vitest";
import { createRemoteGuide, factProvenance } from "../src/lib/guideService";

const reply = {
  answer: "On the locked test split CER went from 1.0135 [F1] to 0.5993 [F2].",
  mode: "groq",
  notice: "AI answer from cited project sources",
  route: "exact_fact",
  disposition: "answer",
  sources: [],
  facts: [
    { ref: "F1", id: "bench.D6_syn_numeric_SYNTHETIC.cer.baseline", label: "Synthetic numeric fields: CER, baseline", value: 1.0135, kind: "research_frozen", source: "x" },
  ],
};

describe("Pip's remote guide", () => {
  it("posts only the question and the page, and keeps the server's evidence", async () => {
    let sent: unknown;
    const guide = createRemoteGuide("/api/pip", (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify(reply), { status: 200 });
    }) as typeof fetch);
    const r = await guide.ask("What was the CER?", { pathname: "/benchmarks" });
    const body = sent as { question: string; context: { route: string; resultShared: boolean }; history: unknown[]; allow_external: boolean };
    expect(body.question).toBe("What was the CER?");
    expect(body.context.route).toBe("/benchmarks");
    expect(body.context.resultShared).toBe(false);
    expect(body.history).toEqual([]);
    expect(body.allow_external).toBe(true);
    expect(r.source).toBe("server");
    expect(r.mode).toBe("groq");
    expect(r.facts?.[0].value).toBe(1.0135);
  });
  it("falls back to local guidance when the endpoint is unavailable", async () => {
    const down = createRemoteGuide("/api/pip", (async () => { throw new TypeError("offline"); }) as typeof fetch);
    const r = await down.ask("Does agreement prove authenticity?", { pathname: "/verify" });
    expect(r.source).toBe("local");
    expect(r.text).toContain("does not establish cheque authenticity");
    expect(r.notice).toContain("unavailable");
    const error = createRemoteGuide("/api/pip", (async () => new Response("{}", { status: 500 })) as typeof fetch);
    expect((await error.ask("x", { pathname: "/" })).source).toBe("local");
  });
  it("labels research numbers so they are never read as live results", () => {
    expect(factProvenance("research_frozen")).toContain("locked test split");
    expect(factProvenance("saved_capture")).toContain("recorded");
  });
});
