# Improvement Plan — *Missione Bombina-IV* 3D Presentation (Milestones M9–M13)

> **Role:** Orchestrator / Planner Specification for **Claude Code** (usable directly in an interactive Claude Code session or orchestrated milestone-by-milestone via `/claude-executor`).
> **Baseline:** Commit `d9914fb` (`M0–M8` completed; `presentazione/dist-single/presentazione.html` = 2.3 MB).
> **Authoritative Wording Rule:** Every Italian string, label, callout, legend, and LaTeX formula inside `Verbatim Copy` blocks below MUST be used **verbatim** — do not paraphrase, shorten, or invent alternative Italian phrasing.

---

## 1. Execution Protocol & Hard Invariants

### How to Hand Off to Claude Code
- **Direct interactive execution (recommended when handing this file straight to Claude Code):**
  Give Claude Code this prompt:
  > *"Read `IMPROVEMENT_PLAN_PRESENTAZIONE_3D.md` and `.agent-sync/MEMORY.md`. Execute Milestones M9, M10, M11, M12, and M13 strictly in order. After each milestone, run `cd presentazione && npm run typecheck` before proceeding; after M12, run `npm run build:web && npm run build:single` and execute the headless Brave verification script in M13. Use all Italian wording and KaTeX formulas verbatim."*
- **Session resume note:** Resuming `claude --resume 4425eb51-fe29-412e-89fc-c0b362c08da4` is optional (that was the M8 session); if its prompt cache has expired, a **fresh Claude Code session** reading this file is equally fast and avoids stale M8 history bloat.
- **Orchestrated `/claude-executor` execution:** Run one milestone per turn (`M9` → verify → `M10` → verify → `M11` → verify → `M12` → verify → `M13` final verification), starting with `--effort high` (escalate to `--effort xhigh` only if a Three.js geometry/shader step fails verification). Remember `--strict-mcp-config` if an MCP plugin hangs on this machine, and never pass `--bare`.

### Repository Hard Invariants (NEVER Violate)
1. **100% offline `file://` portability:** Never add external CDN `<script>`, `<link>`, font URLs, or `fetch()` calls. `presentazione/dist-single/presentazione.html` MUST open cleanly via `file://` with zero console/CORS errors.
2. **KaTeX `.woff2`-only bundling:** Keep `import 'katex/dist/katex.min.css';` in `presentazione/src/main.ts` (never move it to `@import` in `style.css`), so `stripLegacyKatexFonts()` in `vite.config.ts` keeps the bundle compact.
3. **Zero GPU memory leaks:** Any chapter adding `THREE.Line`, `THREE.LineSegments`, or `THREE.Points` MUST dispose them via `disposeDeep(...)` (note: `disposeObject` in `src/mol/primitives.ts` only traverses `THREE.Mesh`).
4. **No data re-baking required:** All 17 improvements work purely from the already-baked datasets in `presentazione/src/data/` (`3htb_crystal.json` already contains all 1 300 heavy atoms, 1 320 heavy bonds, and 1 313 hydrogens with `[x, y, z, parentHeavyIdx]`; `box_dodeca_b64.ts` already contains all 10 226 waters + 31 Na⁺ + 37 Cl⁻ in the exact GROMACS rhombic dodecahedron frame; `jz4_full.json` already contains exact `type`, `charge`, `mass`, `bonds`, `angles`, `dihedrals`, `pairs`).
5. **Beat numbering clarification:** In Chapter `08`, `beats[0]` (`#08-0`) is `pbc-play`, `beats[1]` (`#08-1`) is `rmsd` (*Allinea su Backbone / JZ4*), and `beats[2]` (`#08-2`) is `rmsf` (*3D Putty & RMSF*). All file targets below cite both the 0-based URL hash and the exact beat `id`.

---

## 2. Master Traceability Matrix (All 17 Improvements)

| # | Requested Improvement | Target Chapter / Scope | Beat `id` (`#hash`) | Milestone |
|---|---|---|---|---|
| 1 | Aula (`L`) mode: left card ~1/3 width, auto-center hologram in remaining right zone, larger text | Global HUD & Camera | All beats (`L`) | **M9** |
| 2 | True mathematical KaTeX render for formulas in `00` beat 2 (like `00` beat 1 / `05` beat 1) | `ch00_intro_ff.ts`, `MathOverlay.ts` | `forze` (`#00-1`) | **M10** |
| 3 | Click any plot → expand to centered secondary window with smooth transition; click outside minimizes | `PlotCanvas.ts`, `style.css`, `StoryEngine.ts` | All plots globally | **M9** |
| 4 | `02` hydrogen addition: stick view of amino acids + display newly formed X–H covalent bonds | `ch02_topology.ts` | `pdb2gmx` (`#02-0`) | **M10** |
| 5 | `02` beat 2: sync plot bead to actual selected dihedral/bond/angle; show atom name, charge & mass next to clicked atoms | `ch02_topology.ts`, `PlotCanvas.ts`, `style.css` | `monitor` (`#02-1`) | **M10** |
| 6 | Change `"Relatore"` to `"Aiuto"` | `HudShell.ts`, `ch00_intro_ff.ts`, `README.md` | Top bar / Drawer / `#intro-1` | **M9** |
| 7 | `03` beat 1: color atoms by GAFF2 atom type (`c3` grey, `ca` pink, …) keeping existing palette | `ch03_ligand.ts` | `idrogeni` (`#03-0`) | **M10** |
| 8 | Bug fix: `04` screen goes black when orbiting over top of boxes | `ch04_pbc_box.ts` | All of Ch `04` (`#04-*`) | **M11** |
| 9 | `04` beat 2: project cutoff sphere cap onto complementary side (same color), color adjacent-box portion differently, keep cutoff radius constant vs box size | `ch04_pbc_box.ts` | `pbc` (`#04-1`) | **M11** |
| 10 | `04` beat 3: sequential button to add water then ions; align water & ions to box geometry | `ch04_pbc_box.ts` | `solvatazione` (`#04-2`) | **M11** |
| 11 | `05` beat 3: remove mesh inside cyan sphere; add numeric PME vs non-PME comparison + $N$-atoms slider | `ch05_em_pme.ts` | `pme` (`#05-2`) | **M11** |
| 12 | `06` beat 2: fix left plot overlap between orange `ref-t` and white `canonico...` | `PlotCanvas.ts`, `ch06_equilibration.ts` | `nvt` (`#06-1`) | **M12** |
| 13 | `06` beat 3: explain `refcoord-scaling` much more clearly | `ch06_equilibration.ts` | `npt` (`#06-2`) | **M12** |
| 14 | `07` beat 2: clear ON/OFF visual indicator for LINCS and HMR + `Space` pauses motion | `ch07_production.ts`, `style.css` | `leapfrog` (`#07-1`) | **M12** |
| 15 | `07` beat 4: fix broken space-travel (lightspeed warp) animation | `SpaceScene.ts`, `StoryEngine.ts`, `HudShell.ts`, `ch07_production.ts`, `style.css` | `bombina-warp` (`#07-3`) | **M12** |
| 16 | `08` beat `rmsd` (`#08-1`): clear selected/unselected visual for *Allinea su Backbone* vs *Allinea su JZ4* (blue window-like bg on unselected) | `ch08_analysis.ts`, `style.css` | `rmsd` (`#08-1`) | **M12** |
| 17 | `08` beat `rmsf` (`#08-2`): clarify that *"3D Putty"* refers to the 3D visualization + add RMSF formula | `ch08_analysis.ts` | `rmsf` (`#08-2`) | **M12** |

---

## Milestone M9 — Global HUD, Aula (`L`) Layout & Camera Centering, `Aiuto (P)` Rename, Click-to-Expand Plot Lightbox & Toggle Contrast

### Goal
Upgrade the shared presentation shell before editing individual chapters: widen and enlarge Lecture (`L`) mode while auto-centering the 3D hologram in the open right viewport zone, rename `"Relatore"` to `"Aiuto"`, add an animated click-to-expand centered lightbox to every plot in `PlotCanvas.ts`, and establish clean ON vs OFF button contrast CSS.

### Target Files & Symbols
1. `presentazione/src/style.css`
   - Lines `724–754` (`body.lecture-mode`), lines `796–806` (`@media (min-width: 821px)`), lines `1419–1438` (`.plot-box`, `.plot-canvas`), lines `1451–1501` (`.ctrl-btn`, `.ctrl-accent`, `.ctrl-danger`), lines `2202–2257` (`@media (max-width: 1440px)`), lines `2305–2325` (`body.lecture-mode .ctrl-btn*`).
2. `presentazione/src/engine/SpaceScene.ts`
   - Fields near lines `257–261`, `setLectureMode(on)` (lines `623–630`), `resize()` (lines `636–644`), `update(dt, elapsed)` (lines `646–692`).
3. `presentazione/src/ui/HudShell.ts`
   - Lines `144`, `185` (`presenterBtn`, `presenterDrawer` header).
4. `presentazione/src/chapters/ch00_intro_ff.ts`
   - Line `71` (Intro beat 2 shortcut list).
5. `README.md`
   - Line `93` (keyboard table row for `P`).
6. `presentazione/src/math3b1b/PlotCanvas.ts`
   - `createSurface(...)` (lines `30–77`), font sizing helpers (lines `20–21`, `111–218`), `createTimeSeriesPlot` (lines `516–536`), and a shared module-level lightbox controller.
7. `presentazione/src/engine/StoryEngine.ts`
   - `handleKey(e)` (lines `420–477`) — ensure `Escape` closes any open plot lightbox cleanly without interfering with navigation; optionally guard `ArrowLeft`/`ArrowRight` if desired (closing open lightbox on navigation is already automatic via `dispose()`).

### Detailed Technical Specification

#### M9.1 — Aula (`L`) Mode: ~1/3 Width Left Card, Larger Writing, Auto-Centered Hologram
1. **`presentazione/src/style.css`:**
   - Replace `body.lecture-mode` `--card-w` and font rules (lines `725–754`) cleanly and ensure the `@media (min-width: 821px)` block at line `797` does NOT fight it:
     ```css
     body.lecture-mode {
       --ink: #ffffff;
       --muted: #cdd6ec;
       --glass-bg: rgba(4, 8, 20, 0.86);
       --glass-bg-strong: rgba(3, 6, 16, 0.94);
       --glass-border: rgba(190, 215, 255, 0.42);
     }

     @media (min-width: 821px) {
       body.lecture-mode {
         --card-w: clamp(410px, 32.5vw, 660px);
       }
     }

     body.lecture-mode .hud-root {
       font-size: 19px;
       line-height: 1.54;
     }

     body.lecture-mode .mission-bar {
       font-size: 15px; /* keeps top mission bar single-line at 1280px–1920px */
     }

     body.lecture-mode .story-title {
       font-size: 1.42em;
     }

     body.lecture-mode .story-body {
       font-size: 1.0em;
       color: #f4f7fd;
     }

     body.lecture-mode .math-card {
       background: rgba(6, 11, 24, 0.92);
       font-size: 1.08em;
     }
     ```
   - Notice: on 1280px → `32.5vw = 416px` (~32.5%); on 1440px → `468px` (~32.5%); on 1920px → `624px` (~32.5% — almost exactly 1/3 of the window). `.dock-bottom` already uses `left: calc(var(--gap) + var(--card-w) + var(--gap));` so it automatically shifts right with zero overlap.
