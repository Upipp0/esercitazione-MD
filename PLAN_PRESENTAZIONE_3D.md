# Plan — Interactive 3D WebGL / Three.js Presentation: *Missione Bombina-IV*

> **Status:** Complete specification ready for milestone-by-milestone execution (see [`MILESTONES_PRESENTAZIONE_3D.md`](MILESTONES_PRESENTAZIONE_3D.md)).  
> **Primary Output:** A **single, self-contained `presentazione.html` file** that you can open directly from your local PC (`file://...`, double-click in Chrome/Firefox/Edge — zero server, zero internet, zero CORS issues), plus a standard modular `dist/` build ready for GitHub Pages if desired.  
> **Scope:** Interactive Three.js / WebGL storytelling presentation following the full MD tutorial (`guida/00`–`08`) with the molecular modelling case study (`guida/extra-modellazione-molecolare.md`) at the end.

---

## 1. Concept, Visual Direction & User Experience

### 1.1 Setting: Orbital Research Vessel *Bombina-IV*
The presentation takes place inside the **holographic biophysics research bridge of a deep-space laboratory ship** drifting peacefully through a deep-space cosmos:

- **Atmosphere & visual discipline:** Inspired by *Interstellar* + *3Blue1Brown* blackboard precision — **scientific legibility first, sci-fi wonder second**.
  - Deep obsidian space backdrop (`#050814`) with a slowly drifting procedural starfield, soft volumetric cosmic nebula clouds, and sleek architectural framing (panoramic deck viewport, subtle brushed-metal consoles, central holographic containment stage).
  - Clean translucent smoked-glass HUD cards (`backdrop-filter: blur`) anchored neatly to the sides so the central 3D molecular stage always stays unobstructed.
  - **Consistent semantic color palette** matching the Markdown tutorial (colorblind-safe):
    - Protein backbone / core: silver-slate `#c4c9d4`
    - Ligand `JZ4` (2-propylphenol) / closed lid: vibrant amber-orange `#f47230`
    - Mutated sites (`Ala99`, `Gln102`) / open lid / active selection: electric cobalt `#257de0`
    - Hydrogen bonds / catalytic triad / stable curves: emerald-aqua `#00b894`
    - Clashes / instability / warnings: crimson `#ec4647`
    - Disulfides / hydrophobic contacts / added hydrogens: warm gold `#f2a600`

### 1.2 Navigation, Transitions & Cinematic Lightspeed Jump
- **Controls:**
  - `→` / `←` (and on-screen prev/next buttons): move smoothly forward and backward through **story beats** (each tutorial chapter is broken into 2–5 progressive beats).
  - `Shift + →` / `Shift + ←` or top mission progress rail: jump directly between chapters (`Intro` → `00`–`08` → `Extra`).
  - `Space`: play / pause the active animation or MD trajectory.
  - `R`: smoothly return camera to the current beat's canonical framing after free 3D orbit/zoom.
  - `P`: toggle **Professor Presenter Mode** (speaker notes, Bombina command callouts, Q&A hints).
  - `L`: toggle **Lecture-Hall High-Contrast Mode** (larger KaTeX math & brighter contrast for classroom projectors).
  - `M`: quick-mute background ambient music (plus dedicated HUD controls for Music & SFX volumes).
- **Chapter transitions:**
  - Moving between chapters flies the camera smoothly along **Catmull-Rom 3D spline rails** from one laboratory station to the next inside the starship, with subtle hologram scan pulses and smooth specimen transitions.
  - Free-orbit safe: if you manually rotate/zoom a protein and then press `→` or `←`, the camera smoothly interpolates from wherever you left it.
- **Special Transition (`07 → 08`): Lightspeed Hyperdrive Jump!**
  - Advancing from **07 (Produzione — launching `gmx mdrun`)** to **08 (Analisi — 5 ns later)** triggers a **~2.5-second cinematic lightspeed jump**:
    - Stars dynamically stretch along the camera's velocity vector into blazing cyan-white hyperspace light streaks (custom GPU `InstancedMesh` / `ShaderMaterial` tunnel).
    - Camera FOV widens dramatically (`50° → 88° → 50°`) with subtle inertial micro-shake and luminous radial glow.
    - A crisp holographic time-dilation counter races through **`0.00 ns → 5.00 ns (2 500 000 passi)`**, accompanied by a rising Web Audio hyperdrive swell & exit chime, dropping smoothly out of warp straight into the *Osservatorio Traiettoria* (Scene 08).
    - Navigating backward (`08 → 07`) plays a snappy reverse-warp rewind.

