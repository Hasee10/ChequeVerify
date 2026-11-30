/**
 * What Pip may know about the workspace. Pages publish real React state here; Pip reads it when the
 * user asks a question. Only enumerations and codes are stored: never images, file names, recognised
 * text or amounts. A result's decision and reason codes are sent only after the user presses
 * "Share this result" in Pip's panel.
 */
import { useSyncExternalStore } from "react";

export type Connection = "loading" | "ok" | "offline" | "error" | "unavailable";
export interface LabState {
  kind: "recognition" | "verification";
  source: "sample" | "upload" | "cheque" | "crops";
  mode: "baseline" | "proposed" | "both";
  inputReady: boolean;
  boxes?: { figures: boolean; words: boolean };
  busy: boolean;
  lastError: { status: number | null; code: string | null } | null;
  /** Present only after a live result arrives; the request id identifies which result is shared. */
  result: {
    requestId: string | null;
    decision?: "accept" | "flag" | "review";
    reasons: string[];
    parseStatus: ("parsed" | "unparseable")[];
  } | null;
}
interface PipState {
  backend: Connection;
  model: Connection;
  lab: LabState | null;
}

let state: PipState = { backend: "loading", model: "loading", lab: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function publishStatus(backend: Connection, model: Connection) {
  if (state.backend === backend && state.model === model) return;
  state = { ...state, backend, model };
  emit();
}
export function publishLab(lab: LabState | null) {
  if (JSON.stringify(lab) === JSON.stringify(state.lab)) return;
  state = { ...state, lab };
  emit();
}
export function usePipState() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => state,
  );
}
export function pipStateSnapshot() {
  return state;
}

/** Reason codes only, from strings such as "values_disagree: numeric 25000.00 != written 1.00". */
export function reasonCodes(reasons: string[]) {
  return reasons.map((r) => r.split(":")[0].trim()).filter((c) => /^[a-z_]{3,40}$/.test(c));
}

/** The context sent with a question, matching the server's sanitiser (pipkb.retrieve.sanitise_context). */
export function buildPipContext(pathname: string, shareResult: boolean) {
  const s = state;
  const lab = s.lab;
  const shared = Boolean(shareResult && lab?.result);
  return {
    route: pathname,
    backend: s.backend,
    model: s.model,
    ...(lab?.lastError ? { lastError: lab.lastError } : {}),
    resultShared: shared,
    ...(shared && lab?.result
      ? {
          result: {
            provenance: "live",
            decision: lab.result.decision,
            reasons: lab.result.reasons,
            fields: lab.result.parseStatus.map((p) => ({ parseStatus: p })),
          },
        }
      : {}),
    ...(lab
      ? { lab: { kind: lab.kind, source: lab.source, mode: lab.mode, inputReady: lab.inputReady, busy: lab.busy, ...(lab.boxes ? { boxes: lab.boxes } : {}) } }
      : {}),
  };
}
