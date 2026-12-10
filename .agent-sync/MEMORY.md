# Project Memory — `esercitazione-MD` & *Missione Bombina-IV* 3D Presentation

> **Portable agent memory** for both **Gemini (Antigravity CLI / `agy`)** and **Claude Code (`claude`)**.
> Read this file first when resuming work on another computer (e.g., university PC).

---

## 1. Repository Overview & Current State

- **Remote:** `https://github.com/Upipp0/esercitazione-MD.git` (`main`)
- **Latest completed milestone:** **M8 (`f8603b1`)** — all milestones **M0–M8** are implemented, typechecked, built, visually verified in headless Brave on `file://`, and pushed.
- **Two main parts of the repository:**
  1. **Italian MD Tutorial (`README.md`, `guida/00`–`08`, `guida/extra-modellazione-molecolare.md`, `img/`, `input/`, `mdp/`, `scripts/`, `reference/`):**
     - Main MD exercise: T4 lysozyme L99A/M102Q + 2-propylphenol (`JZ4`, PDB `3HTB`, 33 382 atoms, 250 ps didactic run + 5 ns `reference/` trajectory).
     - Independent molecular modelling case study: *Mucor javanicus* lipase (`MJL`, `input/mjl_precursor.fasta` 395 aa, `input/mjl_mature.fasta` 268 aa, closed `SW02`/`1LGY` vs open `SW03`/`4TGL`, catalytic triad `Ser145–Asp204–His256`, 3 `CYX` disulfides, `His144` auto-protonation bug, PLUMED template-bias control).
     - All tutorial figures (`img/*.png`) were upgraded using PyMOL and matplotlib (`scripts/figure/`).
  2. **Interactive 3D WebGL Presentation (`presentazione/`):**
     - Planning docs: `PLAN_PRESENTAZIONE_3D.md`, `MILESTONES_PRESENTAZIONE_3D.md`.
     - **Deliverable:** `presentazione/dist-single/presentazione.html` (**2.3 MB** self-contained single HTML file, opens directly via `file://` double-click, zero server, zero internet, zero external URLs).
     - Modular web build: `presentazione/dist/` (gitignored; rebuild with `npm run build:web`).

---

## 2. Commit & Milestone History

| Milestone | Commit | Summary |
|---|---|---|
| Tutorial + Extra MJL + Figures | `24472ab` | Concise Italian rewrite, upgraded PyMOL/matplotlib figures, `guida/extra-modellazione-molecolare.md`, MJL FASTA files |
| **M0** | `1fcce67` | Data-baking pipeline (`scripts/build_presentation_data.py`, `scripts/baker/`) + 8 real baked datasets (848 KB) + Vite singlefile scaffold |
| **M1** | `78961b0` | Deep-space starship lab (`SpaceScene.ts`), Catmull-Rom spline camera rail & warp (`StoryEngine.ts`), smoked-glass HUD (`HudShell.ts`), procedural Web Audio music + SFX (`AudioEngine.ts`) |
| **M2** | `cd9f23e` | RCSB-style interactive 3D molecular viewer (`primitives.ts`, `MolViewer.ts`, `Picking.ts`, `SequenceBar.ts`) |
| **M3** | `e2f95d1` | 3Blue1Brown offline KaTeX math (`MathOverlay.ts`) + high-DPI Canvas2D plots (`PlotCanvas.ts`) |
| **M4** | `76d990d` | Prologue + Scenes `00–02` (`shared.ts`, `ch00_intro_ff.ts`, `ch01_structure.ts`, `ch02_topology.ts` with interactive `topol.top` roll-down monitor + 1/2/3/4-atom picker) |
| **M5** | `c4ed394` | Scenes `03–05` (`ch03_ligand.ts`, `ch04_pbc_box.ts` circular holographic room + central emitter cone + 10 226 TIP3P waters, `ch05_em_pme.ts` 3D PES + real `SOL9509–Lys48` clash + PME) |
| **M6** | `1506e32` | Scenes `06–07` (`ch06_equilibration.ts` POSRES/NVT/NPT/`refcoord-scaling`, `ch07_production.ts` Leap-Frog/LINCS/HMR lab, Verlet neighbor list, Bombina scaling, lightspeed warp launch CTA) |
| **M7** | `4525168` | Scene `08` (`ch08_analysis.ts` live 5 ns trajectory, Horn/Kabsch RMSD, RMSF 3D putty, live H-bond + hydrophobic crown + 4 quiz questions) & `Extra` (`ch09_extra_mjl.ts` MJL cropping, closed↔open morph, His144 bug, validation dashboard) |
| **M8** | `f8603b1` | KaTeX `.woff2`-only font pruning (`3.4 MB → 2.3 MB`), Reduced-Motion (`G` / `Moto`), Lecture Mode (`L`) contrast polish, MJL inspector actions, `README.md` launch docs |

---

## 3. Architecture & Key Conventions (`presentazione/src/`)

