import { useLayoutEffect, useRef, type MutableRefObject } from "react";
import { RIBBON_LOOK, RIBBON_SEGMENTS, RIBBON_STRIDE, sampleRibbon, shadeRibbon } from "./openingMotion";

export type RibbonPainter = (t: number) => void;

// The opening's first paint. It draws the SAME ribbon samples as the WebGL
// scene (one shared model and clock), so the hand-over is a change of
// renderer, not of shape. Canvas 2D needs no GPU context and paints from the
// very first frame; it also carries the full sequence if WebGL never starts.
export function RibbonPoster({ painter }: { painter: MutableRefObject<RibbonPainter> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Layout effect: the painter exists before the first paint, so the first
  // frame the visitor sees already contains the arriving ribbon tips.
  useLayoutEffect(() => {
    const el = canvas.current!, context = el.getContext("2d", { alpha: true });
    if (!context) return;
    const samples = RIBBON_LOOK.map(() => new Float32Array((RIBBON_SEGMENTS + 1) * RIBBON_STRIDE));
    // Pre-allocated quad list: [depth, ribbon, segment] sorted back to front.
    const quads: { z: number; r: number; i: number }[] = Array.from({ length: RIBBON_LOOK.length * RIBBON_SEGMENTS }, () => ({ z: 0, r: 0, i: 0 }));
    const rgb = [0, 0, 0];
    let width = 0, height = 0, dpr = 1, blank = true;
    function size() {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      width = el.clientWidth; height = el.clientHeight;
      el.width = Math.max(1, Math.round(width * dpr)); el.height = Math.max(1, Math.round(height * dpr));
    }
    size();
    const observer = new ResizeObserver(size); observer.observe(el);
    painter.current = (t: number) => {
      if (!width || !height) return;
      const aspect = width / height, unit = height / 10;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      let n = 0;
      RIBBON_LOOK.forEach((_, r) => {
        if (!sampleRibbon(r, t, aspect, samples[r])) return;
        const b = samples[r];
        for (let i = 0; i < RIBBON_SEGMENTS; i++) {
          const o = i * RIBBON_STRIDE, p = o + RIBBON_STRIDE;
          if (Math.max(b[o + 9] + b[o + 10], b[p + 9] + b[p + 10]) < .002) continue;
          // Skip segments wholly outside the stage.
          const x = (b[o] + b[p]) / 2;
          if (Math.abs(x) > 5 * aspect + 1) continue;
          const q = quads[n++]; q.z = b[o + 2] + b[p + 2]; q.r = r; q.i = i;
        }
      });
      const used = quads.slice(0, n).sort((a, c) => a.z - c.z);
      const sx = (x: number) => width / 2 + x * unit, sy = (y: number) => height / 2 - y * unit;
      context.lineJoin = "round"; context.lineWidth = .9;
      for (const { r, i } of used) {
        const b = samples[r], o = i * RIBBON_STRIDE, p = o + RIBBON_STRIDE;
        shadeRibbon(RIBBON_LOOK[r].color, (b[o + 6] + b[p + 6]) / 2, (b[o + 7] + b[p + 7]) / 2, (b[o + 8] + b[p + 8]) / 2, rgb);
        const color = `rgb(${rgb[0] * 255 | 0},${rgb[1] * 255 | 0},${rgb[2] * 255 | 0})`;
        context.beginPath();
        // +across edge uses half [10], -across edge half [9] (angled cuts).
        context.moveTo(sx(b[o] + b[o + 3] * b[o + 10]), sy(b[o + 1] + b[o + 4] * b[o + 10]));
        context.lineTo(sx(b[p] + b[p + 3] * b[p + 10]), sy(b[p + 1] + b[p + 4] * b[p + 10]));
        context.lineTo(sx(b[p] - b[p + 3] * b[p + 9]), sy(b[p + 1] - b[p + 4] * b[p + 9]));
        context.lineTo(sx(b[o] - b[o + 3] * b[o + 9]), sy(b[o + 1] - b[o + 4] * b[o + 9]));
        context.closePath();
        // A hairline in the same colour closes anti-aliasing seams between quads.
        context.fillStyle = context.strokeStyle = color;
        context.fill(); context.stroke();
      }
      blank = n === 0;
      el.dataset.painted = blank ? "empty" : "ribbons";
    };
    return () => { observer.disconnect(); painter.current = () => {}; };
  }, [painter]);
  return <div className="opening-fallback-ribbons" aria-hidden="true">
    <canvas ref={canvas} className="opening-ribbon-canvas" />
  </div>;
}