2. **`presentazione/src/engine/SpaceScene.ts` — Smooth `setViewOffset` Hologram Centering:**
   - Add private fields:
     ```ts
     private viewShiftPx = 0;
     private viewShiftTargetPx = 0;
     ```
   - Add helper `private computeViewShiftTarget(): number`:
     - If `!this.lectureMode || window.innerWidth <= 820`, return `0`.
     - Measure the actual `.story-card` right edge:
       ```ts
       const card = document.querySelector<HTMLElement>('.story-card');
       const cardRight = card ? card.getBoundingClientRect().right : window.innerWidth * 0.325 + 16;
       return Math.max(0, Math.min(window.innerWidth * 0.24, cardRight * 0.5));
       ```
     - **Math verification:** The remaining hologram zone spans `[cardRight, W]`, centered at `W/2 + cardRight/2`. In Three.js `PerspectiveCamera.setViewOffset(W, H, offsetX, 0, W, H)`, an object at world origin projects to pixel `X = W/2 - offsetX`. Setting `offsetX = -viewShiftPx` with `viewShiftPx = cardRight / 2` shifts the 3D hologram right by `+cardRight / 2` pixels, centering it **exactly** in the remaining hologram zone `[cardRight, W]`!
     - Because `Raycaster.setFromCamera` uses `camera.projectionMatrixInverse` and `Vector3.project(camera)` uses `camera.projectionMatrix`, all 3D picking (Ch 01, 02, 03, 08, Extra) and 2D projected labels remain 100% pixel-accurate automatically!
   - Add helper `private applyViewOffset(): void`:
     ```ts
     const w = window.innerWidth;
     const h = window.innerHeight;
     if (Math.abs(this.viewShiftPx) > 0.25) {
       this.camera.setViewOffset(w, h, -this.viewShiftPx, 0, w, h);
     } else {
       this.camera.clearViewOffset();
     }
     ```
   - Call `this.viewShiftTargetPx = this.computeViewShiftTarget();` inside `setLectureMode(on)` (using `requestAnimationFrame` fallback or directly, since `hud.setLectureMode(on)` already toggled `body.lecture-mode` synchronously right before `space.setLectureMode(on)` in `StoryEngine.toggleLecture()`) AND inside `resize()` (inside `resize()`, also snap `this.viewShiftPx = this.viewShiftTargetPx; this.applyViewOffset();`).
   - Inside `update(dt, elapsed)`: smoothly interpolate `viewShiftPx` toward `viewShiftTargetPx`:
     ```ts
     if (Math.abs(this.viewShiftPx - this.viewShiftTargetPx) > 0.15) {
       const k = document.body.classList.contains('reduced-motion') ? 1 : Math.min(1, dt * 8.5);
       this.viewShiftPx += (this.viewShiftTargetPx - this.viewShiftPx) * k;
       if (Math.abs(this.viewShiftPx - this.viewShiftTargetPx) <= 0.25) {
         this.viewShiftPx = this.viewShiftTargetPx;
       }
       this.applyViewOffset();
     }
     ```
   - Note: `camera.updateProjectionMatrix()` inside `update()` (when FOV changes during warp/flights) preserves `camera.view`, so `setViewOffset` never gets wiped out.

#### M9.2 — Rename `"Relatore"` to `"Aiuto"` (Verbatim Copy)
1. **`presentazione/src/ui/HudShell.ts`:**
   - Line `144`:
     ```ts
     this.presenterBtn = button('hud-btn', 'Aiuto (P)', 'Note di aiuto e suggerimenti (P)');
     ```
   - Line `185`:
     ```ts
     pHead.append(el('span', 'drawer-title', 'Aiuto e note'), pClose);
     ```
   - Line `312` (empty-state text — keep or refine): `'Nessun suggerimento per questo passo.'`
2. **`presentazione/src/chapters/ch00_intro_ff.ts` line `71`:**
   - Replace `'note relatore'` with `'pannello aiuto'`:
     ```ts
     '<li><code>L</code> modalità aula · <code>P</code> pannello aiuto · <code>C</code> comandi Bombina · <code>M</code> musica</li>' +
     ```
3. **`README.md` line `93`:**
   - Replace `| \`P\` | note del relatore |` with `| \`P\` | pannello aiuto e note |`.

#### M9.3 — Click-to-Expand Plot Lightbox with FLIP Transition (`PlotCanvas.ts` + `style.css`)
- **Behavior:**
  1. Every plot created through `createSurface()` gets a sleek expand button `<button type="button" class="plot-expand-btn" title="Ingrandisci grafico" aria-label="Ingrandisci grafico">⤢</button>` in the top-right corner of `.plot-box` (positioned `absolute; top: 6px; right: 6px; z-index: 2;`).
  2. Add an optional parameter `interactiveScrub?: boolean` to `createSurface(container, size, defaultH, paint, interactiveScrub = false)`:
     - When `interactiveScrub === false` (`createPotentialPlot`, `createLeapFrogPlot`, `createDistributionPlot`, and non-clickable `createTimeSeriesPlot`):
       - Add class `plot-clickable` to `.plot-box` (`cursor: zoom-in;`).
       - Clicking **anywhere** on `.plot-box` (while not already expanded) opens the centered lightbox!
     - When `interactiveScrub === true` (`createTimeSeriesPlot` with `onClickX` — Ch 08 RMSD, RMSF, H-bond):
       - Keep single-click scrubbing on the canvas intact (`cursor: crosshair`), AND allow opening the lightbox either via clicking `.plot-expand-btn` (`⤢`) OR double-clicking the canvas (`dblclick`)!
       - Inside the expanded lightbox, `onClickX` continues working at full high resolution so clicking a residue peak on the large RMSF plot or a timestamp on the large RMSD plot works live!
  3. **FLIP Move-and-Grow Transition (Zero Dependencies):**
     - Manage a single active lightbox controller inside `PlotCanvas.ts` (`activeLightbox: { close(instant?: boolean): void } | null = null`):
       - **Open (`openLightbox()`):**
         1. If another lightbox is open, close it instantly first.
         2. Record `firstRect = element.getBoundingClientRect()`.
         3. Create `<div class="plot-placeholder">` with explicit `width: ${firstRect.width}px; height: ${firstRect.height}px;` and insert it right before `element` so the left/right card does not collapse or jump.
         4. Create `<div class="plot-lightbox-backdrop">` (attached to `document.body`, `z-index: 60`) containing `<div class="plot-lightbox-dialog glass">` with:
            - A slim header bar `.plot-lightbox-head`: subtle hint `<span class="plot-lightbox-hint">Clicca fuori o premi Esc per ridurre</span>` + close button `<button type="button" class="plot-lightbox-close" title="Riduci (Esc)" aria-label="Chiudi grafico ingrandito">×</button>`.
            - A `.plot-lightbox-stage` container into which the **live `element` (`.plot-box`)** is reparented, adding class `expanded` to `element` and hiding `.plot-expand-btn`.
         5. Update `createSurface`'s `resize()` so that when `element.classList.contains('expanded')`, it measures `nw = Math.max(320, Math.round(element.clientWidth))` and `nh = Math.max(240, Math.round(element.clientHeight))`, setting `canvas.style.width = '100%'; canvas.style.height = '100%';` so the plot renders **razor-sharp at full 2× Retina DPR** across the entire centered dialog (`width: min(920px, 86vw); height: min(560px, 76vh);`) while live animations keep running!
         6. Measure `lastRect = dialog.getBoundingClientRect()`.
         7. Compute FLIP delta from `lastRect` back to `firstRect`:
            ```ts
            const dx = (firstRect.left + firstRect.width / 2) - (lastRect.left + lastRect.width / 2);
            const dy = (firstRect.top + firstRect.height / 2) - (lastRect.top + lastRect.height / 2);
            const sx = Math.max(0.15, firstRect.width / Math.max(lastRect.width, 1));
            const sy = Math.max(0.15, firstRect.height / Math.max(lastRect.height, 1));
            ```
         8. Set `dialog.style.transition = 'none'; dialog.style.transform = \`translate(${dx}px, ${dy}px) scale(${sx}, ${sy})\`;` and `backdrop.classList.remove('open')`. Force reflow (`void dialog.offsetWidth`), then trigger `requestAnimationFrame(() => { dialog.style.transition = ''; dialog.style.transform = ''; backdrop.classList.add('open'); })`.
       - **Close (`closeLightbox(instant = false)`):**
         1. Clicking on `backdrop` itself (`e.target === backdrop`), clicking `.plot-lightbox-close`, or pressing `Escape` calls `closeLightbox(false)`.
         2. Calling `surface.dispose()` (e.g., on beat/chapter change) calls `closeLightbox(true)` synchronously so no backdrop/dialog can ever be leaked or orphaned!
         3. For animated close (`!instant && !document.body.classList.contains('reduced-motion')`): compute reverse FLIP from `dialog.getBoundingClientRect()` to `placeholder.getBoundingClientRect()`, apply `dialog.style.transform = translate(...) scale(...)` + remove `backdrop.classList.remove('open')`, then after `280 ms` (or `transitionend`, guarded by a single-fire boolean `finished`), reparent `element` back in front of `placeholder`, remove `placeholder`, remove `.expanded`, restore canvas CSS height, remove `backdrop`, and call `resize(); request();`.
  4. **Responsive Typography in Expanded Canvas (`PlotCanvas.ts`):**
     - Add tiny helper functions `plotFont(w: number)` and `plotFontB(w: number)` returning `'500 13px ...'` / `'600 14px ...'` when `w >= 540` (expanded view) and `'500 11px ...'` / `'600 12px ...'` when `w < 540`, and scale frame margins slightly when `w >= 540` (`l: 60, b: h - 42`) so enlarged plots look spacious and legible from the back of a lecture hall.
  5. **Keyboard Handling (`StoryEngine.ts`):**
     - Inside `PlotCanvas.ts`, attach a `window` `keydown` listener (with `{ capture: true }`) ONLY while a lightbox is open: on `e.key === 'Escape'`, call `e.preventDefault(); e.stopPropagation(); closeLightbox(false);`.

#### M9.4 — Global Toggle Button ON/OFF Contrast (`style.css`)
- **Root cause:** `.ctrl-btn.ctrl-accent` currently colors BOTH active and inactive buttons green (`rgba(0, 184, 148, 0.22)` vs `0.38`), and in `body.lecture-mode` both states share `rgba(0, 120, 96, 0.8)` with zero differentiation.
- **Fix in `presentazione/src/style.css`:**
  - Keep `.ctrl-btn.ctrl-accent` green for **action buttons** (no `aria-pressed` attribute), AND add dedicated rules for **toggle buttons** (`[aria-pressed='false']` vs `[aria-pressed='true']`):
    ```css
    /* Unselected toggle buttons always match the calm dark-blue glass of the card window */
    .ctrl-btn[aria-pressed='false'],
    .ctrl-btn.ctrl-accent[aria-pressed='false'],
    .ctrl-btn.ctrl-danger[aria-pressed='false'] {
      color: #b7c6e4;
      background: rgba(14, 26, 52, 0.58);
      border-color: rgba(160, 190, 255, 0.24);
      box-shadow: none;
    }

    .ctrl-btn[aria-pressed='false']:hover:not(:disabled),
    .ctrl-btn.ctrl-accent[aria-pressed='false']:hover:not(:disabled) {
      color: #eef4ff;
      background: rgba(37, 125, 224, 0.22);
      border-color: rgba(127, 178, 255, 0.48);
    }

    .ctrl-btn.ctrl-danger[aria-pressed='false']:hover:not(:disabled) {
      color: #ffe3e3;
      background: rgba(236, 70, 71, 0.2);
      border-color: rgba(255, 118, 118, 0.55);
    }

    .ctrl-btn.ctrl-accent[aria-pressed='true'] {
      color: #ffffff;
      background: rgba(0, 184, 148, 0.36);
      border-color: rgba(95, 240, 200, 0.9);
      box-shadow: 0 0 14px rgba(0, 184, 148, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }

    .ctrl-btn.ctrl-violet[aria-pressed='true'] {
      color: #ffffff;
      background: rgba(139, 92, 246, 0.38);
      border-color: rgba(196, 160, 255, 0.9);
      box-shadow: 0 0 14px rgba(167, 139, 250, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }

    /* Lecture-mode high-contrast equivalents */
    body.lecture-mode .ctrl-btn[aria-pressed='false'],
    body.lecture-mode .ctrl-btn.ctrl-accent[aria-pressed='false'],
    body.lecture-mode .ctrl-btn.ctrl-danger[aria-pressed='false'] {
      color: #d6e2fa;
      background: rgba(10, 20, 42, 0.88);
      border-color: rgba(160, 190, 255, 0.42);
      box-shadow: none;
    }

    body.lecture-mode .ctrl-btn.ctrl-accent[aria-pressed='true'] {
      color: #ffffff;
      background: rgba(0, 145, 115, 0.88);
      border-color: #7dffd2;
      box-shadow: 0 0 16px rgba(0, 230, 172, 0.4);
    }

    body.lecture-mode .ctrl-btn.ctrl-violet[aria-pressed='true'] {
      color: #ffffff;
      background: rgba(124, 58, 237, 0.85);
      border-color: #d8b4fe;
      box-shadow: 0 0 16px rgba(167, 139, 250, 0.4);
    }
    ```
  - Also add small status LED dot helper classes `.state-dot` (`.on` green glow, `.off` dim hollow ring, `.violet` violet glow) used cleanly in M12 (Ch 07 beat 2 and Ch 08 beat 2).

