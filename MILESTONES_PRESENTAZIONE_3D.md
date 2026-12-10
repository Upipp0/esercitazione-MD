# Milestones — *Missione Bombina-IV* Interactive 3D Presentation

> **Reference specification:** [`PLAN_PRESENTAZIONE_3D.md`](PLAN_PRESENTAZIONE_3D.md)  
> **Target output:** A single self-contained `presentazione/dist-single/presentazione.html` file runnable locally by double-clicking on PC (zero server / zero internet), plus a modular `presentazione/dist/` build.  
> **Workflow:** Each milestone produces a working, visually testable build with clear acceptance checks before moving to the next.

---

## Overview Table

| Milestone | Focus | Key Deliverable |
|---|---|---|
| **M0** | Data-Baking Pipeline & Vite Project Scaffold | `scripts/build_presentation_data.py` + `presentazione/` Vite/TS/Three.js + single-file HTML build working |
| **M1** | Deep-Space Environment, Starship Bridge, Camera Rail & Audio | Procedural cosmos/nebula, arrow-key navigation, warp transition engine, Web Audio peaceful space music & SFX |
| **M2** | RCSB-Style Interactive 3D Molecular Viewer | GPU-instanced atoms/bonds, parallel-transport cartoon ribbon, Fresnel surfaces, 3D residue picking & 1D sequence bar |
| **M3** | 3Blue1Brown Math & Live Plotting Engine | Self-hosted KaTeX animated equation overlays + live interactive Canvas2D physics/energy curves |
| **M4** | Prologue + Scenes 00, 01, 02 (*Sala Topologia* Interactive Monitor) | Force-field explorer, 3HTB crystal cleaner & AltLoc morph, **interactive `topol.top` roll-down monitor + 1/2/3/4-atom picker** |
| **M5** | Scenes 03, 04 (*Stanza Olografica PBC*), 05 (*EM & PME*) | Ligand Forge (`at.num`/include traps), **circular holographic room with central projector PBC bay**, interactive EM clash + PME |
| **M6** | Scenes 06 (*NVT/NPT*), 07 (*Leap-Frog/HMR/Verlet*) + **Lightspeed Warp (`07→08`)** | Thermal/barostat chamber, interactive `Δt` stability lab & Verlet playground, **cinematic lightspeed star-streak jump** |
| **M7** | Scene 08 (*Live 5 ns Trajectory Observatory*) + **Extra (*MJL Dome*)** | Real 5 ns trajectory playback, Kabsch RMSD, RMSF putty, H-bond/hydrophobic inspector, **MJL closed↔open lid 3D morph** |
| **M8** | Polish, Presenter/Lecture Modes, Optimization & Single-File HTML Release | `< 4 MB` self-contained `presentazione.html` verified on `file://`, 60 FPS check, Presenter (`P`) & Lecture (`L`) modes |

---

## M0 — Data-Baking Pipeline & Single-File Build Scaffold

**Goal:** Convert all real molecular structures, trajectory frames, analysis curves, and surfaces from this repository into compact quantized assets, and verify that Vite builds both a fast dev server and a working standalone `presentazione.html`.

### Tasks
1. Create `scripts/build_presentation_data.py` (using local GROMACS / Python / PyMOL where needed) to bake all datasets into `presentazione/src/data/`:
   - `3htb_crystal.json`: clean protein coords, AltLoc A & B atoms (`Gln102` + others), crystal `HOH`/`PO4`/`BME`, secondary-structure helix/sheet/loop ranges, B-factors, mutation metadata (`L99A`, `M102Q`).
   - `jz4_full.json`: 10 crystal heavy atoms + 12 Open Babel H, covalent bonds, GAFF2 atom types, AM1-BCC partial charges, `topol.top` directive snippets (`[ atoms ]`, `[ bonds ]`, `[ angles ]`, `[ dihedrals ]`, `[ pairs ]`).
   - `em_clash.json`: pre-EM (`SOL9509` at `1.74 Å` from `Lys48:O`, uniform-oriented waters) and post-EM (`2.86 Å`, relaxed waters + real H-bonds) local neighborhood.
   - `box_dodeca.bin`: `Int16`-quantized water oxygen (`10,226`) + ion (`31 Na+`, `37 Cl−`) coordinates + triclinic/dodecahedral box vectors.
   - `traj_5ns.bin` + `traj_5ns_meta.json`: ~80 evenly spaced keyframes extracted from `reference/md_ref.xtc` (backbone + 27 pocket sidechains + `JZ4`, quantized to `Int16` at `0.01 Å`), plus raw-vs-PBC demo frame.
   - `analysis_5ns.json`: parsed `rmsd_backbone.xvg`, `rmsd_jz4.xvg`, `rmsf_residue.xvg`, `hbnum.xvg`, `hbdist.xvg`, `pocket.txt`, and 250 ps vs 5 ns summary numbers.
   - `mjl_closed_open.json`: core-aligned closed (`SW02`) and open relaxed (`SW03`) MJL coordinates, full `395 aa` precursor & `268 aa` mature sequences, lid helix (`83–97`), catalytic triad (`145/204/256`), disulfides, and His positions (`109, 144, 208, 218, 256`).
   - `surfaces/*.bin`: compact decimated low-poly surface meshes for 3HTB and MJL (closed & open).