- **Entry & Orchestration:** `src/main.ts` instantiates `SpaceScene`, `AudioEngine`, `HudShell`, `ProteinViewer` (3HTB), `MolecularPicker`, `SpecimenPanel`, `SequenceBar`, builds `SharedRig`, and mounts all 11 chapters in `StoryEngine`.
- **Engine (`src/engine/`):**
  - `SpaceScene.ts`: GLSL nebula sky dome, 2 600 parallax stars, circular orbital deck (`deckGroup`, hidden during Scene 04's circular holographic room), GPU `InstancedMesh` star-streak lightspeed `triggerWarp()`.
  - `AudioEngine.ts`: 100% Web Audio API generative ambient space pad + algorithmic stereo reverb + procedural SFX (`playNav`, `playClick`, `playAtomSelect`, `playChordSuccess`, `playWarning`, `playHologramHum`, `playWarp`).
  - `StoryEngine.ts`: Chapter/beat navigation, URL hash sync (`#02-1`), `←/→`, `Shift+←/→`, `Space`, `R`, `L`, `P`, `C`, `M`, `G` (reduced motion), `warpBefore: true` on Chapter `08`.
- **Molecular Viewer (`src/mol/`):**
  - `primitives.ts`: `CartoonRibbon` (Bishop parallel-transport frames, `faceToResIdx`, live `updateFromCA(caCoords, radiusScale?)`), `createStickAssembly`, `createFresnelSurface`, `createDashedLine`, `createAngleArc`, `createDihedralVisual`, `disposeObject` (note: chapters with `THREE.Line` or `THREE.Points` use a local `disposeDeep` helper!).
  - `Picking.ts`: `MolecularPicker` supports both residue mode (`bindProtein`) and custom individual atom picking (`setCustomAtomPicker`, used in Scenes `02` and `03`). `SpecimenPanel.setActionHandlers(onCenter, onClear)` lets `Extra` (MJL) reuse the RCSB panel buttons.
- **3B1B Math & Plots (`src/math3b1b/`):**
  - `MathOverlay.ts`: `mountFormula`, `mountInteractiveFormula`, `createMetricCounter(container, label, unit, accent?)`.
  - `PlotCanvas.ts`: `createPotentialPlot`, `createLeapFrogPlot`, `createTimeSeriesPlot`, `createDistributionPlot`.
- **Baked Real Datasets (`src/data/`, types in `src/data/types.ts`):**
  - Coordinates in **Å**; `3htb_crystal.json` `residues[].rmsf` in **Å**; `analysis_5ns.json` in GROMACS units (**nm**, **ns**).
  - `box_dodeca_b64.ts`: 10 226 water OW + 31 Na + 37 Cl quantized `Int16` (`scale = 0.01`).
  - `traj_5ns_b64.ts`: 84 keyframes × 367 atoms (`0..4.98 ns`), aligned to 3HTB crystal frame; exact H-bond atom indices: `Gln102 OE1 = 200`, `Ala99 O = 185`, `JZ4 OAB = 365`, `JZ4 H11 = 366`.
  - `mjl_closed_open.json`: 264 modeled residues (`5..268`, all non-null `caClosed`/`caOpen`), `lidRmsdA = 6.99 Å`, `keyAtoms.{triad, disulfides, his144, lid}`.
  - `surfaces_b64.ts`: PyMOL Connolly meshes (`htb3`, `mjlClosed`, `mjlOpen`) aligned to protein centroids.

---

## 4. Build, Test & Verification Commands

```bash
# Typecheck + build modular web + build standalone offline presentation.html (2.3 MB)
cd presentazione
npm run typecheck
npm run build:web
npm run build:single

# Live dev server
npm run dev

# Headless browser visual & console-error check on file:// (Chrome / Brave / Chromium)
brave-browser --headless=new --no-sandbox --enable-webgl \
  --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=1280,720 --virtual-time-budget=3000 \
  --screenshot=/tmp/check.png \
  "file://$(pwd)/dist-single/presentazione.html#04-0"
```

---

## 5. Known Technical Notes & Gotchas

1. **KaTeX `.woff2`-only bundling:** `src/main.ts` imports `'katex/dist/katex.min.css'` directly (NOT via `@import` in `style.css`) so `stripLegacyKatexFonts()` in `vite.config.ts` strips legacy `.woff`/`.ttf` before `vite:css` processes asset URLs, saving ~1.1 MB.
2. **Claude Code CLI (`claude-executor`) flag:** On machines with a hanging MCP plugin, pass `--strict-mcp-config` to `claude -p`.
3. **PyMOL re-baking:** If re-running `scripts/build_presentation_data.py`, invoke PyMOL with `PYTHONNOUSERSITE=1` (avoids NumPy 2.x conflict) and keep the identity `cmd.set_view(...)` before `.obj` surface export so surfaces don't shift by PyMOL's camera origin.
4. **Offline portability invariant:** Never introduce CDN `<script>`/`<link>` tags or `fetch()` calls — `presentazione/dist-single/presentazione.html` MUST stay 100% `file://`-compatible.

---

## 6. Archived Session Map (`.agent-sync/`)

- **Gemini (Antigravity CLI) main conversation:** `b5e26506-63e7-4e27-90be-37fc61d782a8`
  - `.agent-sync/gemini/b5e26506-63e7-4e27-90be-37fc61d782a8/transcript.jsonl` (compact)
  - `.agent-sync/gemini/b5e26506-63e7-4e27-90be-37fc61d782a8/transcript_full.jsonl` (full)
- **Claude Code sessions (`.agent-sync/claude/sessions/`):**
  - `b7e67093-3360-4e72-8151-ce4a36c64a4d.jsonl` — Milestone M6 (`ch06_equilibration.ts`, `ch07_production.ts`)
  - `4eae6e69-7448-4510-98ca-6a73f037618d.jsonl` — Milestone M7 (`ch08_analysis.ts`, `ch09_extra_mjl.ts`)
  - `4425eb51-fe29-412e-89fc-c0b362c08da4.jsonl` — Milestone M8 (KaTeX optimization, Reduced Motion, Lecture polish, README)
  - Earlier M0–M3 sessions (`392dcc59...`, `894af826...`, `8a2676cf...`, `ba048b0c...`, `bb08702e...`, `d011174c...`, `d9b40fd2...`, `e2c7236e...`)
