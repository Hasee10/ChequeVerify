/**
 * Validates and runs Pip's proposed actions, only after the user clicks one. Supported: navigate to a
 * known route (with allowlisted query values), highlight a control by its data-pip-target, open a
 * read-only drawer, and step through a tour. Highlighting never presses the control.
 */
import { labSamples } from "./sampleLibrary";
import { PIP_DRAWERS, PIP_ROUTES, PIP_TARGETS, PIP_TOURS } from "./pipRegistry";

export type PipAction =
  | { type: "navigate"; route: string; query?: Record<string, string> }
  | { type: "highlight"; target: string }
  | { type: "open_drawer"; drawer: string }
  | { type: "start_tour"; tour: string };

const ROUTE_PATH = Object.fromEntries(Object.entries(PIP_ROUTES).map(([id, r]) => [id, r.path])) as Record<string, string>;
const PATH_ROUTE = Object.fromEntries(Object.entries(ROUTE_PATH).map(([id, p]) => [p, id]));

/** Returns a validated copy, or null for anything outside the allowlist. */
export function validateAction(raw: unknown): PipAction | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (a.type === "navigate" && typeof a.route === "string" && a.route in PIP_ROUTES) {
    const allowed = (PIP_ROUTES as Record<string, { query: readonly string[] }>)[a.route].query;
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries((a.query as Record<string, unknown>) ?? {})) {
      if (!allowed.includes(k) || typeof v !== "string") return null;
      if (k === "sample" && !labSamples.some((s) => s.id === v)) return null;
      if (k === "upload" && v !== "1") return null;
      if (k === "example" && !/^[a-z0-9_-]{2,40}$/.test(v)) return null;
      query[k] = v;
    }
    return { type: "navigate", route: a.route, ...(Object.keys(query).length ? { query } : {}) };
  }
  if (a.type === "highlight" && typeof a.target === "string" && a.target in PIP_TARGETS) return { type: "highlight", target: a.target };
  if (a.type === "open_drawer" && typeof a.drawer === "string" && a.drawer in PIP_DRAWERS) return { type: "open_drawer", drawer: a.drawer };
  if (a.type === "start_tour" && typeof a.tour === "string" && a.tour in PIP_TOURS) return { type: "start_tour", tour: a.tour };
  return null;
}

export function actionLabel(a: PipAction): string {
  switch (a.type) {
    case "navigate": return `Open ${(PIP_ROUTES as Record<string, { title: string }>)[a.route].title}`;
    case "highlight": return `Show me: ${PIP_TARGETS[a.target].purpose.replace(/; Pip never .*$/, "")}`;
    case "open_drawer": return `Open the ${a.drawer.replace("-", " ")} panel`;
    case "start_tour": return `Guide me: ${PIP_TOURS[a.tour].title}`;
  }
}

/** The route a target lives on, preferring the page the user is already on. */
function routeFor(target: string, pathname: string) {
  const routes = PIP_TARGETS[target].routes;
  if (routes.includes("*") || routes.includes(PATH_ROUTE[pathname])) return pathname;
  return ROUTE_PATH[routes[0]];
}

async function waitFor(selector: string, ms = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

export async function highlight(target: string, pathname: string, navigate: (to: string) => void) {
  const where = routeFor(target, pathname);
  if (where !== pathname) navigate(where);
  const el = await waitFor(`[data-pip-target="${CSS.escape(target)}"]`);
  if (!el) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.remove("pip-highlight");
  void el.offsetWidth;                                   // restart the animation
  el.classList.add("pip-highlight");
  window.setTimeout(() => el.classList.remove("pip-highlight"), 4200);
  return true;
}

export async function runAction(a: PipAction, pathname: string, navigate: (to: string) => void): Promise<boolean> {
  switch (a.type) {
    case "navigate": {
      const qs = a.query ? `?${new URLSearchParams(a.query)}` : "";
      navigate(ROUTE_PATH[a.route] + qs);
      return true;
    }
    case "highlight":
      return highlight(a.target, pathname, navigate);
    case "open_drawer": {
      const where = ROUTE_PATH[PIP_DRAWERS[a.drawer]];
      if (where !== pathname) {
        navigate(where);
        await new Promise((r) => setTimeout(r, 600));
      }
      window.dispatchEvent(new CustomEvent("pip:open-drawer", { detail: { drawer: a.drawer } }));
      return true;
    }
    case "start_tour":
      return true;                                       // the panel steps through PIP_TOURS itself
  }
}
