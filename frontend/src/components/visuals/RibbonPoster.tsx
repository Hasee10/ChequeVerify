// The lightweight first paint follows the same open, opposite-side curls as
// the WebGL scene. It is replaced as soon as the physical scene has rendered.
export function RibbonPoster() {
  return <div className="opening-fallback-ribbons" aria-hidden="true">
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid meet" className="opening-ribbon-poster">
      <defs>
        <linearGradient id="opening-sage" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#879c80" /><stop offset=".35" stopColor="#e2e9d9" /><stop offset=".55" stopColor="#a1b297" /><stop offset="1" stopColor="#78916f" /></linearGradient>
        <linearGradient id="opening-lilac" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#a992bb" /><stop offset=".4" stopColor="#e8dfef" /><stop offset=".7" stopColor="#b7a1c8" /><stop offset="1" stopColor="#a58cb7" /></linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round">
        <path d="M-80 250C170 160 350 190 520 190C810 150 940 500 700 590C410 710 230 360 470 220C670 100 1020 270 1280 360" stroke="url(#opening-sage)" strokeWidth="17" />
        <path d="M1280 550C1030 650 800 620 650 600C370 560 250 290 470 210C740 110 970 480 700 570C490 650 160 480-80 410" stroke="url(#opening-lilac)" strokeWidth="13" />
        <path d="M-80 150C240 90 880 90 930 390C950 650 540 740 290 600" stroke="#d7c4a1" strokeWidth="4" />
        <path d="M1280 650C950 730 390 730 270 420C220 210 580 80 900 170" stroke="#9eb8b4" strokeWidth="3" />
      </g>
    </svg>
  </div>;
}