2. Initialize `presentazione/` with Vite + TypeScript + Three.js + KaTeX + `vite-plugin-singlefile`.
3. Configure two build scripts in `package.json`:
   - `npm run dev` (live hot-reload development)
   - `npm run build:single` → emits **one self-contained `presentazione/dist-single/presentazione.html`** with all assets inlined (no external `fetch()` calls, 100% `file://`-compatible).
   - `npm run build:web` → emits modular `presentazione/dist/` for GitHub Pages.

### Acceptance Criteria
- `python3 scripts/build_presentation_data.py` runs cleanly with zero errors; total baked data < **2.5 MB raw**.
- Opening `presentazione/dist-single/presentazione.html` directly via `file://` in a browser renders a test Three.js canvas + KaTeX equation with zero console/CORS errors.

---

## M1 — Deep-Space Starship Environment, Camera Rail & Procedural Audio

**Goal:** Build the persistent cosmic laboratory shell, smooth spline navigation (`←` / `→`), and the floating deep-space ambient soundtrack + sci-fi SFX engine.

### Tasks
1. **`SpaceScene.ts`:**
   - Procedural GLSL deep-space sky dome (subtle indigo/teal cosmic nebula clouds, depth parallax starfield with gentle drift).
   - Sleek orbital research bridge architecture: curved observation frame, subtle holographic floor grid, ambient/key/rim lighting tuned for scientific clarity.
2. **`TransitionMgr.ts` & Navigation Controller (`main.ts`):**
   - Story-beat state machine (`chapterIndex`, `beatIndex`) with `←` / `→`, `Shift+←/→`, `Space`, `R`, `P`, `L`, `M`, URL hash sync (`#02-1`), and top mission-progress HUD bar.
   - Smooth Catmull-Rom camera spline flights between stations that gracefully pick up from any user-orbited camera pose.
3. **`AudioEngine.ts` (Web Audio API — zero MP3s):**
   - Peaceful floating deep-space ambient pad synthesizer (slowly evolving detuned warm chord voicings, low-pass sweep, algorithmic stereo reverb, sparse soft crystalline shimmer overtones).
   - Subtle station-aware harmonic coloration.
   - Procedural UI & scientific SFX palette (holo-click, directive roll-down, pentatonic atom-selection chimes, clash warning pulse, resolution chord, hologram emitter hum, lightspeed warp swell).
   - Top-HUD **Audio Pill** with independent `Musica` and `Effetti` mute/volume controls, cleanly unlocking on first user interaction.

### Acceptance Criteria
- Smooth 60 FPS deep-space scene with working `←` / `→` transitions across placeholder stations.
- Ambient space music sounds calm, warm, and non-intrusive; muting/adjusting `Musica` and `Effetti` works instantaneously with zero audio pops.

---

## M2 — RCSB-Style Interactive 3D Molecular Viewer

**Goal:** Build the reusable, high-performance Three.js molecular rendering & residue-selection engine used across all chapters.

### Tasks
1. **`MolViewer.ts`:**
   - **GPU-Instanced Atoms & Bonds:** single `InstancedMesh` for atomic spheres and single `InstancedMesh` for covalent cylinders (colorable per-atom by element, charge, mutation, or highlight).
   - **Cartoon Ribbon Builder:** Catmull-Rom backbone spline with Bishop parallel-transport frames generating smooth helix ribbons, flat beta arrows, and coil tubes — plus dynamic per-residue radius & color mapping for RMSF "putty" mode.
   - **Fresnel Translucent Surface:** loads pre-baked low-poly meshes with custom GLSL Fresnel shader (`transparency`, soft glowing rim, clean interior visibility).
   - **3D Measurements & Annotations:** dashed cylinders (H-bonds, hydrophobic contacts, clashes), 3D angle arcs, and 3D dihedral plane wedges + torsion arcs.
