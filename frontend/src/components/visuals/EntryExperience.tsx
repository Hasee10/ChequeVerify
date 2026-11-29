import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { ease, IDENTITY_DURATION, identityPhase, nextSlideScroll, OPENING,
  openingPose, openingProgress, slideProgress, specimenVisibility,
  type OpeningSceneState } from "./openingMotion";
import { openingFrames, OpeningSlideBody, slideDescriptions, slideNotes } from "./OpeningSlides";
import { RibbonPoster } from "./RibbonPoster";
export { openingFrames } from "./OpeningSlides";
export { openingProgress, specimenVisibility } from "./openingMotion";
const OpeningBrandScene = lazy(() => import("./OpeningBrandScene"));

export function EntryExperience({ onEnter }: { onEnter: () => void }) {
  const [controlsReady, setControlsReady] = useState(false);
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null);
  const plates = useRef<(HTMLElement | null)[]>([]), enter = useRef(onEnter);
  const wake = useRef<() => void>(() => {}), ready = useRef(false);
  const fallback = useRef<HTMLImageElement>(null);
  const sceneState = useRef<OpeningSceneState>({
    phase: 0, elapsed: 0, logoOpacity: 0, reduced: false,
    anchor: { x: 0, y: 0, height: 39 }, siteAnchor: { x: 0, y: 0, height: 44 },
  });
  useEffect(() => { enter.current = onEnter; }, [onEnter]);
  useEffect(() => {
    const section = root.current!, surface = stage.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const previousRestoration = history.scrollRestoration;
    const htmlOverflow = document.documentElement.style.overflow, bodyOverflow = document.body.style.overflow;
    history.scrollRestoration = "manual";
    document.documentElement.style.overflow = document.body.style.overflow = "hidden";
    scrollTo(0, 0);
    let frame = 0, completed = false, elapsed = 0, previousTime: number | undefined;
    let previousPaint = 0;
    const loadDeadline = performance.now() + 1800;
    ready.current = false;
    setControlsReady(false);
    section.dataset.playback = surface.dataset.playback = "identity";
    function unlock() {
      if (ready.current) return;
      ready.current = true;
      section.dataset.playback = surface.dataset.playback = "slides";
      document.documentElement.style.overflow = htmlOverflow;
      document.body.style.overflow = bodyOverflow;
      setControlsReady(true);
    }
    function update(now = performance.now()) {
      frame = 0;
      if (completed || document.hidden) return;
      if (!ready.current && now - previousPaint < 32) { schedule(); return; }
      previousPaint = now;
      let progress;
      if (!ready.current) {
        const loaded = Boolean(surface.dataset.brandScene) || now >= loadDeadline;
        if (loaded && previousTime !== undefined) elapsed += now - previousTime;
        previousTime = loaded ? now : undefined;
        if (reduced.matches) elapsed = IDENTITY_DURATION;
        progress = openingProgress(identityPhase(elapsed, reduced.matches), 1);
        if (elapsed >= IDENTITY_DURATION) unlock();
      } else progress = slideProgress(-section.getBoundingClientRect().top, section.offsetHeight - innerHeight);
      const { phase, plate, dissolve } = progress;
      const pose = openingPose(phase, reduced.matches);
      const first = Math.floor(plate), weight = plate - first;
      const a = openingFrames[first].color, b = openingFrames[Math.min(3, first + 1)].color;
      surface.style.backgroundColor = `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * weight)).join(",")})`;
      surface.style.opacity = String(1 - dissolve);
      surface.dataset.openingPhase = phase < OPENING.dockEnd ? "identity" : "evidence";
      let logoOpacity = 0, anchor = sceneState.current.anchor;
      plates.current.forEach((image, index) => {
        if (!image) return;
        const delta = index - plate, direction = openingFrames[index].side;
        const opacity = specimenVisibility(index, plate, reduced.matches) * pose.gallery;
        image.style.opacity = String(opacity);
        image.style.visibility = opacity > .001 ? "visible" : "hidden";
        image.style.transform = reduced.matches ? "translate(-50%, -50%)"
          : `translate3d(calc(-50% + ${delta * 14 * direction}vw), calc(-50% + ${delta * 2 - dissolve * 1.5 + (1 - pose.gallery) * 4}vh), ${-delta * 240 + dissolve * 70}px) rotateY(${-delta * 7 * direction}deg)`;
        image.dataset.visible = opacity > .001 ? "true" : "false";
        image.style.zIndex = String(10 - index);
        if ((index === 0 && phase < OPENING.galleryStart) || opacity > .001) {
          const rect = image.querySelector(".depth-plate-brand img")!.getBoundingClientRect();
          anchor = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, height: rect.height };
          logoOpacity = opacity;
        }
      });
      const siteRect = document.querySelector(".vision-header .brand-mark")?.getBoundingClientRect();
      sceneState.current = { phase, elapsed: elapsed / 1000, anchor, logoOpacity, reduced: reduced.matches,
        siteAnchor: siteRect ? { x: siteRect.left + siteRect.width / 2,
          y: siteRect.top + siteRect.height / 2, height: siteRect.height } : anchor };
      const image = fallback.current!, size = Math.min(innerWidth * .52, innerHeight * .4, 340);
      const mix = (a: number, b: number) => a + (b - a) * pose.dock;
      image.style.left = `${mix(innerWidth / 2, anchor.x)}px`;
      image.style.top = `${mix(innerHeight / 2, anchor.y)}px`;
      image.style.width = image.style.height = `${mix(size, anchor.height)}px`;
      image.style.opacity = String(phase < OPENING.dockEnd ? reduced.matches ? 1 : ease((phase - .06) / .09) : logoOpacity);
      wake.current();
      if (phase >= .9995) {
        completed = true; surface.style.opacity = "0"; scrollTo(0, 0); enter.current();
      } else if (!ready.current) schedule();
    }
    function schedule() { if (!frame && !completed && !document.hidden) frame = requestAnimationFrame(update); }
    function visibility() {
      previousTime = undefined;
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else schedule();
    }
    function holdScroll(event: WheelEvent | TouchEvent) { if (!ready.current) event.preventDefault(); }
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    addEventListener("wheel", holdScroll, { passive: false });
    addEventListener("touchmove", holdScroll, { passive: false });
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame); history.scrollRestoration = previousRestoration;
      document.documentElement.style.overflow = htmlOverflow; document.body.style.overflow = bodyOverflow;
      removeEventListener("scroll", schedule); removeEventListener("resize", schedule);
      removeEventListener("wheel", holdScroll); removeEventListener("touchmove", holdScroll);
      document.removeEventListener("visibilitychange", visibility); reduced.removeEventListener("change", schedule);
    };
  }, []);
  function forward() {
    if (!ready.current) return;
    const section = root.current!, range = section.offsetHeight - innerHeight;
    const current = slideProgress(-section.getBoundingClientRect().top, range);
    scrollTo({ top: section.getBoundingClientRect().top + scrollY + nextSlideScroll(current.phase, range),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  return <section className="depth-opening" ref={root} data-playback={controlsReady ? "slides" : "identity"} aria-label="ChequeVerify presentation">
    <div className="depth-stage" ref={stage} data-playback={controlsReady ? "slides" : "identity"}>
      <RibbonPoster />
      <img className="opening-brand-fallback" ref={fallback} src="/brand/mark-3d.png" alt="" aria-hidden="true" />
      <Suspense fallback={null}><OpeningBrandScene state={sceneState} wake={wake} /></Suspense>
      <div className="depth-space">{openingFrames.map((item, index) => <article key={item.label}
        ref={el => { plates.current[index] = el; }} className={`depth-plate presentation-plate frame-${index}`}
        style={{ "--frame-accent": item.accent } as React.CSSProperties}>
        <header className="depth-plate-brand"><span><img src="/brand/mark-3d.png" width="40" height="44" alt="" />ChequeVerify</span>
          <small>{String(index + 1).padStart(2, "0")} / 04 <span className="presentation-progress" aria-hidden="true">{openingFrames.map((_, n) => <i key={n} className={n === index ? "active" : ""} />)}</span></small></header>
        <div className="presentation-layout"><div className="presentation-copy">
          <div className="depth-plate-heading"><span>{item.label}</span><h2 aria-label={item.title}>{item.lines.map(line => <span key={line}>{line}</span>)}</h2></div>
          <p className="presentation-lead">{slideDescriptions[index]}</p>
        </div><div className="presentation-visual"><OpeningSlideBody index={index} /></div></div>
        <footer className="presentation-foot">{slideNotes[index]}</footer>
      </article>)}</div>
      <button className="depth-scroll-cue" onClick={forward} disabled={!controlsReady} aria-label="Scroll forward through the introduction"><span>Scroll</span><ArrowDown size={15} aria-hidden="true" /></button>
      <div className="sr-only">The ribbon and brand introduction plays automatically. Four presentation slides explain the question, method, evidence and outcomes. Scroll through the slides to enter the site. Recorded DEV examples are not accuracy claims. The leaflet is a separate research publication.</div>
    </div>
  </section>;
}
