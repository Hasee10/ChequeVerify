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
// What Pip says first on each workspace page (local text only).
export function guideIntro(pathname: string) {
  if (pathname === "/")
    return "Hi, I'm Pip. This page follows one crop from its pixels to a decision. Ask me about ATHN, the three recorded cases, or what agreement does and does not prove.";
  if (pathname === "/benchmarks")
    return "Need a hand reading these results? I can explain CER, the heatmap, and the limits of the study.";
  if (pathname === "/verify")
    return "Add a figures crop and a words crop. I'll help you read the comparison. Remember: agreement checks values, not authenticity.";
  if (pathname === "/recognize")
    return "Pick a DEV sample or upload a consented field crop, then compare the baseline and ATHN on identical pixels.";
  return "Welcome back. Start with one field in the Live lab, or compare two amounts in Cheque verification. I can explain any result.";
}
// Pip's short, local guidance for the dashboard. Frontend only: no model,
// chat service or backend call is involved.
const dashboardTips = [
  {
    to: "/verify",
    title: "Cheque verification",
    text: "Give a figures crop and a words crop. Agreement compares the two values; it does not prove a cheque is authentic.",
  },
  {
    to: "/recognize",
    title: "Amount recognition",
    text: "Read one field with the baseline, with ATHN, or both on identical pixels.",
  },
  {
    to: "/benchmarks",
    title: "Research benchmarks",
    text: "CER and decision counts are frozen. Filters change the view, not the results.",
  },
];
export function DashboardGuide() {
  const runs = useSessionRuns();
  return (
    <aside className="dash-guide" aria-labelledby="dash-guide-title">
      <GuideCharacter />
      <div className="dash-guide-intro">
        <strong id="dash-guide-title">Pip, your field guide</strong>
        <p>
          {runs.length
            ? `${runs.length} live ${runs.length === 1 ? "request" : "requests"} in this tab. Where next?`
            : "New here? Start with one field, then compare two."}
        </p>
      </div>
      <ul className="dash-guide-tips">
        {dashboardTips.map((tip) => (
          <li key={tip.to}>
            <Link to={tip.to}>
              <span>
                {tip.title} <ArrowUpRight size={13} aria-hidden="true" />
              </span>
              <small>{tip.text}</small>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
export function guideAnswer(question: string) {
  const q = question.toLowerCase();
  if (/authentic|fraud|safe/.test(q))
    return "ChequeVerify compares recognised amounts. Agreement does not establish cheque authenticity or detect fraud. The final judgement belongs to a person.";
  if (/athn|scale|baseline|prepar/.test(q))
    return "Baseline uses the original preparation. ATHN estimates text height and adjusts its scale before the same frozen LoGo-HTR recogniser. Compare both on the same field in the Live lab.";
  if (/bench|cer|chart|heatmap|research/.test(q))
    return "CER counts substitutions, deletions and insertions per reference character; lower is better, and insertions can push it above 100%. The heatmap shows actual pair-decision counts. Research is frozen; filters change the view, not the results.";
  if (/null|parse|review|wrong|fail/.test(q))
    return "A null value means the raw reading did not satisfy the strict amount grammar. It stays unresolved. If either field cannot be parsed, verification asks for human review. Raw text is never silently corrected.";
  if (/key|groq|api|chat/.test(q))
    return "I am the local field guide. Groq chat will be connected later through a server-side endpoint; no API key is stored in this browser.";
  if (/latency|time|slow/.test(q))
    return "The live timer measures how long this browser waits. Result cards show the backend's own preprocessing, queue and inference timings. Calls run sequentially; large written fields can take longer.";
  return "Open the Live lab, choose a DEV sample or upload a synthetic/consented field crop, then run recognition. Choose Compare both for baseline and ATHN on identical pixels. To compare two amounts, open Cheque verification and provide a figures crop and a words crop.";
}
export function WorkspaceAssistant() {
  const panelId = useId();
  const [open, setOpen] = useState(false),
    [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<
    { role: "user" | "guide"; text: string }[]
  >([]);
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
  function ask(value: string) {
    if (!value.trim()) return;
    setMessages((m) => [
      ...m,
      { role: "user", text: value.slice(0, 500) },
      { role: "guide", text: guideAnswer(value) },
    ]);
    setQuestion("");
  }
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
              <small>Local guidance · no AI service involved</small>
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
            {messages.map((m, i) => (
              <p key={i} className={`guide-bubble ${m.role}`}>
                {m.text}
              </p>
            ))}
          </div>
          <div className="guide-suggestions">
            {[
              "How do I test a field?",
              "What does ATHN do?",
              "Why human review?",
            ].map((q) => (
              <button key={q} onClick={() => ask(q)}>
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
              ask(question);
            }}
          >
            <input
              ref={input}
              aria-label="Ask the local field guide"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              placeholder="Ask about the workspace…"
            />
            <button disabled={!question.trim()} aria-label="Ask Pip">
              <Send size={17} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
