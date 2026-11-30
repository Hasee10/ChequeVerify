import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Send, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSessionRuns } from "../../lib/sessionRuns";

const Character3D = lazy(() => import("./GuideCharacter3D"));
export function GuideCharacter({ greet = 0 }: { greet?: number }) {
  return (
    <span className="guide-character" aria-hidden="true">
      <Suspense fallback={<span className="guide-model-fallback">✦</span>}>
        <Character3D greet={greet} />
      </Suspense>
    </span>
  );
}
// Guidance text and its service live in lib/guideService (local only today).
export { guideAnswer, guideIntro } from "../../lib/guideService";
import { factProvenance, guideIntro, guideService, type GuideReply, type GuideTurn } from "../../lib/guideService";
import { usePipState } from "../../lib/pipContext";
import { actionLabel, highlight, runAction, type PipAction } from "../../lib/pipActions";
import { PIP_TARGETS, PIP_TOURS } from "../../lib/pipRegistry";

const CONSENT_KEY = "chequeverify.pip.consent";
function readConsent(): "ai" | "local" | null {
  try {
    const v = sessionStorage.getItem(CONSENT_KEY);
    return v === "ai" || v === "local" ? v : null;
  } catch {
    return null;
  }
}
export function WorkspaceAssistant() {
  const panelId = useId();
  const [open, setOpen] = useState(false),
    [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<({ role: "user"; text: string } | ({ role: "guide" } & GuideReply))[]>([]);
  const [thinking, setThinking] = useState(false);
  const location = useLocation(),
    navigate = useNavigate(),
    runs = useSessionRuns(),
    pip = usePipState();
  // Privacy: questions go to the AI service only after the user chooses it for this tab.
  const [consent, setConsentState] = useState(readConsent);
  const setConsent = (v: "ai" | "local") => {
    setConsentState(v);
    try { sessionStorage.setItem(CONSENT_KEY, v); } catch { /* the choice still applies to this panel */ }
  };
  // A result is shared only by an explicit click, and only that result (identified by its request id).
  const currentResult = pip.lab?.result ?? null;
  const [sharedFor, setSharedFor] = useState<string | null>(null);
  const shared = Boolean(currentResult && sharedFor && currentResult.requestId === sharedFor);
  const [tour, setTour] = useState<{ id: string; step: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null),
    input = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  // Pip waves when it first appears and again on each workspace page change.
  const [greet, setGreet] = useState(0), seenPath = useRef(location.pathname);
  useEffect(() => {
    if (seenPath.current === location.pathname) return;
    seenPath.current = location.pathname;
    setGreet((g) => g + 1);
  }, [location.pathname]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages]);
  async function ask(value: string) {
    if (!value.trim() || thinking) return;
    const text = value.slice(0, 500);
    setMessages((m) => [...m, { role: "user", text }]);
    setQuestion("");
    setThinking(true);
    const history: GuideTurn[] = messages.slice(-6).map((m) => ({ role: m.role === "user" ? "user" : "pip", text: m.text }));
    try {
      const reply = await guideService.ask(text, {
        pathname: location.pathname, history, shareResult: shared, allowExternal: consent === "ai",
      });
      setMessages((m) => [...m, { role: "guide", ...reply }]);
    } finally {
      setThinking(false);
    }
  }
  const suggestions =
    location.pathname === "/verify"
      ? ["How do I draw the boxes?", "Why human review?", "Does agreement prove authenticity?"]
      : location.pathname === "/benchmarks"
        ? ["What is CER?", "How do I read the outcome matrix?", "What does ATHN do?"]
        : ["How do I test a field?", "What does ATHN do?", "Why human review?"];
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  async function act(a: PipAction) {
    if (a.type === "start_tour") {
      setTour({ id: a.tour, step: 0 });
      await highlight(PIP_TOURS[a.tour].steps[0], location.pathname, navigate);
      return;
    }
    await runAction(a, location.pathname, navigate);
  }
  async function tourStep(step: number) {
    if (!tour) return;
    const steps = PIP_TOURS[tour.id].steps;
    if (step >= steps.length) { setTour(null); return; }
    setTour({ id: tour.id, step });
    await highlight(steps[step], location.pathname, navigate);
  }
  return (
    <>
      <button
        ref={trigger}
        className="guide-trigger"
        onClick={() => setOpen(!open)}
        aria-label={open ? "Close field guide" : "Open field guide"}
        aria-expanded={open}
        aria-controls={panelId}
      >
        <GuideCharacter greet={greet} />
        <span>
          <strong>Pip, your field guide</strong>
          <small>A little help, closer to the evidence.</small>
        </span>
        <span className="guide-status" />
      </button>
      {open && (
        <section
          id={panelId}
          className="guide-panel"
          role="dialog"
          aria-label="Pip field guide"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
        >
          <header>
            <div>
              <strong>Pip / Field guide</strong>
              <small>Answers cite project sources · not a verdict on any cheque</small>
            </div>
            <button onClick={close} aria-label="Close field guide panel">
              <X size={18} />
            </button>
          </header>
          <div
            className="guide-messages"
            ref={log}
            role="log"
            aria-live="polite"
          >
            <p className="guide-bubble">
              {guideIntro(location.pathname)}{" "}
              {runs.length
                ? `${runs.length} live requests recorded in this tab.`
                : "Your live session is ready to start."}
            </p>
            {messages.map((m, i) =>
              m.role === "user" ? (
                <p key={i} className="guide-bubble user">{m.text}</p>
              ) : (
                <div key={i} className="guide-bubble guide guide-reply">
                  <p className="guide-answer">{m.text}</p>
                  {!!m.facts?.length && (
                    <ul className="guide-facts" aria-label="Exact values used">
                      {m.facts.map((f) => (
                        <li key={f.ref}>
                          <b>[{f.ref}]</b> {f.label}:{" "}
                          <strong>
                            {Array.isArray(f.value) ? f.value.join(", ") : String(f.value)}
                            {f.unit && !Array.isArray(f.value) ? ` ${f.unit}` : ""}
                          </strong>
                          <small>{factProvenance(f.kind)}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!!m.sources?.length && (
                    <ul className="guide-cites" aria-label="Sources">
                      {m.sources.map((s) => (
                        <li key={s.ref} title={`${s.path} § ${s.section}`}>
                          <b>[{s.ref}]</b> {s.title} <small>{s.path}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!!m.actions?.length && (
                    <div className="guide-actions" aria-label="Suggested actions">
                      {m.actions.map((a, j) => (
                        <button key={j} type="button" onClick={() => void act(a)}>
                          {actionLabel(a)}
                        </button>
                      ))}
                    </div>
                  )}
                  <small className="guide-source">
                    {m.source === "server"
                      ? m.mode === "groq"
                        ? "AI answer from cited project sources"
                        : "Local guidance from project sources"
                      : "Local guidance"}
                  </small>
                  {m.notice && m.source === "local" && <small className="guide-note">{m.notice}</small>}
                </div>
              ),
            )}
            {thinking && (
              <p className="guide-bubble guide guide-thinking" role="status">
                Checking the project sources…
              </p>
            )}
          </div>
          {tour && (
            <div className="guide-tour" role="status">
              <strong>{PIP_TOURS[tour.id].title}</strong>
              <span>
                Step {tour.step + 1} of {PIP_TOURS[tour.id].steps.length}:{" "}
                {PIP_TARGETS[PIP_TOURS[tour.id].steps[tour.step]].purpose.replace(/; Pip never .*$/, "")}
              </span>
              <div>
                <button type="button" onClick={() => void tourStep(tour.step + 1)}>
                  {tour.step + 1 < PIP_TOURS[tour.id].steps.length ? "Next" : "Finish"}
                </button>
                <button type="button" onClick={() => setTour(null)}>End guide</button>
              </div>
            </div>
          )}
          {consent === null ? (
            <div className="guide-consent">
              <p>
                For cited answers, your question, this page&apos;s status (connection, mode, error codes) and recent
                questions are sent to Groq, an external AI service. Images, file names and amounts are never sent.
                Please don&apos;t type personal or bank details.
              </p>
              <div>
                <button type="button" onClick={() => setConsent("ai")}>Use cited AI answers</button>
                <button type="button" onClick={() => setConsent("local")}>Local guidance only</button>
              </div>
            </div>
          ) : (
            <p className="guide-privacy">
              {consent === "ai" ? "Cited AI answers (Groq)" : "Local guidance only"} ·{" "}
              <button type="button" onClick={() => setConsent(consent === "ai" ? "local" : "ai")}>
                {consent === "ai" ? "Switch to local only" : "Use cited AI answers"}
              </button>
            </p>
          )}
          {currentResult && (
            <p className="guide-share">
              {shared ? (
                <>
                  Sharing this result&apos;s decision and reason codes (no images or amounts) ·{" "}
                  <button type="button" onClick={() => setSharedFor(null)}>Stop sharing</button>
                </>
              ) : (
                <button type="button" onClick={() => setSharedFor(currentResult.requestId)}>
                  Share this result with Pip
                </button>
              )}
            </p>
          )}
          <div className="guide-suggestions">
            {suggestions.map((q) => (
              <button key={q} onClick={() => void ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <Link to="/recognize" onClick={() => setOpen(false)}>
            Open the live lab <ArrowUpRight size={14} />
          </Link>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(question);
            }}
          >
            <input
              ref={input}
              aria-label="Ask Pip, the field guide"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={consent === null}
              maxLength={500}
              placeholder="Ask about the workspace…"
            />
            <button disabled={!question.trim() || thinking || consent === null} aria-label="Ask Pip">
              <Send size={17} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
