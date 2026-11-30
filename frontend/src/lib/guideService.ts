/**
 * Pip's guidance sources.
 * - The remote guide calls POST /api/pip (a Vercel function in production; `python -m pipkb serve`
 *   locally). The server retrieves project evidence, asks Groq with a key only the server holds,
 *   validates the answer and returns it with its sources. No key is ever placed in frontend code,
 *   VITE_* variables or Git.
 * - localGuide is fixed keyword text, used whenever the endpoint is unavailable or the user chose
 *   local guidance only.
 */
import { buildPipContext } from "./pipContext";
import { validateAction, type PipAction } from "./pipActions";
export interface GuideSource { ref: string; entry: string; title: string; path: string; section: string }
export interface GuideFact {
  ref: string;
  id: string;
  label: string;
  value: unknown;
  unit?: string | null;
  kind: "research_frozen" | "documented" | "model_info" | "backend_config" | "saved_capture";
  source: string;
}
export interface GuideReply {
  text: string;
  /** "local" = fixed text in the browser; "server" = cited answer from /api/pip. */
  source: "local" | "server";
  /** Server replies: "groq" = validated AI answer; "local" = answered from evidence without a model. */
  mode?: "groq" | "local";
  notice?: string;
  sources?: GuideSource[];
  facts?: GuideFact[];
  route?: string;
  disposition?: string;
  /** Validated against the allowlist; each runs only when the user clicks it. */
  actions?: PipAction[];
  /** Why the server answered without the AI model, if it did. */
  fallbackReason?: string | null;
}
export interface GuideTurn { role: "user" | "pip"; text: string }
export interface GuideAskContext {
  pathname: string;
  /** Earlier turns (sent as data for follow-ups; bounded and trimmed here). */
  history?: GuideTurn[];
  /** The user pressed "Share this result": send its decision and reason codes. */
  shareResult?: boolean;
  /** false = the user chose local guidance only; nothing is sent to the AI service. */
  allowExternal?: boolean;
}
export interface GuideService {
  id: string;
  /** Shown next to every reply so its origin is never ambiguous. */
  label: string;
  ask(question: string, context: GuideAskContext): Promise<GuideReply>;
}
/** The browser waits at most this long; the server's own budget (18 s) and Vercel's limit (25 s) sit inside it. */
export const GUIDE_TIMEOUT_MS = 24000;
const MAX_TURNS = 6, MAX_TURN_CHARS = 400;

/** What Pip says first on each page (local text only). */
export function guideIntro(pathname: string) {
  if (pathname === "/")
    return "Hi, I'm Pip. This page follows one crop from its pixels to a decision. Ask me about ATHN, the three recorded cases, or what agreement does and does not prove.";
  if (pathname === "/benchmarks")
    return "Need a hand reading these results? I can explain CER, the outcome matrix, and the limits of the study.";
  if (pathname === "/verify")
    return "Upload a full cheque and draw the two amount boxes, or use two field crops. I'll help you read the comparison. Remember: agreement checks values, not authenticity.";
  if (pathname === "/recognize")
    return "Pick a DEV sample or upload a consented field crop, then compare the baseline and ATHN on identical pixels.";
  return "Welcome back. Start with one field in Amount recognition, or verify a cheque. I can explain any result.";
}

export function guideAnswer(question: string) {
  const q = question.toLowerCase();
  if (/authentic|fraud|safe/.test(q))
    return "ChequeVerify compares recognised amounts. Agreement does not establish cheque authenticity or detect fraud. The final judgement belongs to a person.";
  if (/athn|scale|baseline|prepar/.test(q))
    return "Baseline uses the original preparation. ATHN estimates text height and adjusts its scale before the same frozen LoGo-HTR recogniser. Compare both on the same field in Amount recognition.";
  if (/bench|cer|chart|heatmap|matrix|research/.test(q))
    return "CER counts substitutions, deletions and insertions per reference character; lower is better, and insertions can push it above 100%. The outcome matrix shows actual pair-decision counts. Research is frozen; filters change the view, not the results.";
  if (/null|parse|review|wrong|fail/.test(q))
    return "A null value means the raw reading did not satisfy the strict amount grammar. It stays unresolved. If either field cannot be parsed, verification asks for human review. Raw text is never silently corrected.";
  if (/box|draw|cheque|roi|upload/.test(q))
    return "In Cheque verification choose Full cheque, upload a PNG or JPEG, then drag a box around the amount in figures and another around the amount in words. The previews show exactly the pixels that will be sent.";
  if (/key|groq|api|chat|ai/.test(q))
    return "These answers are fixed local guidance, not an AI model. Cited AI answers come from a server-side endpoint when it is reachable; no API key is stored in this browser.";
  if (/latency|time|slow/.test(q))
    return "The live timer measures how long this browser waits. Result cards show the backend's own preprocessing, queue and inference timings. Calls run one after another; large written fields can take longer.";
  return "Choose a DEV sample or upload a synthetic or consented field crop in Amount recognition, then run it. To compare two amounts, open Cheque verification and draw the two boxes on a full cheque, or provide two crops.";
}

export const localGuide: GuideService = {
  id: "local",
  label: "Local guidance",
  ask: async (question) => ({ text: guideAnswer(question), source: "local" }),
};

/** Provenance wording for a fact, so research numbers are never read as the user's own results. */
export function factProvenance(kind: GuideFact["kind"]) {
  return {
    research_frozen: "Frozen research result, locked test split",
    documented: "Documented research value",
    model_info: "Model setting",
    backend_config: "Backend setting",
    saved_capture: "Saved recorded capture",
  }[kind];
}

export function createRemoteGuide(endpoint = "/api/pip", fetcher: typeof fetch = fetch, timeoutMs = GUIDE_TIMEOUT_MS): GuideService {
  return {
    id: "remote",
    label: "Cited answers",
    async ask(question, context) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetcher(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            context: buildPipContext(context.pathname, Boolean(context.shareResult)),
            history: (context.history ?? []).slice(-MAX_TURNS).map((h) => ({ role: h.role, text: h.text.slice(0, MAX_TURN_CHARS) })),
            allow_external: context.allowExternal !== false,
          }),
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok || typeof body?.answer !== "string") throw new Error("unavailable");
        return {
          text: body.answer,
          source: "server",
          mode: body.mode === "groq" ? "groq" : "local",
          notice: body.notice,
          sources: Array.isArray(body.sources) ? body.sources : [],
          facts: Array.isArray(body.facts) ? body.facts : [],
          route: body.route,
          disposition: body.disposition,
          actions: (Array.isArray(body.actions) ? body.actions : []).map(validateAction).filter((a: PipAction | null): a is PipAction => a !== null),
          fallbackReason: body.validation?.fallback_reason ?? null,
        };
      } catch {
        const local = await localGuide.ask(question, context);
        return { ...local, notice: "Cited answers are unavailable right now; this is local guidance." };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** The service Pip uses: cited answers from the server, with local guidance as the fallback. */
export const guideService: GuideService = createRemoteGuide();