### Constraints & Non-Goals (M9)
- Do NOT change default (non-Lecture) `--card-w` (`min(350px, 32vw)`).
- Do NOT break keyboard shortcut `P` when renaming `"Relatore"` to `"Aiuto"`.
- Do NOT introduce any third-party modal/animation libraries.

### Acceptance Criteria (M9)
- `cd presentazione && npm run typecheck` passes with 0 errors.
- Pressing `L` widens the left card to ~32.5% of the viewport width, increases card text to `19px`, keeps the top bar on one single line at `1280×720`, and shifts the 3D molecule smoothly into the horizontal center of the right open area (raycast clicking residues still hits exact residues!).
- Zero occurrences of `Relatore` / `relatore` remain in `presentazione/src/` and `README.md`; top bar displays `Aiuto (P)` and drawer displays `Aiuto e note`.
- Clicking any plot (or `⤢` on scrubbable plots) animates it smoothly to a centered large modal; clicking the backdrop or pressing `Esc` animates it smoothly back; navigating away while expanded leaves zero leaked DOM nodes.

---

## Milestone M10 — Chapters 00, 02 & 03: True KaTeX Force-Field Formulas, Stick + X–H Bond Spawning, Live-Synced Topology Plot & Floating 3D Atom Tags, GAFF2 Atom-Type Coloring

### Goal
Upgrade the mathematical typography and molecular interactivity of Chapters `00`, `02`, and `03`: replace ASCII math in Chapter 00 beat 2 with real KaTeX display equations, show full amino-acid sticks and newly formed covalent X–H bonds in Chapter 02 beat 1, lock Chapter 02 beat 2's plot bead to the exact measured 3D geometry while projecting persistent atom info tags next to clicked atoms, and color JZ4 atoms by GAFF2 atom type in Chapter 03 beat 1.

### Target Files & Symbols
1. `presentazione/src/math3b1b/MathOverlay.ts`
   - `FormulaTerm` interface (lines `62–69`), `mountInteractiveFormula` (lines `82–181`).
2. `presentazione/src/chapters/ch00_intro_ff.ts`
   - `FF_TERMS` (lines `93–133`).
3. `presentazione/src/chapters/ch02_topology.ts`
   - Beat 1 hydrogen spawn (lines `28–66`, `480–495`, `504–546`).
   - Beat 2 monitor, plot sync & floating 3D atom tags (lines `101–127`, `243–361`, `467–502`, `547–562`).
4. `presentazione/src/math3b1b/PlotCanvas.ts`
   - `PotentialPlotHandle` & `createPotentialPlot` (lines `235–329`).
5. `presentazione/src/chapters/ch03_ligand.ts`
   - `chargeColor` / `applyColors` (lines `66–96`), Beat 1 `onEnter` (lines `188–230`), Beat 2 `onEnter` (lines `247–251`).
6. `presentazione/src/style.css`
   - `.math-desc-formula`, `.atom-labels-layer`, `.atom-tag`, `.gaff-legend`.

### Detailed Technical Specification

#### M10.1 — Chapter 00, Beat 2 (`forze`, `#00-1`): True KaTeX Display Formulas for Every Force-Field Term
1. **`presentazione/src/math3b1b/MathOverlay.ts`:**
   - Extend `FormulaTerm` with `formulaTex?: string;`.
   - Inside `mountInteractiveFormula`, restructure `.math-desc` cleanly into two rows inside a vertical flex container:
     - Top header row `.math-desc-head`: `<span class="math-desc-dot"></span>` + `<strong class="math-desc-label"></strong>`
     - Formula block `<div class="math-desc-formula"></div>` (hidden when `!term?.formulaTex`; otherwise `formulaEl.innerHTML = renderTex(term.formulaTex, true); replayClass(formulaEl, 'math-reveal');`)
     - Caption paragraph `<p class="math-desc-text"></p>` (`text.textContent = term.description ?? ''`).
   - Style `.math-desc-formula` in `style.css` with compact vertical margins (`margin: 0.35em 0 0.25em; overflow-x: auto;`) and `.math-desc-formula .katex-display { margin: 0.15em 0; font-size: 1.04em; }`.
2. **`presentazione/src/chapters/ch00_intro_ff.ts` (`FF_TERMS` — Verbatim Copy & LaTeX):**
   ```ts
   const FF_TERMS: FormulaTerm[] = [
     {
       id: 'bond',
       label: 'Legami',
       tex: 'V_{\\text{leg}}',
       color: POTENTIAL_COLORS.bond,
       formulaTex: 'V_{\\text{leg}}(r) = \\frac{1}{2}\\,k_b\\,(r - r_0)^2',
       description: 'Molle armoniche lungo i legami covalenti (es. C12–C13): anche piccole deviazioni da r₀ costano molta energia.',
     },
     {
       id: 'angle',
       label: 'Angoli',
       tex: 'V_{\\text{ang}}',
       color: POTENTIAL_COLORS.angle,
       operatorBefore: '+',
       formulaTex: 'V_{\\text{ang}}(\\theta) = \\frac{1}{2}\\,k_\\theta\\,(\\theta - \\theta_0)^2',
       description: 'Molle angolari tra tre atomi consecutivi (es. C12–C13–C14): mantengono la geometria di valenza attorno a θ₀.',
     },
     {
       id: 'dihedral',
       label: 'Diedri',
       tex: 'V_{\\text{died}}',
       color: POTENTIAL_COLORS.dihedral,
       operatorBefore: '+',
       formulaTex: 'V_{\\text{died}}(\\phi) = \\frac{k_\\phi}{2}\\,[1 + \\cos(n\\phi - \\delta)]',
       description: 'Barriere torsionali periodiche attorno al legame centrale (es. C13–C14): governano le rotazioni conformazionali.',
     },
     {
       id: 'lj',
       label: 'Lennard-Jones',
       tex: 'V_{\\text{LJ}}',
       color: POTENTIAL_COLORS.lj,
       operatorBefore: '+',
       formulaTex: 'V_{\\text{LJ}}(r) = 4\\varepsilon\\!\\left[\\left(\\frac{\\sigma}{r}\\right)^{12} - \\left(\\frac{\\sigma}{r}\\right)^{6}\\right]',
       description: 'Attrazione dispersiva a medio raggio (r⁻⁶) e muro repulsivo sterico al contatto ravvicinato (r⁻¹²).',
     },
     {
       id: 'coulomb',
       label: 'Coulomb',
       tex: 'V_{\\text{Coul}}',
       color: POTENTIAL_COLORS.coulomb,
       operatorBefore: '+',
       formulaTex: 'V_{\\text{Coul}}(r) = \\frac{q_i q_j}{4\\pi\\varepsilon_0\\,r_{ij}}',
       description: 'Interazione elettrostatica tra cariche parziali (es. dipolo OAB −0,50 e / H11 +0,42 e sul gruppo –OH).',
     },
   ];
   ```

#### M10.2 — Chapter 02, Beat 1 (`pdb2gmx`, `#02-0`): Amino-Acid Stick View + Newly Formed X–H Bonds
1. **`presentazione/src/chapters/ch02_topology.ts`:**
   - Add Beat 1 state:
     - `let protSticks: StickAssembly | null = null;`
     - `let hBondMesh: THREE.InstancedMesh | null = null;`
     - Precompute parent positions & unit bond vectors for all `nH = htb3.hydrogens.length` (1 313) entries once when mounting `mountHydrogens`:
       - Each entry in `htb3.hydrogens` is `[hx, hy, hz, parentIdx]`.
       - Parent coordinates come directly from `htb3.atoms.coords[parentIdx * 3 .. +2]`.
       - Exact bond length is ~`1.00 Å` (`0.993–1.007 Å` verified).
   - In `mountHydrogens(ctx)`:
     - Hide the cartoon ribbon (`rig.viewer.setCartoonVisible(false)`), surface (`false`), pocket (`false`), and interactions (`false, false`), keeping `rig.viewer.root.visible = true` ONLY if needed for picking, OR better: call `rig.setStandard3htb(false, { showPanel: false, showSeq: true })` (or keep `showPanel: true` with `viewer.setCartoonVisible(false)` + `viewer.setSurfaceVisible(false)` + `viewer.setPocketVisible(false)` + `viewer.setInteractionsVisible(false, false)` + `viewer.mutatedSticks.group.visible = false` + `viewer.jz4Sticks.group.visible = false` — remember to restore `mutatedSticks` & `jz4Sticks` & `cartoon` in `disposeHydrogens()` and `unmount()`!).
     - Even cleaner and safer: call `rig.setStandard3htb(false, { showPanel: false, showSeq: false })` in Beat 1 `onEnter` (and restore standard 3HTB in `onExit` / Beat 3 `onEnter`, which Beat 3 already calls at line `580`!).
     - Build full heavy-atom amino-acid sticks inside `hGroup`:
       ```ts
       protSticks = createStickAssembly(
         Float32Array.from(htb3.atoms.coords),
         htb3.atoms.elem,
         htb3.bonds,
         { carbonColor: 0x94a3b8, atomScale: 0.72, bondRadius: 0.11 },
       );
       // Subtle cobalt highlight on mutated Ala99 & Gln102 carbons
       const cMut = new THREE.Color(0x257de0);
       htb3.atoms.resId.forEach((rid, i) => {
         if ((rid === 99 || rid === 102) && htb3.atoms.elem[i] === 'C') {
           protSticks!.setAtomColor(i, cMut);
         }
       });
       hGroup.add(protSticks.group);
       ```
     - Build `hMesh` (spheres, `SphereGeometry(0.21, 10, 8)`, `color: 0xe6fbff, emissive: 0x38bdf8, emissiveIntensity: 0.65`) AND `hBondMesh` (cylinders, `CylinderGeometry(0.085, 0.085, 1, 8, 1, true)`, `color: 0x5fe3ff, emissive: 0x0ea5e9, emissiveIntensity: 0.65`) for all `nH` hydrogens.
     - In `update(dt)`: as `hSpawnT` advances `0 → 1.2` (residue-by-residue wave), for each hydrogen `i`:
       - Compute eased local progress `ease ∈ [0, 1]`.
       - `P = parentPos[i]`, `H = hPos[i]`, `curH = P.clone().lerp(H, ease)`.
       - Position `hMesh` at `curH` with scale `Math.max(0.001, ease)`.
       - Position `hBondMesh` at midpoint `(P + curH) * 0.5`, quaternion `setFromUnitVectors(Y_AXIS, unitDir[i])`, scale `(1, Math.max(0.001, bondLen[i] * ease), 1)`.
       - Call `hMesh.instanceMatrix.needsUpdate = true` and `hBondMesh.instanceMatrix.needsUpdate = true`.
     - Ensure `disposeHydrogens()` disposes `protSticks`, `hMesh`, `hBondMesh`, and `hGroup`.
   - **Camera & Controls in Beat 1:**
     - Default camera closer so individual amino-acid sticks and newly formed cyan X–H bonds are immediately legible: `camera: pose([-26, 10, 34], [0, 0, 0], 42)`.
     - Two buttons in `row`:
       1. `'Riproduci aggiunta idrogeni (+1 313 H)'` (`accent`) → resets `hSpawnT = 0`, plays `playChordSuccess()`.
       2. `'Zoom su Gln102 (vista legami X–H)'` (`default`) → smoothly calls `ctx.flyTo(pose([glnX + 6, glnY + 3, glnZ + 7], [glnX, glnY, glnZ], 36))` using Gln102's Cα coordinates from `htb3.residues.find(r => r.id === 102)` so the presenter can zoom right onto one amino acid and watch the cyan X–H bonds form!
   - **Verbatim Copy (Ch 02 Beat 1):**
     - `subtitle`: `'1 300 atomi pesanti → 2 614 atomi totali (+1 314 idrogeni) · carica netta +6 e'`
     - `bodyHtml`:
       ```html
       <p><code>gmx pdb2gmx</code> ricostruisce tutti gli <strong>idrogeni</strong> (sfere bianco-ciano) e i relativi <strong>nuovi legami covalenti X–H</strong> (bastoncini ciano) sugli amminoacidi della proteina, assegna tipi atomici, masse e cariche di <strong>amber99sb-ildn</strong>, e genera <code>topol.top</code> e <code>posre.itp</code>.</p>
       <p><strong>Regola d'oro:</strong> campo di forze proteico e modello d'acqua (<code>tip3p</code>) vanno sempre scelti in coppia.</p>
       ```

