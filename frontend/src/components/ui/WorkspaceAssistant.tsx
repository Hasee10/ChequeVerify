import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Send, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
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
import { factProvenance, guideIntro, guideService, type GuideReply } from "../../lib/guideService";
export function WorkspaceAssistant() {
  const panelId = useId();
  const [open, setOpen] = useState(false),
    [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<({ role: "user"; text: string } | ({ role: "guide" } & GuideReply))[]>([]);
  const [thinking, setThinking] = useState(false);
  const location = useLocation(),
    runs = useSessionRuns();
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
    try {
      const reply = await guideService.ask(text, { pathname: location.pathname });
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
              maxLength={500}
              placeholder="Ask about the workspace…"
            />
            <button disabled={!question.trim() || thinking} aria-label="Ask Pip">
              <Send size={17} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
