import { useCallback, useEffect, useRef, useState, type FocusEvent } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Steps through `steps` automatically. The tour holds while the visitor
 * hovers or keyboard-focuses the section, while it is off screen and while
 * the page is hidden. A manual choice never stops it: the chosen step gets a
 * full dwell once interaction ends. Reduced motion starts with it stopped.
 */
export function useAutoTour<T extends string>(
  steps: readonly { id: T; dwell: number }[],
  { active = true }: { active?: boolean } = {},
) {
  const dwellOf = (id: T) => steps.find((s) => s.id === id)?.dwell ?? steps[0].dwell;
  const [current, setCurrent] = useState<T>(steps[0].id);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [holding, setHolding] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  // Bumped by any manual choice so the timer restarts even for the same step.
  const [tourKey, setTourKey] = useState(0);
  const [node, setNode] = useState<HTMLElement | null>(null);
  const remaining = useRef(dwellOf(steps[0].id)), timed = useRef<T | null>(steps[0].id);
  const running = active && playing && !holding && onScreen && pageVisible;

  useEffect(() => {
    if (!node) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: .25 });
    io.observe(node);
    const visibility = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", visibility); };
  }, [node]);

  useEffect(() => {
    if (timed.current !== current) { timed.current = current; remaining.current = dwellOf(current); }
    if (!running) return;
    const started = performance.now();
    const timer = window.setTimeout(() => {
      const index = steps.findIndex((s) => s.id === current);
      setCurrent(steps[(index + 1) % steps.length].id);
    }, remaining.current);
    return () => { window.clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (performance.now() - started)); };
  }, [running, current, tourKey]);

  /** Show a step now and give it a full dwell. */
  const choose = useCallback((id: T) => { timed.current = null; setTourKey((k) => k + 1); setCurrent(id); }, []);
  /** Restart the current step's dwell (e.g. after changing the content). */
  const restart = useCallback(() => { timed.current = null; setTourKey((k) => k + 1); }, []);
  const holdProps = {
    onPointerEnter: () => setHolding(true),
    onPointerLeave: () => setHolding(false),
    // Only keyboard focus holds the tour; a mouse click leaves no lasting hold.
    onFocus: (event: FocusEvent) => {
      if ((event.target as HTMLElement).matches?.(":focus-visible")) setHolding(true);
    },
    onBlur: () => setHolding(false),
  };
  const state = running ? "running" : !playing ? "paused" : holding ? "held" : !onScreen || !pageVisible ? "offscreen" : "inactive";
  return { current, choose, restart, playing, setPlaying, running, onScreen, pageVisible, tourKey, dwell: dwellOf(current), rootRef: setNode, holdProps, state };
}
