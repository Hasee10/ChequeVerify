/**
 * The study design as one picture: the same original crop goes down two preparation paths,
 * both reach the same frozen recogniser, and the outputs are scored the same way.
 */
export function MethodPipeline({ target, bandLo, bandHi }: { target: number; bandLo: number; bandHi: number }) {
  const box = (x: number, y: number, w: number, h: number, title: string, lines: string[], tone: string) => (
    <g className={`pipe-node ${tone}`}>
      <rect x={x} y={y} width={w} height={h} rx="12" />
      <text x={x + 14} y={y + 24} className="pipe-title">{title}</text>
      {lines.map((l, i) => (
        <text key={l} x={x + 14} y={y + 44 + i * 17} className="pipe-line">{l}</text>
      ))}
    </g>
  );
  const arrow = (d: string) => <path d={d} className="pipe-arrow" markerEnd="url(#pipe-head)" />;
  return (
    <figure className="method-pipeline">
      <svg viewBox="0 0 980 250" role="img" aria-labelledby="pipe-title pipe-desc">
        <title id="pipe-title">Evaluation pipeline</title>
        <desc id="pipe-desc">
          One original field crop is prepared two ways: the baseline uses the upstream transform only; ATHN normalises
          text height toward {target} px. Both go to the same frozen LoGo-HTR recogniser, then the same strict parser and
          evaluation on the locked test split.
        </desc>
        <defs>
          <marker id="pipe-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" className="pipe-head" />
          </marker>
        </defs>
        {box(8, 85, 160, 80, "Original crop", ["figures or words", "from a test subset"], "source")}
        {box(222, 14, 210, 92, "Baseline", ["upstream transform only", "scaled into model limits"], "baseline")}
        {box(222, 144, 210, 92, "ATHN", [`text ${bandLo}–${bandHi} px: unchanged`, `otherwise toward ${target} px`], "athn")}
        {box(486, 79, 200, 92, "LoGo-HTR", ["same frozen checkpoint", "beam 10 · no retraining"], "model")}
        {box(740, 79, 232, 92, "Evaluation", ["CER · WER · exact match", "strict parse → decisions"], "eval")}
        {arrow("M168 112 C196 112 196 60 220 60")}
        {arrow("M168 138 C196 138 196 190 220 190")}
        {arrow("M432 60 C460 60 460 112 484 112")}
        {arrow("M432 190 C460 190 460 138 484 138")}
        {arrow("M686 125 L738 125")}
      </svg>
      <figcaption>Only the preparation differs. The recogniser, decoding, parser and test split are identical for both paths.</figcaption>
    </figure>
  );
}