### 1.3 Soundscape: Peaceful Floating Deep-Space Music & Sci-Fi SFX
All audio is **100% procedurally synthesized via the Web Audio API** (`AudioEngine.ts`) — zero multi-megabyte MP3 files, zero licensing issues, and seamless embedding inside the single `presentazione.html` file:

- **Peaceful Floating Deep-Space Ambient Music:**
  - Generative Brian Eno / *Interstellar*-inspired floating cosmic soundscape: warm, slow-evolving low-pass filtered chord pads (Dmaj9 / Asus2 / F#m7 harmonic voicings drifting over 20–30 s LFO cycles) routed through a lush algorithmic stereo reverb, accented by very soft, sparse crystalline harmonic shimmers.
  - Subtle station-aware harmonic tinting (serene cosmic pad on the bridge, gentle low harmonic resonance in the holographic containment chamber, warm atmospheric shift entering the Exo-Bio Modelling Dome).
  - Designed to stay calm, non-fatiguing, and unobtrusive underneath a professor's voice.
- **Interactive Scientific & UI Sound Effects:**
  - Soft holographic clicks on navigation and topology-monitor roll-downs.
  - Ascending pentatonic crystalline tones as you select atoms `1 → 2 → 3 → 4` to build a bond, angle, or dihedral in *Sala Topologia* (plus a warm harmonic chord upon completing a valid directive!).
  - Hologram emitter hum when entering *Baia di Contenimento Periodico*.
  - Low tension warning pulse on steric clashes / $\Delta t$ blowups, resolving into a clean harmonic chime when minimization converges.
  - Full **Lightspeed Warp Swell + Arrival Resonance** between Scene 07 and Scene 08.
- **HUD Audio Controls:** Clean top-bar control with independent sliders/mutes for **Musica** and **Effetti** (gracefully initializes on first click/keypress to comply with browser autoplay policies).

---

## 2. Interactive Molecular Viewer (RCSB / Mol\*-Style in Pure Three.js)

Every protein or complex is a **live, rotatable, selectable 3D model**:

- **GPU-Instanced Representations:**
  - Smooth **Cartoon Ribbon** (Catmull-Rom spline with Bishop parallel-transport frames for α-helices, β-strands, and loops; supports dynamic RMSF "putty" radius & spectrum coloring in Scene 08).
  - **Ball-and-Stick / Licorice** rendered with shared `THREE.InstancedMesh` buffers (1 draw call for spheres, 1 draw call for bonds).
  - **Translucent Molecular Surfaces** pre-baked offline as lightweight smoothed meshes and rendered with a custom GLSL **Fresnel rim-lighting shader**.
  - **Dynamic Interactions:** dashed 3D cylinders for H-bonds, hydrophobic contacts, steric clashes, and disulfide bridges.
- **RCSB-Style Picking & Interactive Sequence Strip:**
  - Click or hover any residue or atom directly in 3D → glows with selection rim, pops open its full sidechain sticks + local 4.5 Å contacts, and displays an **RCSB-style Specimen Card** (`GLN 102 · Catena A`, class, B-factor, RMSF, tutorial role).
  - Collapsible **1D Sequence Bar** along the bottom (bidirectional sync: click any letter in the sequence → camera flies to that amino acid and highlights its neighborhood).
  - Compact viewer toolbar (`Superficie`, `Cartoon`, `Catene laterali`, `Legami H`, `Contatti`, `Acqua/Ioni`, `Reset R`).

---

## 3. 3Blue1Brown-Style Mathematical Animation Engine

- Self-hosted **KaTeX** equations (zero external CDN needed) paired with a custom Manim-inspired animation controller (`Write`, color-coded term highlights, glowing underbraces, smooth numerical counters) and crisp **Canvas2D/SVG live curves**.
- **Formula ↔ 3D Live Coupling:** Hovering or stepping through a term in any equation lights up and animates its exact physical counterpart in 3D:
  - Force-field bond, angle, dihedral, Lennard-Jones, and Coulomb terms synced to live 3D molecular deformations + live potential energy graphs.
  - Interactive LJ $r^{-12}$ clash slider (`3.5 Å → 1.74 Å`, `×4096` repulsion flash).
  - Animated PME real-space Gaussian vs reciprocal-space 3D Fourier grid decomposition.
  - Live Leap-Frog staggered arches ($x_k$, $v_{k+1/2}$) synced to a vibrating `X–H` bond and semilog energy-stability plot (`Δt` slider + `h-bonds` & `HMR` toggles).
  - Live 3D Kabsch alignment proof for RMSD + time-averaged fluctuation proof for RMSF.

---

## 4. Detailed Chapter-by-Chapter Storyboard

Follows the exact tutorial sequence (`00` → `08`), ending with the **Extra (MJL Molecular Modelling)** chapter.

### Prologue — *Ponte di Osservazione: Bombina-IV* (`README.md`)
- Orbital approach over deep space; rotating preview of solvated 3HTB inside its rhombic dodecahedron; mission briefing (*«L'ossidrile di JZ4 trova davvero la Gln102?»*); keyboard & audio onboarding.

### 00 — *Banco di Calibrazione del Campo di Forze* (`00-prima-di-iniziare.md`)
- Bombina hardware briefing (`16 core / AVX-512 / no GPU`, why `-nt 2`).
- 3B1B Newton cycle ($\mathbf{F}_i = -\nabla_i V \to \mathbf{v}_i \to \mathbf{r}_i$).
- Interactive 5-term **Force Field Explorer** where clicking/stepping each colored term animates the live 3D physics + potential curve on `JZ4`.

### 01 — *Scanner Cristallografico (`3HTB`)* (`01-la-struttura-di-partenza.md`)
- Full rotatable 3HTB with RCSB sequence bar & clickable amino acids.
- Translucent Fresnel surface revealing the buried hydrophobic cavity (`Ala99`, `Gln102`, `JZ4`).
- **Interactive Crystal Cleaner:** toggle removal of 220 `HOH`, `PO4`, `BME`.
- **Live AltLoc A ↔ B morph** on `Gln102` + *"Rompi la simulazione: dimentica AltLoc B"* error preview.

### 02 — *Sala Topologia (`pdb2gmx`)* (`02-la-topologia-della-proteina.md`)
- Materialization of **1,314 hydrogens** onto 3HTB + `+6 e` net-charge glow + `amber99sb-ildn` + `tip3p` pairing rule.
- **Interactive `topol.top` Roll-Down Monitor & Multi-Atom Directive Builder (Featured Centerpiece!):**
  - Mounted beside the rotating 3D molecule (`JZ4` or protein fragment) is an interactive sci-fi **Topology Monitor** showing the real sections of `topol.top`.
  - Clicking a directive smoothly **rolls down / expands** that section on the monitor and switches the 3D molecule into **interactive atom-picking mode** matching that directive:
    - **`[ atoms ]` (click 1 atom):** highlights the atom in 3D and illuminates its exact `nr`, `type`, `charge`, `mass` line on the monitor.
    - **`[ bonds ]` (click 2 bonded atoms):** highlights the bond as a pulsing orange harmonic spring, displays the exact `[ bonds ]` row (`ai aj funct 1`), and animates the 3B1B harmonic parabola $\tfrac{1}{2}k_b(r-r_0)^2$.
    - **`[ angles ]` (click 3 consecutive atoms):** draws the glowing 3D angle arc with live angle measurement in degrees, highlights the `[ angles ]` entry, and plots $\tfrac{1}{2}k_\theta(\theta-\theta_0)^2$.
    - **`[ dihedrals ]` (click 4 consecutive atoms):** renders the two semi-transparent dihedral planes, central rotation axis, and sweeping 3D torsion arc $\phi$, highlights the `[ dihedrals ]` row, and plots $\tfrac{k_\phi}{2}[1+\cos(n\phi-\delta)]$ while letting you rotate the torsion!
    - **`[ pairs ]` (click 2 atoms at 1–4 distance, or 4 in a chain):** draws the emerald dashed 1–4 scaled non-bonded interaction and explains `nrexcl 3`.
    - **`[ system ]` & `[ molecules ]` / `posre.itp`:** expands the full system inventory & heavy-atom spring preview.
  - **Smart Lecture UX:** after clicking the first atom, valid covalently connected next atoms gently pulse as guides, AND a one-click *"Esempio rapido (`C12–C13–C14–C4`)"* button auto-selects the canonical propyl chain for fast classroom presentation!
- Visual `.pdb` (Å) vs `.gro` (nm, factor 10×) scale comparison.

### 03 — *Fucina del Ligando (`JZ4`)* (`03-inserire-il-ligando.md`)
- 10 heavy crystal atoms → Open Babel spawns 12 glowing hydrogens → AM1-BCC electrostatic wave paints `OAB (−0.50)` & `H11 (+0.42)`.
- **Interactive `topol.top` Include-Order Console:** toggle `[ atomtypes ]` above vs below `[ moleculetype ]` (`Atomtype c3 not found`) and toggle missing `at.num` to demonstrate the silent `gmx hbond` blindness trap (`0 acceptors / 0 donors`).

### 04 — *Baia di Contenimento Periodico — Stanza Olografica* (`04-scatola-acqua-ioni.md`)
- **Full 3D Holographic Chamber Environment (Featured Centerpiece!):**
  - The camera glides into the center of a sleek circular starship containment room featuring recessed floor grids, subtle bulkhead lighting, and a **central circular holographic emitter pedestal**.
  - A soft upward **volumetric cyan light beam** (custom GLSL scanline + floating light-motes shader) projects the entire PBC simulation floating in mid-air above the emitter table so you can walk/orbit 360° around the hologram!
- **Holographic Interactive Demos:**
  1. **Cube → Rhombic Dodecahedron Morph:** smoothly transforms the projected box (`484 → 342 nm³`), showing live water count drop by **−29%** (`~4,500` fewer waters).
  2. **Connected 3×3×3 Periodic Lattice & Minimum Image Sandbox:** drag a glowing particle out one face and watch it re-enter from the opposite face; activate the **Cutoff Sphere** on a boundary atom to illuminate the **complementary opposite-side atoms** inside the wrapped interaction cap; shrink `-d` below `1.0 nm` to trigger the self-interaction crystal warning!
  3. **Solvation & Ionization Hologram:** translucent water cloud (`10,226` TIP3P waters) fills the dodecahedron around the crisp opaque protein, then `genion` flashes 68 water molecules into `31 Na+` (violet) and `37 Cl−` (emerald), watching net charge drop `+6 → 0 e`.

### 05 — *Nucleo Energetico (EM & PME)* (`05-minimizzazione.md`)
- 3B1B **3D Potential Energy Surface** with live steepest-descent walker showing adaptive step $h_n$ until $F_{\max} < 1000$.
- **Interactive `SOL9509 – Lys48` Clash Simulator:** starts with uniformly oriented unrelaxed waters and the `1.74 Å` clash (crimson pulsing force vector); clicking **Minimizza** smoothly runs the real transition to `2.86 Å`, rotating waters into a glowing emerald **hydrogen-bond network** (`71 → 0` clashes).
- 3B1B **PME Real vs Reciprocal Space FFT** visual decomposition.

### 06 — *Camera Termo-Barica (NVT / NPT)* (`06-equilibratura.md`)
- Glowing positional restraint tethers (`1000 kJ mol⁻¹ nm⁻²`) holding 3HTB + JZ4 while water molecules come alive around them.
- **NVT:** Maxwell–Boltzmann speed histogram + live toggle comparing `v-rescale` (true canonical ±3 K fluctuations) vs Berendsen (artificially suppressed width).
- **NPT:** gentle box breathing under `c-rescale` (`1019 kg/m³` vs `997 kg/m³` pure water) + visual demo of `refcoord-scaling = com`.

### 07 — *Console Integratore & Prestazioni* (`07-produzione-e-prestazioni.md`)
- **Interactive 3B1B Leap-Frog & Stability Lab:** drag `Δt` (`0.5 → 4.0 fs`), toggle `constraints = h-bonds` and `HMR (3×)` while watching the `X–H` bond vibrate and total energy hold constant or explode exponentially!
- **Live Verlet Neighbor List Simulator:** diffusing particles with $r_{\text{taglio}}$, $r_{\text{lista}}$, red-highlighted buffer entries, and interactive `nstlist` slider.
- Bombina **Thread Scaling Holo-Chart** (`-nt 2` vs `-nt 32` hyper-threading efficiency + `-ntomp` trap warning).

### ⚡ *Transizione Iperspazio (`07 → 08`): Salto a Velocità della Luce*
- 2.5 s cinematic warp-speed star-streak tunnel accelerating through **2 500 000 MD timesteps (`0 → 5.00 ns`)** with Web Audio hyperdrive swell, emerging smoothly into the Trajectory Observatory.

### 08 — *Osservatorio Traiettoria (5 ns)* (`08-analisi.md`)
- **Live Interactive 5 ns Trajectory Player** (real `reference/md_ref.xtc` keyframes, rotatable & residue-clickable while playing or scrubbing!).
- Toggle **Raw PBC vs `-pbc mol -center`** (shows broken molecules snapping whole and eliminating RMSD artifacts).
- **Interactive RMSD:** animated 3D Kabsch superposition + live switch between **`Backbone → JZ4`** (pose stability) and **`JZ4 → JZ4`** (internal distortion).
- **Interactive RMSF 3D Putty:** ribbon thickness & blue→orange spectrum synced bidirectionally with the residue RMSF plot (click `Arg76`, `Asn163`, or any pocket residue to fly straight to it).
- **H-Bond & Hydrophobic Contact Inspector:** live H-bond indicator (`Gln102 OE1` / `Ala99 O`) + 6 locked hydrophobic sidechains + **250 ps (38%) vs 5 ns (61%)** sampling toggle + interactive **4 Verification Questions** drawer.

### Extra — *Cupola di Bio-Modellazione: Lipasi di Mucor javanicus (MJL)* (`extra-modellazione-molecolare.md`)
- Cinematic shift into the Deep-Space Structural Modelling Dome for the independent real-world modelling case study:
  1. **Sequence & Domain Cropping (`395 → 268 aa`):** interactive slice of `mjl_precursor.fasta` removing the floppy 1–127 signal/propeptide tail, synced with MJL's interactive sequence ribbon.
  2. **Closed-Lid (`SW02/1LGY`) ↔ Open-Lid (`SW03/4TGL`) Live 3D Morph Slider:** smoothly swings lid helix `83–97` open by `6.7 Å`, showing `Ser145 Oγ` go from buried (`SASA ~0.6 Å²`) to an open catalytic cleft; clickable catalytic triad (`Ser145–Asp204–His256`) and 3 conserved disulfide bridges (`Cys29–267`, `Cys40–43`, `Cys234–243`).
  3. **Chemical Preparation Trap:** visual comparison of `His144` auto-protonation bug (`HIP` vs `HID`) and catalytic `His256 HID` H-bond geometry.
  4. **Validation & Template-Bias Control:** interactive summary of `3 × 100 ns` apo MD + PLUMED steered lid-opening from `1LGY` converging to the same partial-open equilibrium, leading into Vina docking → 2D WT-MetaD → ORCA 6 QM/MM.

---

## 5. Optimized Single-File Local Delivery & File-Size Architecture

### 5.1 Dual Output Strategy (Local Single HTML + Optional Web Folder)
Because browsers restrict `fetch()` on local `file://` URLs due to CORS, the build system (`Vite + TypeScript + vite-plugin-singlefile`) produces:

1. **`presentazione/dist-single/presentazione.html`** *(Primary local presentation artifact)*:
   - **One single self-contained HTML file** containing all JS, CSS, GLSL shaders, Web Audio engine, KaTeX fonts, and Base64-encoded binary/JSON scientific datasets.
   - **Double-click to open directly on your PC** in Chrome, Firefox, or Edge — **works 100% offline with zero terminal commands, zero local server, and zero internet**.
2. **`presentazione/dist/`** *(Optional modular static folder)*:
   - Identical app with separate cached chunks for instant deployment on GitHub Pages.

### 5.2 Offline Asset-Baking Pipeline (`scripts/build_presentation_data.py`)
To keep the single `presentazione.html` file lightweight (**target ~2.5–3.5 MB uncompressed, instant startup < 1 s**):

- **`Int16` Quantized Coordinates (`0.01 Å` precision):**
  - 80 keyframes from `reference/md_ref.xtc` (Cα backbone + 27 binding-pocket sidechains + `JZ4`, smoothly interpolated client-side to 60 FPS) ≈ **~190 KB raw** (`~65 KB` compressed) instead of 4.9 MB!
  - `box_dodeca.bin` (10,226 water oxygens + 68 ions) quantized to `Int16` ≈ **~62 KB**.
- **Pre-Baked Decimated Cavity Surfaces:**
  - 3HTB surface + MJL closed/open surfaces decimated to ~5,000–7,000 triangles each (`Uint16` quantized vertices + indices) ≈ **~50–70 KB** each.
- **Zero External Textures / MP3s:**
  - Deep-space cosmos, nebula, hologram room projector beam, star-streak lightspeed tunnel, AND floating deep-space ambient music + sci-fi SFX are **100% procedural (GLSL + Web Audio API)** — adding < 20 KB total!
- **Runtime 60 FPS Discipline:**
  - Single-draw-call `InstancedMesh` for atoms, bonds, waters, and warp stars.
  - Adaptive DPR cap (`<= 2`) + automatic low-power fallback + `L` Lecture-Hall high-contrast toggle.
  - Proper GPU buffer pooling & disposal when switching chapters.

---

## 6. Next Step: Milestone Execution

The full engineering breakdown into 9 verifiable, incremental milestones (**M0 → M8**) is documented in [`MILESTONES_PRESENTAZIONE_3D.md`](MILESTONES_PRESENTAZIONE_3D.md).