#### M10.3 — Chapter 02, Beat 2 (`monitor`, `#02-1`): Sync Plot Bead to Exact Selected Geometry + Floating 3D Atom Labels (Name, Charge, Mass)
1. **`presentazione/src/math3b1b/PlotCanvas.ts` (`PotentialPlotHandle`):**
   - Extend `PotentialPlotHandle` with a new method:
     ```ts
     export interface PotentialOverride {
       /** Actual measured physical x value (nm for bond/lj, degrees for angle/dihedral). */
       value: number | null;
       /** Optional exact force-field parameters for the selected tuple. */
       r0?: number;       // nm (bond)
       theta0?: number;   // deg (angle)
       k?: number;        // kJ/(mol·nm²) or kJ/(mol·rad²)
       kd?: number;       // kJ/mol (dihedral)
       pn?: number;       // multiplicity (dihedral)
       phase?: number;    // degrees (dihedral)
     }
     ```
     Add `setMeasurement(m: PotentialOverride | null): void;` to `PotentialPlotHandle` (keep `setBead(xNorm)` unchanged so Chapter `00` beat 2 keeps working identically!).
   - Inside `createPotentialPlot`:
     - When `measurement !== null`:
       - For `bond`: if `r0` & `k` given, set `xr = [Math.max(0.06, r0 - 0.032), r0 + 0.032]`, compute `fn = (r) => 0.5 * k * (r - r0) ** 2`, auto-scale `yr = [0, Math.max(20, fn(r0 + 0.025) * 1.1)]` (clamping plotted curve smoothly), and place the floating bead at `bx = clamp(measurement.value, xr[0], xr[1])`!
       - For `angle`: if `theta0` & `k` given, set `xr = [theta0 - 25, theta0 + 25]`, compute `fn = (t) => 0.5 * k * ((t - theta0) * DEG) ** 2`, set `yr = [0, Math.max(20, fn(theta0 + 22) * 1.1)]`, and place the floating bead at `bx = clamp(measurement.value, xr[0], xr[1])`!
       - For `dihedral`: keep `xr = [-180, 180]`, `xTicks = [-180, -120, -60, 0, 60, 120, 180]`; if `kd !== undefined && kd > 0 && pn`, use `fn = (p) => kd * (1 + Math.cos((pn * p - (phase ?? 0)) * DEG))`, `yr = [0, Math.max(2, kd * 2.2)]` (if `kd === 0`, use a small visual fallback `kd = 2` or flat line with clear readout); place the floating bead at **exact `bx = measurement.value`** (wrapped into `[-180, 180]`)!
       - For `lj` (`pairs` 1–4): keep `xr = [0.22, 0.9]`, place the floating bead at `bx = clamp(measurement.value, xr[0], xr[1])`!
       - If `measurement.value === null` (tuple not yet complete), hide the bead and display `'Seleziona gli atomi'` in the readout pill instead of showing a fake oscillating number.
2. **`presentazione/src/chapters/ch02_topology.ts` (Beat 2 Plot Sync):**
   - **REMOVE** lines `499–501` (`if (potPlot) { potPlot.setBead(0.5 + 0.34 * Math.sin(elapsed * 1.6)); }`) so the bead NEVER oscillates randomly in Beat 2!
   - Instead, inside `refresh3DAndMonitor()` (lines `282–360`), capture the exact measured geometric value AND matched JZ4 parameters (`b`, `ang`, `dih` from `jz4.bonds` / `jz4.angles` / `jz4.dihedrals`), and pass them directly to `potPlot.setMeasurement(...)`:
     - `bonds` (2 atoms): `rNm = (p1.distanceTo(p2) / SCALE) * 0.1`, plus matched `b?.r0`, `b?.k`.
     - `angles` (3 atoms): `thetaDeg = arc.angleDeg`, plus matched `ang?.theta0`, `ang?.k`.
     - `dihedrals` (4 atoms): `phiDeg = dih.dihedralDeg`, plus matched first dihedral `d?.kd`, `d?.pn`, `d?.phase`.
     - `pairs` (2 atoms): `dNm = (p1.distanceTo(p2) / SCALE) * 0.1`.
     - Incomplete selection (`selectedAtoms.length < req`): `potPlot.setMeasurement({ value: null })`.
   - Also reuse the existing `potPlot` if its `kind` hasn't changed (or dispose/recreate cleanly only when switching directive), avoiding unnecessary flicker on every click!
3. **`presentazione/src/chapters/ch02_topology.ts` + `style.css` (Floating 3D Atom Labels Next to Clicked Atoms):**
   - Create a DOM overlay `<div class="atom-labels-layer"></div>` appended to `document.body` inside `mountTopologyMonitor`, and removed inside `disposeMonitor`.
   - Whenever `selectedAtoms` updates inside `refresh3DAndMonitor()`, rebuild one `<div class="atom-tag">` element per atom in `selectedAtoms`:
     ```html
     <div class="atom-tag">
       <div class="atom-tag-head">
         <span class="atom-tag-idx">1</span>
         <strong class="atom-tag-name">C12</strong>
         <span class="atom-tag-type">ca</span>
       </div>
       <div class="atom-tag-meta">q = −0,099 e · m = 12,01 u</div>
     </div>
     ```
     (Format charge with `−` / `+` sign, 3 decimals with Italian comma, e.g. `q = −0,099 e`; mass with 2–3 decimals, e.g. `m = 12,01 u` or `m = 1,008 u` for H!).
   - In `ch02_topology.ts` `update(dt, elapsed, ctx)`:
     - When `topoGroup` and atom tag elements exist:
       1. Call `topoGroup.updateMatrixWorld(false)`.
       2. Compute molecule center in screen space (`centerNdc = (0,0,0)` transformed by `topoGroup.matrixWorld` and projected via `ctx.space.camera`).
       3. For each selected atom `idx`: transform `atomVec(idx)` to world space (`applyMatrix4(topoGroup.matrixWorld)`), project via `.project(ctx.space.camera)` to pixel `(px, py)` (`(x * 0.5 + 0.5) * innerWidth`, `(-y * 0.5 + 0.5) * innerHeight`).
       4. Offset each tag radially outward by `28 px` from `(centerPx, centerPy)` so the tag sits right beside the atom without covering the sphere; then run a tiny 2-pass Y-separation pass (minimum `38 px` vertical gap when horizontal gap `< 140 px`) so 4 consecutive dihedral atoms NEVER overlap their labels!
       5. Apply `tag.style.transform = \`translate3d(${Math.round(lx)}px, ${Math.round(ly)}px, 0)\`` (and `tag.hidden = ndc.z > 1`).
   - Add crisp smoked-glass styling in `style.css` (`.atom-labels-layer { position: fixed; inset: 0; pointer-events: none; z-index: 12; overflow: hidden; }`, `.atom-tag` with `background: rgba(6, 12, 26, 0.88)`, `border: 1px solid rgba(95, 227, 255, 0.55)`, `border-radius: 9px`, `padding: 4px 8px`, readable `12px` / `14px` in `body.lecture-mode`).

#### M10.4 — Chapter 03, Beat 1 (`idrogeni`, `#03-0`) & Beat 2 (`ordine`, `#03-1`): Color Atoms by GAFF2 Atom Type (Keeping Existing Palette)
1. **`presentazione/src/chapters/ch03_ligand.ts`:**
   - Replace the continuous red-blue `chargeColor(q)` mapping with an explicit **GAFF2 atom-type palette** drawn 100% from the presentation's existing colors:
     ```ts
     const GAFF2_TYPE_COLOR: Record<string, { hex: number; css: string; label: string }> = {
       c3: { hex: 0x94a3b8, css: '#94a3b8', label: 'c3 (C alifatico sp³)' },
       ca: { hex: 0xff7ab6, css: '#ff7ab6', label: 'ca (C aromatico sp²)' },
       oh: { hex: 0xec4647, css: '#ec4647', label: 'oh (O ossidrilico)' },
       hc: { hex: 0xf2c14e, css: '#f2c14e', label: 'hc (H su C alifatico)' },
       ha: { hex: 0xc38bff, css: '#c38bff', label: 'ha (H su C aromatico)' },
       ho: { hex: 0x5fe3ff, css: '#5fe3ff', label: 'ho (H ossidrilico)' },
     };
     ```
   - In `applyColors(forceErr = false)`:
     - When `colorByCharge` (i.e. GAFF2 + AM1-BCC mode) is `true`, color every atom `i` using `GAFF2_TYPE_COLOR[a.type]?.hex ?? elemColor(a.elem)` (so all `c3` are grey, all `ca` are pink, `oh` is crimson, all `hc` are gold, all `ha` are lavender, `ho` is cyan!).
     - Note: in Beat 1, also fix a subtle existing edge case in `syncHydrogenVisibility` line `110`: currently `sticks.bondMesh.visible = clamped > 0.15` hides **ALL** bonds (including heavy C–C bonds!) when hydrogens are off (`hAnim = 0`)! Wait — double check that: when `hTarget = 0`, heavy C–C bonds should stay visible (only hide C–H / O–H bonds, or scale H atoms to `0.001` and keep heavy bonds visible by splitting or updating bond matrices for H-bonds cleanly; even simpler: create `heavyBonds` vs `allBonds` or check `jz4.atoms[a].elem === 'H' || jz4.atoms[b].elem === 'H'`). Keeping C–C bonds visible when H is OFF makes the 10-heavy-atom crystal view much cleaner!
   - **Verbatim Copy (Ch 03 Beat 1):**
     - Toggle button 2 label: `'Tipi GAFF2 e cariche AM1-BCC'` (keep `aria-pressed` synced with M9.4 CSS so ON vs OFF is unmistakable).
     - Status callout when toggled ON:
       ```html
       <strong>Colorazione per tipo atomico GAFF2</strong> (cariche AM1-BCC al passaggio del mouse · carica netta 0,000 e):
       <div class="gaff-legend">
         <span><i style="background:#94a3b8"></i><code>c3</code> C alifatico</span>
         <span><i style="background:#ff7ab6"></i><code>ca</code> C aromatico</span>
         <span><i style="background:#ec4647"></i><code>oh</code> O fenolico (−0,50 e)</span>
         <span><i style="background:#f2c14e"></i><code>hc</code> H alifatico</span>
         <span><i style="background:#c38bff"></i><code>ha</code> H aromatico</span>
         <span><i style="background:#5fe3ff"></i><code>ho</code> H fenolico (+0,42 e)</span>
       </div>
       ```
     - Add `.gaff-legend` flex-wrap swatch CSS in `style.css`.

### Constraints & Non-Goals (M10)
- Do NOT alter `ch00` beat 2's 3D JZ4 bond/angle/dihedral/LJ/Coulomb animation physics or `setBead` API used by `ch00`.
- Do NOT re-bake `3htb_crystal.json` or `jz4_full.json`.

### Acceptance Criteria (M10)
- `npm run typecheck` passes with 0 errors.
- `#00-1`: Clicking each of the 5 pills renders a full KaTeX display formula (with real fractions, subscripts, parentheses) and clean Italian prose below it.
- `#02-0`: 3HTB renders in amino-acid stick representation (no cartoon blocking sticks), and clicking `"Riproduci aggiunta idrogeni"` visibly grows all 1 313 cyan X–H covalent bonds and white-cyan H atoms from their parent heavy atoms; `"Zoom su Gln102"` frames Gln102 up close.
- `#02-1`: Selecting 2 atoms (`[ bonds ]`), 3 atoms (`[ angles ]`), or 4 atoms (`[ dihedrals ]`) places the plot bead at the **exact** measured $r$, $\theta$, or $\phi$ (stationary, matching the status bar number!), and crisp floating tags appear beside each selected atom showing atom name, type, charge, and mass while rotating smoothly with the molecule.
- `#03-0`: Toggling `"Tipi GAFF2 e cariche AM1-BCC"` colors all `c3` grey, all `ca` pink, `oh` crimson, `hc` gold, `ha` lavender, `ho` cyan, and displays the inline legend.