2. **`Picking.ts` & Specimen Inspector:**
   - Raycast selection on both cartoon ribbon segments and instanced atoms; hovering shows a compact tooltip, clicking isolates/highlights the whole residue, expands its sidechain sticks + 4.5 Å contacts, and opens the **RCSB-style Specimen Card**.
3. **`SequenceBar.ts`:**
   - Collapsible bottom 1D amino-acid sequence strip colored by secondary structure with badges for mutations/pocket/triad/lid; bidirectional sync with 3D clicking + smooth camera fly-to-residue.
4. Quick viewer toolbar (`Superficie`, `Cartoon`, `Catene laterali`, `Legami H`, `Contatti`, `Reset R`).

### Acceptance Criteria
- Loading `3HTB` renders at 60 FPS with crisp cartoon, translucent cavity surface, and orange `JZ4` inside.
- Clicking `Gln102` either in 3D or on the 1D sequence bar flies smoothly to the pocket, expands `Gln102` sticks, shows its H-bond to `JZ4`, and populates its Specimen Card.

---

## M3 — 3Blue1Brown Math & Live Plotting Engine

**Goal:** Build the synchronized mathematical overlay & interactive canvas plotting engine.

### Tasks
1. **`MathOverlay.ts`:**
   - Self-hosted KaTeX rendering with smooth beat-by-beat term reveals (`Write`-style opacity/clip transitions), glowing underbraces, and color-matched term tokens.
   - Hover/click event hooks on equation terms (`data-term="bond"`, `data-term="lj"`, etc.) that broadcast directly into the active 3D scene.
2. **`PlotCanvas.ts`:**
   - High-DPI crisp Canvas2D plotting engine with Manim-inspired smooth animations, gridlines, animated moving beads, and interactive scrubbers:
     - Harmonic spring $V(r)$ & angle $V(\theta)$ parabolas
     - Periodic cosine dihedral $V(\phi)$ curve
     - Lennard-Jones $r^{-12} - r^{-6}$ potential with live distance slider
     - Semilog Leap-Frog energy vs time stability plot (computed live in real time as user drags `Δt`!)
     - Maxwell–Boltzmann speed distribution + NVT/NPT time-series
     - Interactive RMSD, RMSF (clickable peaks synced to 3D!), and H-bond occupancy step plots.

### Acceptance Criteria
- Equations render crisp at any DPI offline (zero CDN fetches), hover-syncing smoothly with test 3D highlights and live curves at 60 FPS.

---

## M4 — Prologue + Scenes 00, 01, 02 (*Sala Topologia* Interactive Monitor)

**Goal:** Author the opening arc of the presentation, including the centerpiece interactive **`topol.top` Roll-Down Monitor & Multi-Atom Directive Builder**.

### Tasks
1. **Prologue (*Ponte di Osservazione*):** Orbital approach, rotating solvated 3HTB preview, mission question card, keyboard/audio guide.
2. **Scene 00 (*Campo di Forze*):** Bombina CPU/`AVX-512` briefing, 3B1B Newton cycle, interactive 5-term Force Field explorer coupled live to 3D `JZ4` bond stretching, angle bending, propyl dihedral rotation, LJ clash, and Coulomb dipole visuals.
3. **Scene 01 (*Scanner Cristallografico `3HTB`*):** Full rotatable 3HTB + RCSB sequence bar; translucent cavity reveal; **Crystal Cleaner** toggle (`HOH`/`PO4`/`BME`); **Live AltLoc A ↔ B morph** on `Gln102` + *"Dimentica AltLoc B"* micro-lab.
4. **Scene 02 (*Sala Topologia*):**
   - `pdb2gmx` animation materializing 1,314 hydrogens + `+6 e` halo + `.pdb` (Å) vs `.gro` (nm) scale comparison.
   - **Interactive `topol.top` Monitor & Atom-Selection Builder:**
     - Sci-fi terminal panel showing real `topol.top` directives (`#include`, `[ moleculetype ]`, `[ atoms ]`, `[ bonds ]`, `[ angles ]`, `[ dihedrals ]`, `[ pairs ]`, `[ molecules ]`) — clicking each header rolls down to expand that directive.
     - Active directive sets the required atom-click count on the rotating 3D molecule (`1` atom for `[ atoms ]`, `2` bonded atoms for `[ bonds ]`, `3` consecutive atoms for `[ angles ]`, `4` consecutive atoms for `[ dihedrals ]`, `1–4` pair for `[ pairs ]`).
     - Selecting atoms plays ascending pentatonic chimes, pulses valid bonded neighbors as hints, and upon completion draws the exact 3D geometric outline (spring, angle arc, dihedral planes + torsion arc, or 1–4 dashed line), highlights the matching directive row on the monitor, and plots the live 3B1B energy curve.
     - Includes a one-click *"Esempio rapido (`C12–C13–C14–C4`)"* preset button for smooth lecture pacing.

