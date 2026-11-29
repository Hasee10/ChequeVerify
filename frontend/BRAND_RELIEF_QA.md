# Approved brand and source-pixel relief acceptance

Verified 29 November 2026 against the two explicit additional tasks. The seven identical attached LP-REFINE briefs were treated as context; this pass did not perform their broader hero, copy or ribbon redesign.

## Relief refinement

Root causes: fixed 10.5 x 3.5 base regardless of source aspect; voxel peak height about 1.06; high-contrast per-face materials; 10% cell gaps; width-based pixel skipping and an ink threshold. The refinement uses one source pixel per cell, no skipping or threshold, near-contiguous cells, a crop-sized thin ivory base, consistent material on all faces and balanced lighting. Peak height is now .303 world units; base thickness is .035. Height remains linear in paper-relative ink intensity. Paper is estimated from the source luminance's 90th percentile. No image pixels, saved readings or model inputs are rewritten; nothing represents neural activations.

Coarse sources use a shared minimally bevelled geometry. The 271 x 77 digit image uses one instanced 12-triangle box per source pixel rather than beveling 20,867 cells. All instance transforms/colours are static. A single soft contact texture replaces the heavy CSS drop shadow; no shadow map or postprocessing was added. Rendering stops after settling and while offscreen/hidden. Drag and arrow/Home controls are preserved, rotation is bounded, and release inertia decays. Browser observation confirmed movement followed by `data-rendering=idle`; no FPS benchmark is claimed.

Actual browser checks covered all three source types: 271 x 77 digits (20,867 cells), 17 x 18 handwriting (306 cells), and 111 x 37 synthetic (4,107 cells). Their original readings and source provenance are unchanged. Pixel relief, Original crop and ATHN scale retain a 310px stage on desktop and 235px on mobile. Original images stay contained; the square scale diagram no longer clips because its display ratio respects both dimensions. These are sizing corrections inside the existing visual stage, not a hero redesign.

## Unified brand integration

`src/brand/identity.json` is the shared path/palette/depth specification. Scalable light/dark emblems, solid favicon, dimensional publication variants and fully outlined wordmarks are generated from it. `src/brand/geometry.ts` turns the same paths into shallow bevelled sheets, check and scanning brackets. The opening reuses its existing particles, timing, ribbon infrastructure and docking handover. Particle targets are sampled only from this emblem, at the existing 6,800/3,800 particle counts. Its five source geometries are created once and reused for surface sampling. Materials use restrained reflections and .94 sheet opacity. No old C/check shape is retained in active source, assets or the separately addressable archived study.

Verified brand placements: opening assembly/solid/docking; all four slide headers; floating navigation; footer light-on-dark application; leaflet cover and inside spread; expanded/collapsed workspace sidebar; recognition-engine brand image; favicon reference and 16/24/32/48px proof. The existing nine-page report was regenerated with only its cover/header identity changed. Accessible report text, response provenance and saved research data have no content changes.

## Responsive and visual checks

Inspected/captured 1920x1080, 1440x900, 1280x720, 1024x768, 768x1024 and 390x844. Document scroll widths were respectively 1905, 1425, 1265, 1009, 753 and 375px (the viewport minus its scrollbar); no horizontal overflow. The existing stacked layout, headlines and controls remain intact. Mobile opening, relief, original and scale modes were inspected. Navigation, four-slide handover and leaflet page turning work. No fresh console or WebGL errors occurred after restarting the Vite dependency cache following asset-tool installation.

Screenshots are local review artifacts outside Git:
`C:/Users/Administrator/.codex/visualizations/2026/11/29/chequeverify-brand-relief/index.html`

- Before/after pairs: `before-handwriting.jpg` / `after-handwriting.jpg`, `before-digits.jpg` / `after-digits.jpg`, `before-synthetic.jpg` / `after-synthetic.jpg`.
- `brand-proof.jpg`: large SVG/wordmark, four small icon sizes, dark application.
- `opening-ribbons.jpg`, `opening-particles.jpg`, `opening-solid.jpg`, `opening-handover.jpg`, `intro-1.jpg` through `intro-4.jpg`.
- `after-leaflet-cover.jpg`, `after-leaflet-spread.jpg`, `after-footer.jpg`, `after-workspace.jpg`, `after-sidebar-collapsed.jpg`.
- `responsive-*.jpg`, `mobile-*.jpg`, `after-original.jpg`, `after-scale.jpg`, `after-drag.jpg`.

## Engineering verification and limits

- `npm run build`: passed (includes strict TypeScript). Existing shared Three.js chunk warning remains: approximately 582KB minified; the new authoring renderer is a dev dependency and never loads in the browser.
- `npm test`: 79 tests across 11 files passed. Includes unchanged capture hashes/research values, no-overlap slide logic, shared approved SVG paths, shallow emblem geometry, complete source-pixel coverage and faint-pixel retention.
- Frozen-file guard: all 1,174 protected files match.
- Source/results/generated scientific records: no content differences.
- No inference or research runs. Backend was offline during branding inspection; live inference was not exercised. Workspace functionality and layout are unchanged; only its shared brand appearance and brand image assets changed.
- Existing ribbon choreography, four-slide copy/sequence, leaflet geometry/content, research spiral, routes and dashboard behavior are preserved. No performance claim beyond observed interaction and idle suspension is made.

## Changed implementation groups

- Brand: `src/brand/*`, `src/components/ui/Brand.tsx`, `public/brand/*`, `scripts/create-brand.py`, `scripts/render-brand.mjs`, `index.html`, `qa/brand-proof.html`.
- Opening: `EntryExperience.tsx`, `OpeningBrandScene.tsx`, `depth-specimens.css`; shared-identity geometry only in archived `light-study/objects/FloatingObjects.js`.
- Relief: `PixelRelief.tsx`, `reliefData.ts`, `VisionSpecimen.tsx`, `vision-study.css`.
- Consumers: `editorial.css`, `pages/Introduction.tsx`, `pages/Dashboard.tsx`, `components/layout/AppLayout.tsx`.
- Publication: `scripts/create-report.py`, nine `public/field-report/*.png` pages.
- Checks: `brand-relief.test.ts`, `opening-brand.test.ts`, `opening-gallery.test.tsx`.
- Authoring dependency/lockfile and frontend documentation/credits.