---

## Milestone M11 — Chapters 04 & 05: PBC Top-View Bug Fix, Complementary-Cap Cutoff Sphere, Geometry-Matched Solvation + Two-Step Water/Ions, Clean PME Sphere & $N$-Atom Scaling Lab

### Goal
Eliminate the top-down black-screen bug in the PBC Hologram Room, upgrade Beat 2's PBC cutoff sphere with fixed physical radius and color-coded complementary vs adjacent-box spherical caps, align Beat 3's 10 226 waters and 68 ions 100% flush inside the GROMACS rhombic dodecahedron with sequential water→ions buttons, and upgrade Chapter 05 Beat 3 with a clean mesh-free real-space sphere plus an interactive $N$-atom PME vs $O(N^2)$ comparison lab.

### Target Files & Symbols
1. `presentazione/src/chapters/ch04_pbc_box.ts`
   - `buildRhombicDodecahedron` (lines `63–142`)
   - `createHologramRoom` (lines `169–341`)
   - Beat 2 `update` (lines `458–496`) and `onEnter` (lines `578–737`)
   - Beat 3 `update` (lines `498–509`) and `onEnter` (lines `739–854`)
2. `presentazione/src/chapters/ch05_em_pme.ts`
   - Beat 3 state (lines `83–89`), `clearScene` (lines `90–115`), `update` (lines `250–263`), Beat 3 `onEnter` (lines `453–551`).

### Detailed Technical Specification

#### M11.1 — Chapter 04 Bug Fix: Top-Down Orbit Black Screen (`createHologramRoom`)
- **Diagnosed Root Cause (`ch04_pbc_box.ts` lines `171–222`):**
  - `FLOOR_Y = -27`, cylinder wall height = `78` (`y ∈ [-27, +51]`), and `ceiling` is an opaque black (`0x050a14`) `CircleGeometry(96, 48)` with `side: THREE.DoubleSide` placed at `y = +51`.
  - Since camera orbits at distance `65–80` (`OrbitControls.maxDistance = 80`), tilting over the top of the boxes moves the camera to `y ∈ [52, 81]` — **above** the opaque double-sided black ceiling, completely occluding the scene!
- **Exact Fix in `createHologramRoom()`:**
  1. Increase chamber radius from `96` to `108` (`ribs` at `106.5`, datum rings at `107.2`), and chamber height from `78` to `140`:
     - `wall`: `CylinderGeometry(108, 108, 140, 56, 1, true)` at `wall.position.y = FLOOR_Y + 70` (spans `y = -27` to `+113`).
     - `ribGeo`: `BoxGeometry(1.1, 138, 2.2)` at `y = FLOOR_Y + 69`.
     - Datum rings at `[FLOOR_Y + 6, FLOOR_Y + 34, FLOOR_Y + 66, FLOOR_Y + 98]`.
     - `floor`: `CircleGeometry(108, 64)` at `y = FLOOR_Y`.
  2. Raise `ceiling` to `y = FLOOR_Y + 140` (`+113`, >30 units above max possible camera `y ≈ 82`!) AND change its material from `side: THREE.DoubleSide` to **`side: THREE.FrontSide`** (with `ceiling.rotation.x = Math.PI / 2`, its front normal points `-Y` downward into the room, so it is visible from inside looking up and automatically backface-culled if a camera ever exceeds `y = +113`!).

#### M11.2 — Chapter 04, Beat 2 (`pbc`, `#04-1`): Fixed-Radius Cutoff Sphere with Color-Coded Next-Box Cap & Complementary-Side Projected Cap
1. **Constant Cutoff Radius (`R_CUT = 6.2`, NO scaling with box size!):**
   - **REMOVE** `cutoffGroup.scale.setScalar(cellStep / 23.5)` (line `494`)!
   - Define fixed physical constants:
     - `const PBC_R_CUT = 6.2;` (represents fixed $r_{\text{taglio}} = 1{,}0\text{ nm}$ regardless of `-d`!)
     - `const PBC_WALL_INSET = 2.0;` (distance of the reference atom `bAtom` from the right `+X` face of the central box)
     - `const PBC_NEIGHBOR_INSET = 1.8;` (distance of the complementary atom `oppAtom` from the left `-X` face; distance across boundary is `2.0 + 1.8 = 3.8 < 6.2` — always inside cutoff!)
     - Exact cap half-angle: `const CAP_ALPHA = Math.acos(PBC_WALL_INSET / PBC_R_CUT);` ($\approx 1.242\text{ rad}$), intersection circle radius `const CAP_RING_R = Math.sqrt(PBC_R_CUT * PBC_R_CUT - PBC_WALL_INSET * PBC_WALL_INSET);` ($\approx 5.87$).
2. **Exact 3-Part Spherical Cap Construction (`cutoffGroup`):**
   - Helper `makeRotatedCap(thetaStart, thetaLength, colorHex, fillOp, wireOp): THREE.Group`:
     - Creates a `SphereGeometry(PBC_R_CUT, 32, 18, 0, Math.PI * 2, thetaStart, thetaLength)` with TWO meshes (subtle translucent fill `MeshBasicMaterial({ color, transparent: true, opacity: fillOp, side: THREE.DoubleSide, depthWrite: false })` + crisp wireframe `MeshBasicMaterial({ color, transparent: true, opacity: wireOp, wireframe: true, depthWrite: false })`).
     - Rotates the group by `rotation.z = -Math.PI / 2` so Three.js's polar axis (`+Y`, $\theta = 0$) maps **exactly onto world `+X`**!
   - Build the three distinct components:
     1. **`mainCapGroup` (inside primary cell, `x <= +half`, $\theta \in [\text{CAP\_ALPHA}, \pi]$):**
        - Color: **Emerald `#00e6ac`** (`0x00e6ac`, `fillOp: 0.11`, `wireOp: 0.28`).
        - Positioned every frame at `(+half - PBC_WALL_INSET, 2.2, 2.0)`.
     2. **`overflowCapGroup` (portion protruding into adjacent `+X` box, `x >= +half`, $\theta \in [0, \text{CAP\_ALPHA}]$):**
        - Color: **Distinct Magenta/Pink `#f472b6`** (`0xf472b6`, `fillOp: 0.16`, `wireOp: 0.42`) so the portion crossing into the next box stands out unmistakably!
        - Positioned every frame at `(+half - PBC_WALL_INSET, 2.2, 2.0)`.
        - Add a glowing magenta wall-intersection ring (`TorusGeometry(CAP_RING_R, 0.09, 8, 64)`, `rotation.y = Math.PI / 2`) positioned at `(+half, 2.2, 2.0)`.
     3. **`compCapGroup` (projected complementary portion entering from the LEFT `-X` wall of the primary box, $\theta \in [0, \text{CAP\_ALPHA}]$):**
        - Color: **SAME Emerald `#00e6ac` as the primary sphere** (`0x00e6ac`, `fillOp: 0.14`, `wireOp: 0.36`)!
        - Positioned every frame at `(-half - PBC_WALL_INSET, 2.2, 2.0)` so its curved dome enters the primary box from `x = -half` to `x = -half + (PBC_R_CUT - PBC_WALL_INSET)` (`-half + 4.2`), enclosing `oppAtom` at `(-half + PBC_NEIGHBOR_INSET, 2.2, 2.0)`!
        - Add a matching emerald wall-intersection ring (`TorusGeometry(CAP_RING_R, 0.09, 8, 64)`, `rotation.y = Math.PI / 2`) positioned at `(-half, 2.2, 2.0)`.
   - Update positions of `bAtom` (`+half - 2.0`), `imgAtom` (`+half + 1.8`, magenta `#f472b6`), `oppAtom` (`-half + 1.8`, emerald `#00e6ac`), and two clean horizontal dashed connectors (`bAtom → imgAtom` in magenta, and `(-half, 2.2, 2.0) → oppAtom` in emerald) dynamically inside `update()` as `half = cellStep * 0.5` changes with the `-d` slider!
   - **Verbatim Copy (Ch 04 Beat 2):**
     - `bodyHtml`:
       ```html
       <p>Le <strong>PBC</strong> replicano la scatola all'infinito: la particella arancione attraversa il bordo senza rimbalzare. Ogni atomo interagisce solo con la copia più vicina entro il raggio fisso <em>r<sub>taglio</sub></em> = 1,0 nm (<strong>convenzione dell'immagine minima</strong>).</p>
       <p>La sfera di taglio <span style="color:#00e6ac"><strong>verde</strong></span> che sborda nella cella adiacente (<span style="color:#f472b6"><strong>calotta rosa</strong></span>) rientra identica sul <strong>lato complementare opposto</strong> della cella principale (<span style="color:#00e6ac"><strong>calotta verde proiettata</strong></span>). Riduci <code>-d</code>: <em>r<sub>taglio</sub></em> resta costante mentre le scatole si restringono!</p>
       ```

#### M11.3 — Chapter 04, Beat 3 (`solvatazione`, `#04-2`): Exact GROMACS Dodecahedron Alignment + Sequential Water → Ions Buttons
1. **Exact Box–Water–Ion Geometric Alignment (Verified 100.0% Match):**
   - **Root cause:** GROMACS `boxVectorsA = [78.492, 78.492, 55.502, 0, 0, 0, 0, 39.246, 39.246]` defines a rhombic dodecahedron with flat faces at `x = ±39.25 Å`, `y = ±39.25 Å`, and apexes along `±Z` at `±55.50 Å` — rotated by **`+Math.PI / 4` (45°) around the Z axis** relative to `buildRhombicDodecahedron`, and with water cloud centroid at `wMean ≈ (-0.04, +0.62, -2.06) Å`.
   - Fix:
     1. Compute `(wMeanX, wMeanY, wMeanZ)` once from `waterOw` (average of all `nW = waterOw.length / 3` points).
     2. Build the Beat 3 dodecahedron cage via `const cage = buildRhombicDodecahedron(BOX_D, 0x38bdf8); cage.rotation.z = Math.PI / 4;` centered at `(0, 0, 0)`. (Apply `rotation.z = Math.PI / 4` inside Beat 1's `dodecaObj` too if desired, keeping Beat 1's gentle Y spin!).
     3. Subtract `(wMeanX, wMeanY, wMeanZ)` when populating `waterMesh`, `naMesh`, and `clMesh` (`(coord - wMean) * HOLO_SCALE`), AND offset the protein slightly by `rig.viewer.root.position.set(-wMeanX * HOLO_SCALE, 2 - wMeanY * HOLO_SCALE, -wMeanZ * HOLO_SCALE)` in Beat 3 so **10 226 / 10 226 waters (100.0%)**, **31 / 31 Na⁺**, and **37 / 37 Cl⁻** sit completely flush inside the 12 rhombic faces with zero overhang!