### Acceptance Criteria
- In Scene 02, clicking `[ dihedrals ]` on the monitor and then clicking any 4 consecutive atoms on the rotating 3D `JZ4` molecule clearly renders the 3D dihedral planes, torsion arc, live angle value, and matching directive entry.

---

## M5 — Scenes 03, 04 (*Stanza Olografica PBC*), 05 (*Minimizzazione & PME*)

**Goal:** Build the Ligand Forge, the centerpiece **Circular Holographic Containment Room**, and the interactive Energy Minimization & PME core.

### Tasks
1. **Scene 03 (*Fucina del Ligando `JZ4`*):** Crystal 10 heavy atoms → Open Babel +12 H → AM1-BCC electrostatic charge painting (`OAB −0.50`, `H11 +0.42`); interactive `topol.top` include-order toggle (`[ atomtypes ]` trap) + missing `at.num` `gmx hbond` failure demo.
2. **Scene 04 (*Baia di Contenimento Periodico — Stanza Olografica*):**
   - Build the **3D Circular Holographic Chamber** (subtle curved lab walls, recessed floor ring, central cylindrical holographic emitter pedestal with upward GLSL volumetric cyan projection beam, scanlines, and floating light motes + gentle hologram hum SFX).
   - Project all Scene 04 interactive demos floating inside the central hologram beam:
     - Smooth **Cube (`484 nm³`) ↔ Rhombic Dodecahedron (`342 nm³`)** morph with live `−29%` water savings gauge.
     - Seamless **3×3×3 Periodic Lattice** + interactive particle wraparound (exit right → enter left) + **Minimum Image Cutoff Sphere** on a boundary atom highlighting **complementary opposite-side atoms** + `-d` shrinkage crystal-artifact warning.
     - Solvation cloud (`10,226` semi-transparent TIP3P waters in 1 draw call) + `genion` ion swap (`31 Na+`, `37 Cl−`, `+6 → 0 e`).
3. **Scene 05 (*Nucleo Energetico — EM & PME*):**
   - 3B1B 3D Potential Energy Landscape with live steepest-descent walker.
   - Interactive **`SOL9509 – Lys48` clash simulator** (uniform unrelaxed water orientation at `1.74 Å` → click *Minimizza* → backs off to `2.86 Å`, rotates, and locks into an emerald H-bond network; `71 → 0` clashes).
   - 3B1B **PME Real vs Reciprocal Space FFT** interactive visual.

### Acceptance Criteria
- Orbiting 360° in Scene 04 clearly shows the hologram projected upward from the central pedestal inside the circular laboratory room at 60 FPS.
- Pressing *Minimizza* in Scene 05 smoothly transitions the waters from uniform orientation + red clash to relaxed H-bonded geometry with audio feedback.

---

## M6 — Scenes 06, 07 & Cinematic Lightspeed Jump (`07 → 08`)

**Goal:** Build Equilibration, Production/Performance interactive labs, and the movie-style **Lightspeed Hyperdrive Transition** into Analysis.

### Tasks
1. **Scene 06 (*Camera Termo-Barica — NVT / NPT*):**
   - Heavy-atom restraint springs holding 3HTB + JZ4 while surrounding water molecules thaw.
   - Interactive NVT Maxwell–Boltzmann distribution + `v-rescale` vs Berendsen fluctuation toggle (`300 K ± 3 K`).
   - Interactive NPT breathing cell (`c-rescale`, `1019 kg/m³`) + visual demo of `refcoord-scaling = com` vs omitted.
2. **Scene 07 (*Console Integratore & Prestazioni*):**
   - **Interactive 3B1B Leap-Frog Lab:** live staggered $x_k / v_{k+1/2}$ arches + vibrating `X–H` bond + `Δt` slider (`0.5 → 4.0 fs`) + `constraints = h-bonds` & `HMR (3×)` toggles showing real-time energy conservation vs exponential blowup!
   - **Live Verlet Neighbor List Simulator:** diffusing particles across $r_{\text{taglio}}$ and $r_{\text{lista}}$ with red buffer-entry arrows and interactive `nstlist` slider.
   - Bombina scaling holo-chart (`-nt 2` vs `-nt 32` & `-ntomp` trap).
3. **Lightspeed Warp Transition (`07 → 08`):**
   - Custom GPU **Star-Streak Hyperdrive Tunnel** stretching hundreds of stars into blazing cyan-white lines along the camera forward axis, dynamic FOV surge (`50° → 88° → 50°`), subtle camera shake, radial glow, live `0.00 → 5.00 ns (2 500 000 passi)` counter, and synchronized Web Audio hyperdrive swell & arrival chime (plus reverse-warp on `08 → 07`).