2. **Sequential Two-Step Workflow (`1. Aggiungi acqua` → `2. Aggiungi ioni`):**
   - Start Beat 3 with the **empty dodecahedral box** enclosing only `3HTB + JZ4`:
     - `waterVisible = false; waterPopT = 0;`
     - `ionsVisible = false; ionPopT = 0;`
     - Store per-water base positions and normalized vertical height `waterYNorm[i] ∈ [0, 1]` so when `waterVisible` becomes `true`, the 10 226 TIP3P waters cascade smoothly into the dodecahedron from bottom to top over `~1.1 s` (`waterPopT: 0 → 1`)!
   - Metrics in `mathSlot` (`.metric-strip`):
     - `watCountMetric = createMetricCounter(strip, 'Acque TIP3P', 'mol.', '#5fe3ff')` → starts at `0`, jumps to `10 294` after Step 1 (`gmx solvate`), drops to `10 226` after Step 2 (`gmx genion` replaces 68 waters!).
     - `chargeMetric = createMetricCounter(strip, 'Carica netta', 'e', '#ff6b6b')` → starts at `+6`, stays `+6` after Step 1, drops to `0` (accent updated to `#3ddc97`) after Step 2!
     - `ionMetric = createMetricCounter(strip, 'Ioni Na⁺ / Cl⁻', 'tot.', '#a78bfa')` → starts at `0`, becomes `68` (`31 Na⁺ + 37 Cl⁻`) after Step 2!
   - Controls in `controlsSlot`:
     - Status callout (`solvStatus`):
       - Initial (empty box): `'<strong>Scatola vuota (box.gro):</strong> 3HTB + JZ4 (carica netta <strong>+6 e</strong>). Premi il passo 1 per riempire il dodecaedro con acqua TIP3P.'` (`tone-info`)
       - After Step 1 (water only): `'<strong>Solvatazione completata (solv.gro):</strong> 10 294 acque TIP3P riempiono esattamente il dodecaedro. Carica ancora <strong>+6 e</strong> — ora aggiungi gli ioni!'` (`tone-info`)
       - After Step 2 (water + ions): `'<strong>Sistema pronto e neutro (solv_ions.gro):</strong> 68 acque sostituite da <strong>31 Na⁺</strong> (viola) + <strong>37 Cl⁻</strong> (verde) → 10 226 acque, 0,15 M NaCl, carica <strong>0 e</strong> (33 382 atomi).'` (`tone-ok`)
     - Button row with two sequential toggle buttons:
       1. `btnWater = createToggleBtn(row, '1. Aggiungi acqua TIP3P (solvate)', false, ..., 'accent')`
          - Turning ON: `waterVisible = true`, enables `btnIons.btn.disabled = false`, enables transparency slider, updates counters (`10 294`, `+6 e`, `0`), plays `playChordSuccess()`.
          - Turning OFF: `waterVisible = false`, forces `ionsVisible = false`, sets `btnIons.setActive(false)`, sets `btnIons.btn.disabled = true`, resets counters (`0`, `+6 e`, `0`).
       2. `btnIons = createToggleBtn(row, '2. Aggiungi 0,15 M NaCl (genion)', false, ..., 'accent')`
          - Starts with `btnIons.btn.disabled = true;` (title: `'Prima riempi la scatola d’acqua con gmx solvate'`).
          - Turning ON: `ionsVisible = true`, updates counters (`10 226`, `0 e`, `68`), plays `playChordSuccess()`.
          - Turning OFF: `ionsVisible = false`, restores counters (`10 294`, `+6 e`, `0`).
     - Keep `'Trasparenza solvente TIP3P'` slider below (default `24%`).
   - **Verbatim Copy (Ch 04 Beat 3):**
     - `title`: `'Solvatazione (10 226 acque TIP3P) e ioni 0,15 M NaCl'`
     - `subtitle`: `'Prima riempiamo il dodecaedro d’acqua, poi neutralizziamo (+6 e → 0 e)'`
     - `bodyHtml`:
       ```html
       <p><code>gmx solvate</code> riempie il dodecaedro rombico con <strong>10 294 molecole d'acqua TIP3P</strong> adattate esattamente alla geometria della cella.</p>
       <p>Prima dell'elettrostatica PME la carica netta deve essere <strong>zero</strong>: <code>gmx genion</code> sostituisce 68 acque con <strong>31 Na⁺</strong> (viola) e <strong>37 Cl⁻</strong> (verde) → <strong>10 226 acque</strong> e forza ionica <code>0,15 M</code>.</p>
       ```

#### M11.4 — Chapter 05, Beat 3 (`pme`, `#05-2`): Remove Mesh Inside Sphere + Numeric PME vs Direct Comparison + $N$-Atoms Slider
1. **Clean Spherical Cutout (`R_SPHERE = 8.2`) — ZERO Mesh Inside the Cyan Sphere:**
   - Replace `THREE.GridHelper` and `pmeWaveMesh`'s `MeshBasicMaterial` with cutout-aware geometries/shaders:
     - **Option A (recommended — exact GLSL spherical cutout):**
       - For the FFT floor grid (`pmeGridGroup`): build line-segment vertices manually on `[-16, +16]` in X and Z at `y = -4.5` (subdivided every `0.5` unit along each line so segments never jump coarsely, or with a simple `ShaderMaterial` passing `vPos = position` in local `pmeGroup` space and executing `if (length(vPos) < 8.3) discard;`!).
       - For the undulating reciprocal wave (`pmeWaveMesh` at `y = 4.2`, size `32×32`, `48×48` segments): use a `ShaderMaterial` (`wireframe: true, transparent: true, depthWrite: false`) with vertex shader passing `vWorld = (modelMatrix * vec4(position, 1.0)).xyz` (actually relative to `pmeGroup` center: `vRel = position + vec3(0.0, 4.2, 0.0)`) and fragment shader:
         ```glsl
         uniform vec3 uColor;
         uniform float uOpacity;
         uniform float uCutR;
         varying vec3 vRel;
         void main() {
           if (length(vRel) < uCutR) discard;
           float edge = smoothstep(uCutR, uCutR + 1.2, length(vRel));
           gl_FragColor = vec4(uColor, uOpacity * (0.35 + 0.65 * edge));
           #include <colorspace_fragment>
         }
         ```
       - Because `pmeGroup` is centered at `(0, 0, 0)` and `screenSphere` has radius `8.2`, `uCutR = 8.35` carves a **razor-sharp circular/spherical void** out of BOTH the purple wave mesh AND the purple FFT floor grid — the interior of the cyan real-space sphere is 100% clean, containing ONLY the glowing central orange charge!
     - Dispose all `LineSegments` and custom shaders properly via a `disposeDeep` helper in `ch05_em_pme.ts` (note: currently `ch05_em_pme.ts` only uses `disposeObject` which doesn't dispose `THREE.Line` `trailLine` or `LineSegments` — upgrading `ch05_em_pme.ts` to use `disposeDeep` fixes that too!).
2. **Numeric Interaction Comparison (Without PME vs With PME) + Interactive $N$-Atoms Slider:**
   - **Formulas (define cleanly as pure helpers in `ch05_em_pme.ts`):**
     ```ts
     const directPairs = (n: number): number => (n * (n - 1)) / 2;
     // Short-range real-space (~210 pairs/atom at r_c = 1.0 nm, ~100 atoms/nm³) + reciprocal FFT (~25 N log2 N)
     const pmeOps = (n: number): number => Math.round(210 * n + 25 * n * Math.log2(Math.max(n, 2)));
     ```
   - **Italian compact number formatter (`fmtOps(v)`):**
     - `v >= 1e9` → `${(v / 1e9).toFixed(2).replace('.', ',')} Mld` (miliardi)
     - `v >= 1e6` → `${(v / 1e6).toFixed(1).replace('.', ',')} M` (milioni)
     - `v >= 1e3` → `${(v / 1e3).toFixed(1).replace('.', ',')} k`
     - else integer.
   - **Controls in `controlsSlot`:**
     - Logarithmic slider: `'Numero di atomi del sistema (N)'`, range `u ∈ [3.0, 6.0]` (`step = 0.01`, mapping `N = Math.round(10 ** u)` from **1 000** to **1 000 000** atoms), initial value `Math.log10(33382)` (**33 382 atomi — il nostro sistema!**).
     - Display formatted value on slider header: `${nAtoms.toLocaleString('it-IT')} atomi${Math.abs(nAtoms - 33382) < 1200 ? ' (3HTB + acqua)' : ''}`.
     - Add a quick reset button `'Nostro sistema (33 382 atomi)'` alongside the existing `'Confronta con cutoff netto (senza PME)'` toggle button!
   - **Numeric Comparison Readout (`mathSlot` + right glass card in `rightSlot`):**
     - Keep the KaTeX PME equation in `mathSlot` (`V_Coul = V_reale + V_recip - V_auto`).
     - In `rightSlot`, mount a glass card (`mountGlassCard(ctx.hud.rightSlot, 'Costo elettrostatico: O(N²) vs PME', 'interazioni per passo')`) containing:
       1. A compact 3-row numeric comparison table (`.cmp-table`) updating live as the slider moves:
          | Metodo | Complessità | Calcoli / passo |
          |---|---|---|
          | **Senza PME (tutte le coppie)** | $O(N^2)$ | *live `fmtOps(directPairs(N))`* |
          | **Con PME (reale + FFT)** | $O(N \log N)$ | *live `fmtOps(pmeOps(N))`* |
          | **Risparmio con PME** *(highlighted `.cmp-hl`)* | rapporto | **live `${Math.round(direct/pme)}×` meno calcoli** |
       2. A live **scaling plot** (`createTimeSeriesPlot` in `rightCard`, height `175` — automatically click-to-expandable via M9.3!):
          - X-axis: `'N atomi (×10³)'` from `1` to `Math.max(100, Math.ceil((nAtoms / 1000) / 50) * 50)` (or fixed `1..500` ×10³ with dynamic `setCursorX(nAtoms / 1000)` — wait: fixed `1..500` ×10³ or `1..1000` ×10³ with y-axis in **miliardi di interazioni** makes the explosive quadratic parabola vs near-flat PME curve IMMEDIATELY dramatic as you drag `N` from 33 k to 500 k–1 M! Better yet: scale X-range dynamically to `[0, Math.max(100, Math.ceil((nAtoms / 1000) * 1.15 / 50) * 50)]` so at `N = 33 382` you clearly see the gap on `[0..100k]` (~557 M vs ~20 M, 28×!), and as you drag up to `1 000 000` the red $O(N^2)$ curve rockets to **500 miliardi** while purple PME stays flat near the bottom at **0,7 miliardi**!).
          - Two series:
            - `'Senza PME · O(N²)'` (color `#ec4647`, `fillAlpha: 0.12`)
            - `'Con PME · O(N log N)'` (color `#a78bfa`, `fillAlpha: 0.16`)
          - Live vertical cursor `setCursorX(nAtoms / 1000)`.
       3. Compact caption (`Verbatim Copy`):
          ```html
          Stima per singolo passo di MD: coppie dirette <code>N(N−1)/2</code> contro PME (corto raggio entro 1,0 nm + griglia FFT). A <strong>33 382 atomi</strong> (il nostro sistema) PME riduce i calcoli di <strong>~28×</strong>; a <strong>500 000 atomi</strong> di oltre <strong>360×</strong>.
          ```
     - Remember to remove `rightCard` and dispose the scaling plot inside `clearScene(ctx)`!

### Constraints & Non-Goals (M11)
- Do NOT touch `box_dodeca_b64.ts` or re-run Python data bakers.
- Keep `ch04` Beat 1 (`Dodecaedro vs Cubo`) working smoothly.

### Acceptance Criteria (M11)
- `npm run typecheck` passes with 0 errors.
- `#04-0`, `#04-1`, `#04-2`: Orbiting camera straight above the boxes (`polarAngle → 0.05`, `y ≈ 68–80`) keeps the holographic boxes and room floor clearly visible — ZERO black screen!
- `#04-1`: The cutoff sphere is emerald inside the primary box, magenta `#f472b6` in the right neighbor box, and projects an identical emerald cap entering from the left complementary wall; dragging `-d` from `1.20 nm` down to `0.30 nm` shrinks the cells while the cutoff sphere keeps its exact constant radius!
- `#04-2`: Starts with empty dodecahedron + 3HTB; clicking Step 1 fills the dodecahedron flush with 10 226 TIP3P waters (zero waters sticking outside the rhombic faces!) and enables Step 2; clicking Step 2 pops in 31 Na⁺ + 37 Cl⁻ inside the dodecahedron and drops net charge `+6 e → 0 e`.
- `#05-2`: Zero purple mesh/grid lines appear inside the cyan sphere; dragging the $N$ slider updates the numeric table, speedup factor, and scaling curve live at 60 FPS.

---

## Milestone M12 — Chapters 06, 07 & 08: NVT Plot Overlap Fix, `refcoord-scaling` Explanation, LINCS/HMR ON-OFF Visuals + Space Pause, Lightspeed Warp Fix, Backbone/JZ4 Visuals & RMSF Formula + "3D Putty" Clarification

### Goal
Polish the final three chapters (`06`, `07`, `08`) and fix the broken `07 → 08` lightspeed space-travel warp animation.

### Target Files & Symbols
1. `presentazione/src/math3b1b/PlotCanvas.ts`
   - `createDistributionPlot` (lines `552–589`).
2. `presentazione/src/chapters/ch06_equilibration.ts`
   - Beat 2 `distPlot` title (line `703`).
   - Beat 3 `updateNpt` (lines `502–539`), `bodyHtml` (lines `788–790`), callouts (lines `835–871`).
3. `presentazione/src/chapters/ch07_production.ts`
   - Beat 2 `updateBondLab` (lines `282–356`), `syncLabUi` (lines `358–397`), `onEnter` (lines `786–859`).
   - Beat 4 `unmount` (lines `687–696`) and CTA button (lines `998–1006`).
4. `presentazione/src/engine/SpaceScene.ts`
   - `WarpState` (lines `200–206`), `triggerWarp` (lines `608–621`), `update` (lines `659–692`), `updateStreaks` (lines `701–721`).
5. `presentazione/src/engine/StoryEngine.ts`
   - `goTo` warp block (lines `222–266`), `setReducedMotion` (lines `289–298`).
6. `presentazione/src/ui/HudShell.ts`
   - `motionBtn` (line `142`), add `setWarping(on: boolean): void`.
7. `presentazione/src/style.css`
   - `.hud-root.warping` fade rules, `.lab-status-strip` / `.state-dot` styles.
8. `presentazione/src/chapters/ch08_analysis.ts`
   - Beat 2 `rmsd` (`#08-1`, lines `1135–1151`).
   - Beat 3 `rmsf` (`#08-2`, lines `1174–1229`).

### Detailed Technical Specification

#### M12.1 — Chapter 06, Beat 2 (`nvt`, `#06-1`): Fix Overlap Between Orange `ref-t` and White `canonico...`
1. **`presentazione/src/math3b1b/PlotCanvas.ts` (`createDistributionPlot`, lines `572–581`):**
   - Replace the naive `g.fillText(vLine.label, X + 5, f.t + 3)` placement with collision-free placement + subtle dark backing pill:
     ```ts
     if (vLine) {
       const X = sx(f, vLine.x);
       const col = vLine.color ?? C.orange;
       g.strokeStyle = col;
       g.lineWidth = 1.4;
       g.setLineDash([4, 3]);
       g.beginPath();
       g.moveTo(X, f.t);
       g.lineTo(X, f.b);
       g.stroke();
       g.setLineDash([]);

       g.font = plotFontB(w);
       const tw = g.measureText(vLine.label).width;
       const padX = 5;
       // Legend occupies the top-right corner; prefer placing vLine label to the LEFT of X
       const placeLeft = X - f.l >= tw + padX * 2 + 6;
       const lx = placeLeft ? X - 6 : X + 6;
       const ly = placeLeft ? f.t + 4 : f.t + curves.length * 16 + 14;
       const bx = placeLeft ? lx - tw - padX : lx - padX;
       g.fillStyle = 'rgba(5, 9, 22, 0.82)';
       g.beginPath();
       g.roundRect(bx, ly - 2, tw + padX * 2, 16, 4);
       g.fill();
       g.fillStyle = col;
       g.textAlign = placeLeft ? 'right' : 'left';
       g.textBaseline = 'top';
       g.fillText(vLine.label, lx, ly);
     }
     ```
   - Verify BOTH Chapter 06 Beat 2 (`ref-t = 300 K` sits cleanly on the top-left of the orange dashed line while `canonico (σ = 2,93 K)` and `Berendsen (σ ≈ 0,9 K)` sit cleanly on the top-right — ZERO overlap at 350px, 480px, and expanded modal widths!) AND Chapter 08 Beat 4 (`0,35 nm soglia` also sits cleanly to the left of `0.35 nm`!).
2. **`presentazione/src/chapters/ch06_equilibration.ts` line `703`:**
   - Change plot title from `'Distribuzione della temperatura istantanea'` (which truncated to `'istantane'` at 350px) to `'Distribuzione di T istantanea'`.

#### M12.2 — Chapter 06, Beat 3 (`npt`, `#06-2`): Clearer Explanation of `refcoord-scaling` (Verbatim Copy)
1. **`presentazione/src/chapters/ch06_equilibration.ts`:**
   - Update Beat 3 `bodyHtml` (lines `788–790`) verbatim:
     ```html
     <p>In <strong>NPT</strong>, il barostato <em>c-rescale</em> ridimensiona di continuo la scatola per portare la pressione a <strong>1 bar</strong> (fluttuazioni istantanee ±155 bar) e la densità a <strong>1019,3 kg/m³</strong>.</p>
     <p><strong>Perché serve <code>refcoord-scaling = com</code>?</strong> Con i vincoli <code>POSRES</code>, ogni atomo pesante è legato da una molla a una coordinata di riferimento (<code>-r nvt.gro</code>). Quando il barostato comprime o espande la scatola, sposta anche la proteina: se le ancore restassero ferme nello spazio (<code>no</code>, default), le molle si allungherebbero artificialmente generando <strong>tensioni spurie</strong>. L'opzione <code>com</code> trasla rigidamente le ancore insieme al <strong>centro di massa (COM)</strong> della proteina, evitando forze fittizie senza deformarne la struttura interna.</p>
     ```
   - Update the `com` callout (lines `837`, `851`) verbatim:
     ```html
     <strong>✓ <code>refcoord-scaling = com</code> (corretto):</strong> mentre la scatola respira, il barostato riscala il <strong>centro di massa (COM)</strong> della proteina e trascina in blocco le ancore POSRES (ottàedri verdi). Le molle restano corte e rilassate e la geometria interna della proteina non viene stirata.
     ```
   - Update the omitted/`no` callout (lines `865–867`) verbatim:
     ```html
     <strong>⚠ <code>refcoord-scaling = no</code> (omesso — trappola!):</strong> la scatola si ridimensiona attorno allo spigolo arancione trascinando con sé la proteina, ma le ancore POSRES restano bloccate alle coordinate fisse di <code>-r nvt.gro</code>. Le molle si tendono diventando <strong>rosse</strong> e introducono forze artificiali su pressione e struttura!
     ```
   - Also slightly increase visual breathing amplitude in `updateNpt` (line `505`): change `0.03` to `0.045` so the contrast between relaxed green springs (`com`) and stretched red springs (`no`) is unmistakable at a glance!

#### M12.3 — Chapter 07, Beat 2 (`leapfrog`, `#07-1`): Unambiguous ON/OFF Visuals for LINCS & HMR + `Space` Pauses Motion
1. **`presentazione/src/chapters/ch07_production.ts`:**
   - Add Beat 2 pause state: `let bondPaused = false;` (reset to `false` in Beat 2 `onEnter` and `clearBeat`).
   - Inside `updateBondLab(dt, elapsed)`:
     - Only advance `animPhase`, `oscClock`, and `blowAmp` when `!bondPaused`.
     - Still run the visual position/material/halo/rod updates every frame so toggling LINCS, toggling HMR, or dragging `Δt` while paused immediately updates the 3D scene and Leap-Frog plot!
   - Register `Space` handler in Beat 2 `onEnter`:
     ```ts
     const toggleBondPause = (): void => {
       bondPaused = !bondPaused;
       pauseBtn.textContent = bondPaused ? '▶ Riprendi moto (Spazio)' : '❚❚ Pausa moto (Spazio)';
       pauseBtn.setAttribute('aria-pressed', String(bondPaused));
       ctx.audio.playClick();
     };
     ctx.setPlayPauseHandler(toggleBondPause);
     ```
   - **Visual ON/OFF Indicators for LINCS & HMR (Leveraging M9.4 CSS + Explicit LED Badges):**
     - Replace plain button labels on lines `836` & `847` with clear live ON/OFF status text + LED dot (`<span class="state-dot on/off"></span>`) updated inside `syncLabUi(ctx)`:
       - `lincsBtn`:
         - When `hbonds === true`: `<span class="state-dot on"></span> LINCS (h-bonds): <strong>ATTIVO</strong>` (`aria-pressed="true"`, bright emerald highlight)
         - When `hbonds === false`: `<span class="state-dot off"></span> LINCS (h-bonds): <strong>OFF</strong>` (`aria-pressed="false"`, calm dark-blue glass background matching the window)
       - `hmrBtn`:
         - When `hmr === true && hbonds === true`: `<span class="state-dot on"></span> HMR (massa H ×3): <strong>ATTIVO</strong>` (`aria-pressed="true"`, bright emerald highlight)
         - When `hmr === true && hbonds === false`: `<span class="state-dot warn"></span> HMR (massa H ×3): <strong>INATTIVO (serve LINCS)</strong>` (`aria-pressed="true"`, subtle amber/warn indicator)
         - When `hmr === false`: `<span class="state-dot off"></span> HMR (massa H ×3): <strong>OFF</strong>` (`aria-pressed="false"`, calm dark-blue glass background matching the window)
     - Add a compact visual legend strip `.lab-status-strip` right above the slider showing the 3D visual counterpart of both switches:
       - `Legame X–H:` **`Asta rigida verde (LINCS)`** vs **`Molla ciano elastica (libero)`**
       - `Massa H:` **`3× · alone ciano espanso (HMR)`** vs **`1× · standard`**
     - Add the `'❚❚ Pausa moto (Spazio)'` button right below the two toggles (or in a second `.ctrl-row`).

#### M12.4 — Chapter 07, Beat 4 (`bombina-warp`, `#07-3`): Fix Broken Lightspeed Space-Travel Animation
- **All 4 Root Causes Addressed Together:**
  1. **Fix M8 `reducedMotion` warp kill (`StoryEngine.ts` lines `233–252`, `SpaceScene.ts` lines `608–721`):**
     - Extend `SpaceScene.triggerWarp` signature to:
       ```ts
       triggerWarp(durationSec: number, reverse: boolean, onProgress?: (p: number) => void, calm = false): Promise<void>
       ```
     - Store `calm` on `WarpState`.
     - **Never call `triggerWarp(0, ...)`!** In `StoryEngine.goTo`:
       - When `this.reducedMotion` is `false`: run full `WARP_SEC = 2.5` s lightspeed warp (`calm = false`) with audio `audio.unlock(); audio.playWarp(reverse);`.
       - When `this.reducedMotion` is `true`: still run a smooth `1.2` s gentle space-travel warp (`calm = true`) with smooth star-streak drift, animated `0.00 → 5.00 ns` counter, modest `+10°` FOV surge, and **zero camera shake**!
     - Clarify the top-bar button in `HudShell.ts` line `142` so users don't accidentally toggle reduced-motion ON thinking it turns motion ON:
       - Change `'Moto'` to `'Statico'` with title `'Riduci animazioni e voli camera (G)'` (short enough to fit `1280×720` cleanly, and unambiguous: lit = reduced motion!).
  2. **Clean Cinematic Viewport During Warp (`StoryEngine.ts` + `HudShell.ts` + `style.css` + `ch07_production.ts`):**
     - Add `setWarping(on: boolean): void` on `HudShell` toggling `this.root.classList.toggle('warping', on)`.
     - In `style.css`:
       ```css
       .hud-root.warping .story-card,
       .hud-root.warping .dock-right,
       .hud-root.warping .dock-bottom,
       .hud-root.warping .drawer {
         opacity: 0 !important;
         pointer-events: none !important;
         transition: opacity 0.25s ease-out;
       }
       ```
     - In `StoryEngine.goTo`, right when `if (warp)` starts:
       1. Unlock audio (`audio.unlock()`).
       2. Hide scene clutter cleanly:
          ```ts
          const prevDeckVis = space.deckGroup.visible;
          space.stageGroup.visible = false;
          space.deckGroup.visible = false;
          space.controls.enabled = false;
          hud.setWarping(true);
          ```
       3. Run `await space.triggerWarp(duration, reverse, (p) => { ... }, this.reducedMotion)` (at `p >= 0.5`, snap camera pose to destination and call `space.controls.update()`).
       4. After warp completes, restore:
          ```ts
          hud.hideWarp();
          hud.setWarping(false);
          space.stageGroup.visible = true;
          space.deckGroup.visible = dest.id !== '04' ? true : prevDeckVis;
          space.controls.enabled = true;
          space.controls.update();
          ```
          (Then `dest.mount?.(this.ctx)` sets the destination chapter's exact scene visibility — e.g., Ch 04 hides `deckGroup` in `ensureRoom`, Ch 08 mounts the live 5 ns trajectory cleanly with zero static-3HTB mid-warp flicker!).
  3. **Fix Streak Geometry Clipping Behind Camera (`SpaceScene.ts` lines `408–419`, `660–721`):**
     - In constructor streak init: place radial ring `r = 5.5 + Math.pow(Math.random(), 0.75) * 44` (creates a clean central hyperspace eye framing the `SALTO IPERSPAZIO` banner!) and initial `warpZ[i] = -30 - Math.random() * WARP_DEPTH`.
     - In `updateStreaks(dt, reverse)`:
       - Use `calm` parameters (`const calm = this.warp?.calm ?? false;`):
         - `speed = (calm ? 85 * I : (12 + 540 * I)) * dir`
         - `len = calm ? (0.8 + 18 * I) : (0.6 + 68 * Math.pow(I, 1.35))`
       - **Critical near-plane clamp:** Wrap `z` within `[zMin, zMax]` where `zMax = -len * 0.5 - 6` and `zMin = zMax - WARP_DEPTH`! That ensures the front tip of every streak (`z + len/2`) ALWAYS stays `≤ -6` in camera space and NEVER pokes through the camera near plane into giant distorted corner bars!
       - Only apply camera shake when `!calm && this.warpIntensity > 0.01`.
       - When warp finishes (`p >= 1`), explicitly reset `this.warpIntensity = 0`, `this.warpMesh.visible = false`, `this.nebulaMat.uniforms.uWarp.value = 0`, and restore `this.camera.fov = this.baseFov; this.camera.updateProjectionMatrix();` so repeated forward (`07→08`) and reverse (`08→07`) jumps always work reliably!

#### M12.5 — Chapter 08, Beat `rmsd` (`#08-1`): Clear Selected vs Unselected Visuals for Backbone vs JZ4
1. **`presentazione/src/chapters/ch08_analysis.ts` (lines `1135–1151`):**
   - Keep `bbBtn` (`'Allinea su Backbone → misura JZ4 (posa)'`) with variant `'accent'` (emerald highlight when active) and give `jzBtn` (`'Allinea su JZ4 → misura JZ4 (deformazione interna)'`) class `'ctrl-violet'` (matching the violet JZ4 fit curve & violet ghost molecule when active — or `'accent'` if preferred; using emerald for Backbone and violet for JZ4 matches the exact plot & 3D ghost colors while **the unselected button ALWAYS has the calm dark-blue background similar to the window** from M9.4!).
   - Update both buttons' innerHTML inside `setMode(fit)` so an explicit LED indicator dot reinforces which one is selected:
     - `bbBtn.btn.innerHTML = \`<span class="state-dot ${!fit ? 'on' : 'off'}"></span> Allinea su Backbone → misura JZ4 (posa)\`;`
     - `jzBtn.btn.innerHTML = \`<span class="state-dot ${fit ? 'violet' : 'off'}"></span> Allinea su JZ4 → misura JZ4 (deformazione interna)\`;`
   - Call `setMode(false)` (or sync initial innerHTML without extra camera flight) right on `onEnter` so the initial landing state immediately shows `● Allinea su Backbone` highlighted and `○ Allinea su JZ4` in the calm dark-blue window background!

#### M12.6 — Chapter 08, Beat `rmsf` (`#08-2`): Clarify *"3D Putty"* Visualization + Add RMSF Formula (Verbatim Copy & LaTeX)
1. **`presentazione/src/chapters/ch08_analysis.ts` (lines `1174–1229`):**
   - `title`: `'RMSF e visualizzazione 3D «Putty»'`
   - `subtitle`: `'Fluttuazione per residuo resa con spessore e colore del nastro 3D (confronto con il fattore B)'`
   - `bodyHtml`:
     ```html
     <p>Mentre l'RMSD dà un valore per ogni fotogramma, l'<strong>RMSF</strong> (<em>Root-Mean-Square Fluctuation</em>) assegna un valore a ciascun <strong>residuo</strong>, misurandone la mobilità attorno alla posizione media.</p>
     <p>Nel modello 3D usiamo la rappresentazione grafica <strong>«Putty»</strong> (<em>tubo a spessore variabile</em>): il raggio e il colore del nastro codificano l'RMSF locale (sottile e blu = rigido, spesso e arancione = mobile). La tasca (punti verdi) è tra le regioni più rigide: <strong>0,073 nm</strong> contro <strong>0,091 nm</strong>.</p>
     ```
   - `mountFormula` in `mathSlot` (replace lines `1194–1198`):
     ```ts
     mountFormula(
       ctx.hud.mathSlot,
       '\\begin{aligned} \\text{RMSF}_i &= \\sqrt{\\frac{1}{T}\\sum_{t=1}^{T} \\|\\mathbf{r}_i(t) - \\langle\\mathbf{r}_i\\rangle\\|^2} \\\\[4pt] B_i &= \\frac{8\\pi^2}{3}\\,\\text{RMSF}_i^{\\,2} \\end{aligned}',
       {
         reveal: true,
         accent: '#f2c14e',
         caption: 'Fluttuazione quadratica media rispetto alla posizione media ⟨rᵢ⟩ e legame diretto con il fattore B cristallografico.',
       },
     );
     ```
   - Callout in `controlsSlot` (replace lines `1223–1228`):
     ```html
     <strong>Visualizzazione 3D «Putty»:</strong> <span style="color:#5fa8ff">blu sottile</span> (0,04 nm, rigido) → <span style="color:#e2e8f0">bianco</span> → <span style="color:#f47230">arancio spesso</span> (0,21 nm, mobile). I picchi corrispondono alle estremità e alle anse esposte al solvente.
     ```

### Constraints & Non-Goals (M12)
- Do NOT alter Chapter `08` Beat 1 (`pbc-play`, `#08-0`), Beat 4 (`contatti-verdetto`, `#08-3`), or Chapter `Extra` (`ch09_extra_mjl.ts`).
- Ensure `07 → 08` AND reverse `08 → 07` warp transitions both restore `deckGroup`, `stageGroup`, `controls.enabled`, and HUD panels cleanly.

### Acceptance Criteria (M12)
- `npm run typecheck` passes with 0 errors.
- `#06-1`: Zero text overlap between orange `ref-t = 300 K` and white `canonico (σ = 2,93 K)` (both in `v-rescale` and `Berendsen` modes, normal and Aula mode).
- `#06-2`: `refcoord-scaling = com` explanation is clear, complete, and visually synced with green relaxed vs red stretched springs.
- `#07-1`: LINCS and HMR buttons unmistakably distinguish ON (glowing green + `● ATTIVO`) vs OFF (calm dark-blue window background + `○ OFF`); pressing `Space` immediately pauses and resumes both 3D X–H motion and the Leap-Frog plot.
- `#07-3`: Clicking `"Avvia produzione → Salto a velocità della luce (5 ns)"` (or pressing `→`) smoothly hides side HUD & static protein, plays the clean deep-space star-streak warp tunnel (`0.00 → 5.00 ns`, zero streak clipping through floor/camera), and lands cleanly in `#08-0` — both in normal mode and in `Statico` (reduced motion) mode, and also works cleanly in reverse `08 → 07` and on repeated triggers!
- `#08-1`: Selected alignment button (`Allinea su Backbone` or `Allinea su JZ4`) glows cleanly with `●`, while the unselected button keeps the calm dark-blue background similar to the card window with `○`.
- `#08-2`: Clearly states that `«Putty»` is the 3D visualization and renders both the full KaTeX $\text{RMSF}_i$ definition formula and $B_i = \frac{8\pi^2}{3}\text{RMSF}_i^2$.

---

## Milestone M13 — Final Offline Build, Comprehensive Headless Verification & Memory Sync

### Goal
Build both modular web and standalone single-file HTML bundles, visually and interactively verify **all 17 improvements** on `file://` in headless Brave with zero console/runtime errors, and update `.agent-sync/MEMORY.md`.

### Verification Commands (Run Locally After M12)
1. **Typecheck + Builds:**
   ```bash
   cd presentazione
   npm run typecheck
   npm run build:web
   npm run build:single
   ls -lh dist-single/presentazione.html
   ```
   - Confirm `dist-single/presentazione.html` is `< 3.5 MB` and contains zero external `https://` script/link/font requests.
   - Confirm `grep -rn "Relatore\|relatore" src/ ../README.md` returns **0 matches**.
2. **Headless Brave Visual & Interactive Check Suite (on `file://`):**
   Capture and visually inspect screenshots (at `1280×720` AND `1920×1080` for Aula mode) for every modified feature:
   - **#1 & #6 (Aula `L` mode + `Aiuto (P)`):** open `#00-0`, trigger `L`, verify left card ≈ 32.5% width, larger readable font, hologram centered in right open zone, top bar shows `Aiuto (P)` on one line.
   - **#2 (`#00-1`):** verify true KaTeX display formula rendered inside `.math-desc-formula` for `Angoli`, `Lennard-Jones`, `Coulomb`.
   - **#3 (Plot Lightbox):** on `#00-1` and `#08-1`, click plot / `⤢` button → verify centered expanded modal opens crisp at high DPI → click backdrop → verify it closes cleanly with zero leftover `.plot-lightbox-backdrop`.
   - **#4 (`#02-0`):** verify stick-view amino acids + glowing cyan X–H covalent bonds after `hSpawnT` completes.
   - **#5 (`#02-1`):** verify floating atom labels (name, type, charge, mass) appear beside C12–C13–C14–C4 and plot bead sits at the exact measured dihedral angle (not drifting over time!).
   - **#7 (`#03-0`):** click `"Tipi GAFF2 e cariche AM1-BCC"` → verify `c3` grey, `ca` pink, `oh` crimson, `hc` gold, `ha` lavender, `ho` cyan + legend.
   - **#8 (`#04-1` top-down check):** programmatically set camera above the boxes (`y = 70` looking down at `(0, 1, 0)`) or orbit top-down → verify non-black rendered frame showing the 3×3 holographic PBC lattice!
   - **#9 (`#04-1`):** verify emerald primary cap, magenta neighbor cap, emerald complementary left-side cap, and confirm cutoff radius stays visually unchanged when sliding `-d` from `1.20` to `0.35`.
   - **#10 (`#04-2`):** verify empty dodecahedron on entry → click Step 1 (waters fill 100% inside dodecahedron faces with zero overhang!) → click Step 2 (Na⁺/Cl⁻ pop in inside cage, charge `0 e`).
   - **#11 (`#05-2`):** verify zero purple mesh inside cyan sphere; move $N$ slider to `500 000` → verify numeric table and scaling plot update live.
   - **#12 (`#06-1`):** verify zero overlap between orange `ref-t = 300 K` and white `canonico (σ = 2,93 K)` (both `v-rescale` and `Berendsen`).
   - **#13 (`#06-2`):** verify expanded `refcoord-scaling = com` explanation and `com` vs `no` spring contrast.
   - **#14 (`#07-1`):** verify distinct ON vs OFF visuals on LINCS & HMR buttons; press `Space` and confirm animation freezes cleanly.
   - **#15 (`#07-3` → `#08-0`):** click `.warp-cta`, capture mid-warp screenshot (`t ≈ 1.2 s`) verifying clean deep-space star-streak tunnel with hidden side HUD/protein and `SALTO IPERSPAZIO` readout, plus arrival at `#08-0` with zero console exceptions.
   - **#16 (`#08-1`):** verify `Allinea su Backbone` highlighted (`●`) and `Allinea su JZ4` in calm dark-blue window background (`○`), then click `Allinea su JZ4` and verify visual swap.
   - **#17 (`#08-2`):** verify `"RMSF e visualizzazione 3D «Putty»"` title/text and KaTeX $\text{RMSF}_i$ + $B_i$ equations rendered cleanly.
3. **Update `.agent-sync/MEMORY.md`:**
   - Append Milestones `M9–M13` to Section 2 (*Commit & Milestone History*) and note any new public APIs (`SpaceScene` lecture view-offset, `PlotCanvas` FLIP lightbox & `setMeasurement`, `MathOverlay` `formulaTex`).
   - Verify `git status` is clean of temporary files before committing.