### Acceptance Criteria
- Dragging `Δt` past the limit in Scene 07 visibly blows up the semilog energy curve and triggers a warning pulse; enabling `h-bonds` + `HMR` stabilizes `Δt = 4 fs`.
- Pressing `→` at the end of Scene 07 launches a silky 60 FPS lightspeed star-streak sequence lasting ~2.5 s that lands seamlessly in Scene 08.

---

## M7 — Scene 08 (*Live 5 ns Observatory*) & Extra (*MJL Modelling Dome*)

**Goal:** Deliver the climactic live trajectory analysis and the independent MJL molecular modelling case study.

### Tasks
1. **Scene 08 (*Osservatorio Traiettoria — 5 ns*):**
   - **Live 5 ns Trajectory Playback** from `traj_5ns.bin` with play/pause/scrub timeline while keeping full 3D rotation and RCSB residue clicking active!
   - Toggle **Raw PBC vs `-pbc mol -center`** showing broken molecules & RMSD spike artifacts.
   - **Interactive RMSD:** 3B1B Kabsch superposition animation + live switch between `Backbone → JZ4` and `JZ4 → JZ4` alignment.
   - **Interactive RMSF 3D Putty:** dynamic ribbon radius & blue→orange spectrum bidirectionally linked to the clickable RMSF residue chart.
   - **H-Bond & Hydrophobic Contact Inspector:** live H-bond state indicator (`Gln102 OE1` / `Ala99 O`), 6 apolar pocket sidechains, **250 ps (38%) vs 5 ns (61%)** comparison toggle, and interactive drawer for the **4 Verification Questions**.
2. **Extra (*Cupola di Bio-Modellazione — MJL*):**
   - Distinct architectural shift into the Deep-Space Structural Modelling Dome, clearly marked as an independent real-world case study.
   - Interactive **`395 → 268 aa` Precursor Cropping** slice synced to MJL's sequence bar.
   - **Live Closed-Lid (`SW02/1LGY`) ↔ Open-Lid (`SW03/4TGL`) 3D Morph Slider:** swings lid helix `83–97` open by `6.7 Å` while updating `Ser145 Oγ` SASA (`0.6 Å²` → exposed cleft); clickable triad (`Ser145–Asp204–His256`) and 3 disulfides (`Cys29–267`, `Cys40–43`, `Cys234–243`).
   - Interactive cards for the **`His144` auto-protonation bug (`HIP` vs `HID`)**, `His256 HID` mechanism, `3 × 100 ns` apo + PLUMED steered template-bias control, and downstream Vina → 2D WT-MetaD → ORCA 6 QM/MM pipeline.

### Acceptance Criteria
- Scrubbing the 5 ns timeline in Scene 08 smoothly updates 3D protein/ligand coords, live H-bond dashed line, and the vertical cursor across RMSD and H-bond plots in lockstep.
- Dragging the MJL lid slider in Extra smoothly morphs the real 3D coordinates between `SW02` and `SW03` while allowing residue inspection of `Ser145`, `Asp204`, `His256`, `His144`, and the 3 disulfide bridges.

---

## M8 — Polish, Presenter/Lecture Modes, Optimization & Single-File HTML Release

**Goal:** Audit performance, lecture-hall usability, offline portability, and produce the final release `presentazione.html`.

### Tasks
1. **Presenter Mode (`P`) & Bombina Command Drawer (`C`):** concise Italian speaker cues and copyable GROMACS commands per chapter.
2. **Lecture-Hall High-Contrast Mode (`L`) & Reduced-Motion Toggle:** test readability at projector scaling (`1280×720` and `1920×1080`).
3. **Performance & Size Audit:**
   - Profile GPU draw calls, memory cleanup across chapter switches, and frame rate (target 60 FPS).
   - Build `presentazione/dist-single/presentazione.html` and verify opening it directly via `file://` with network disconnected (zero missing fonts, zero broken data fetches, zero console errors).
4. **End-to-End Walkthrough Verification:** visually test every beat from Prologue → `00` → `08` → `Extra` (both forward `→` and backward `←`, including the lightspeed jump and reverse jump).
5. Add a short launch section to `README.md` documenting how to open `presentazione.html` locally or rebuild it from source.

### Acceptance Criteria
- `presentazione/dist-single/presentazione.html` opens by direct double-click on PC with internet off, runs smoothly at ~60 FPS, keeps total file size compact (< ~4 MB), and passes full forward/backward arrow walkthrough across all 11 stations.
