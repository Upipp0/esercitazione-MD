/**
 * Chapter 05 — Nucleo Energetico (Minimizzazione dell'Energia & PME):
 *   Beat 1: 3B1B 3D Potential Energy Landscape with live adaptive steepest-descent walker
 *   Beat 2: Real `SOL9509 – Lys48` clash simulator (em_clash.json): uniform pre-EM waters
 *           at 1.74 Å clash -> smoothly minimized to 2.86 Å with 10 glowing emerald H-bonds!
 *   Beat 3: 3B1B PME Real-Space vs Reciprocal-Space (FFT Grid) visual decomposition
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import type { EmAtomRef } from '../data/types';
import { createDashedLine, createStickAssembly, disposeObject } from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import { createMetricCounter, mountFormula } from '../math3b1b/MathOverlay';
type MetricCounterHandle = ReturnType<typeof createMetricCounter>;
import {
  createActionBtn,
  createBtnRow,
  createCallout,
  createSlider,
  createToggleBtn,
  pose,
} from './shared';
import type { SharedRig } from './shared';

// ----------------------------------------------------------------------------- Analytic 2D PES for Beat 1
function pesHeight(x: number, z: number): number {
  const r2 = (x * x + z * z) * 0.0045;
  const well1 = -7.2 * Math.exp(-((x - 4.2) ** 2 + (z - 2.6) ** 2) * 0.025);
  const well2 = -4.8 * Math.exp(-((x + 6.5) ** 2 + (z + 4.0) ** 2) * 0.022);
  const peak = 8.4 * Math.exp(-((x + 1.5) ** 2 + (z - 5.5) ** 2) * 0.032);
  const ripple = 0.65 * Math.sin(x * 0.32) * Math.cos(z * 0.32);
  return r2 * 4.2 + well1 + well2 + peak + ripple;
}

function pesGrad(x: number, z: number): [number, number] {
  const eps = 0.08;
  const gx = (pesHeight(x + eps, z) - pesHeight(x - eps, z)) / (2 * eps);
  const gz = (pesHeight(x, z + eps) - pesHeight(x, z - eps)) / (2 * eps);
  return [gx, gz];
}

export function createChapter05(rig: SharedRig): ChapterDef {
  const { emClash } = rig.data;

  // Beat 1: 3D PES steepest descent
  let pesGroup: THREE.Group | null = null;
  let walkerMesh: THREE.Mesh | null = null;
  let trailLine: THREE.Line | null = null;
  let walkerX = -2.2;
  let walkerZ = 6.4;
  let stepSize = 0.75;
  let stepTimer = 0;
  let walkerDone = false;
  let trailPts: THREE.Vector3[] = [];
  let fmaxMetric: MetricCounterHandle | null = null;

  // Beat 2: Real EM clash (Lys48 + 12 explicit waters)
  const EM_SCALE = 2.65;
  const nProt = emClash.proteinAtoms.elem.length;
  const nWatMol = emClash.waterResIds.length;
  const nWatAtoms = nWatMol * 3;
  const protWork = new Float32Array(nProt * 3);
  const watWork = new Float32Array(nWatAtoms * 3);
  const watElems: string[] = [];
  const watBonds: number[] = [];
  for (let w = 0; w < nWatMol; w++) {
    const o = w * 3;
    watElems.push('O', 'H', 'H');
    watBonds.push(o, o + 1, o, o + 2);
  }

  let clashGroup: THREE.Group | null = null;
  let protAsm: StickAssembly | null = null;
  let watAsm: StickAssembly | null = null;
  let clashOverlay: THREE.Group | null = null;
  let hbondOverlay: THREE.Group | null = null;
  let emT = 0;
  let emTarget = 0;
  let distMetric: MetricCounterHandle | null = null;
  let clashMetric: MetricCounterHandle | null = null;
  let emSliderRef: { setValue(v: number): void } | null = null;

  // Beat 3: PME 3D decomposition
  let pmeGroup: THREE.Group | null = null;
  let pmeGridGroup: THREE.Group | null = null;
  let pmeWaveMesh: THREE.Mesh | null = null;
  let pmeCutoffRing: THREE.Mesh | null = null;
  let pmeMode: 'pme' | 'cutoff' = 'pme';

  const clearScene = (ctx: AppContext): void => {
    for (const g of [pesGroup, clashGroup, pmeGroup]) {
      if (g) {
        g.removeFromParent();
        disposeObject(g);
      }
    }
    pesGroup = null;
    walkerMesh = null;
    trailLine = null;
    fmaxMetric = null;
    clashGroup = null;
    protAsm = null;
    watAsm = null;
    clashOverlay = null;
    hbondOverlay = null;
    distMetric = null;
    clashMetric = null;
    emSliderRef = null;
    pmeGroup = null;
    pmeGridGroup = null;
    pmeWaveMesh = null;
    pmeCutoffRing = null;
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
  };

  const getEmRefPos = (ref: EmAtomRef, out: THREE.Vector3): THREE.Vector3 => {
    const [kind, idx] = ref;
    const arr = kind === 'w' ? watWork : protWork;
    const o = idx * 3;
    return out.set(arr[o], arr[o + 1], arr[o + 2]);
  };

  const applyEmInterpolation = (t: number): void => {
    if (!protAsm || !watAsm || !clashOverlay || !hbondOverlay) return;
    const u = Math.max(0, Math.min(1, t));
    // Smooth ease in-out for physical relaxation feel
    const s = u * u * (3 - 2 * u);

    for (let i = 0; i < protWork.length; i++) {
      protWork[i] = (emClash.proteinAtoms.coordsPre[i] * (1 - s) + emClash.proteinAtoms.coordsPost[i] * s) * EM_SCALE;
    }
    for (let i = 0; i < watWork.length; i++) {
      watWork[i] = (emClash.watersPre[i] * (1 - s) + emClash.watersPost[i] * s) * EM_SCALE;
    }
    protAsm.updatePositions(protWork);
    watAsm.updatePositions(watWork);

    // Clear & rebuild live clash vector vs emerald H-bonds
    while (clashOverlay.children.length > 0) {
      const ch = clashOverlay.children[0];
      clashOverlay.remove(ch);
      disposeObject(ch);
    }
    while (hbondOverlay.children.length > 0) {
      const ch = hbondOverlay.children[0];
      hbondOverlay.remove(ch);
      disposeObject(ch);
    }

    const pLysO = new THREE.Vector3();
    const pWatO = new THREE.Vector3();
    getEmRefPos(['p', emClash.target.index], pLysO);
    getEmRefPos(['w', emClash.clashWater.index * 3], pWatO);
    const curDistA = pLysO.distanceTo(pWatO) / EM_SCALE;
    distMetric?.set(curDistA, 2);
    clashMetric?.set(Math.round(emClash.clashCountPre * Math.pow(1 - s, 1.8)), 0);

    if (s < 0.72) {
      const mid = pLysO.clone().add(pWatO).multiplyScalar(0.5);
      const clashSphere = new THREE.Mesh(
        new THREE.SphereGeometry(2.1 * (1 - s * 0.7), 18, 14),
        new THREE.MeshBasicMaterial({
          color: 0xec4647,
          transparent: true,
          opacity: 0.34 * (1 - s),
          depthWrite: false,
        }),
      );
      clashSphere.position.copy(mid);
      clashOverlay.add(clashSphere);

      const pushDir = pWatO.clone().sub(pLysO).normalize();
      const arrow = new THREE.ArrowHelper(pushDir, pWatO, 4.5 * (1 - s * 0.8), 0xec4647, 1.2, 0.75);
      clashOverlay.add(arrow);
      clashOverlay.add(createDashedLine(pLysO, pWatO, 0xec4647, 0.22, 0.5, 0.25));
    }

    // Post-EM emerald H-bond network fades in cleanly above s > 0.55
    if (s > 0.55) {
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      for (const hb of emClash.hbondsPost) {
        getEmRefPos(hb.h, a);
        getEmRefPos(hb.acceptor, b);
        hbondOverlay.add(
          createDashedLine(
            a,
            b,
            hb.isPrimary ? 0x00ffbb : 0x00b894,
            hb.isPrimary ? 0.22 : 0.13,
            0.48,
            0.34,
          ),
        );
      }
    }
  };

  return {
    id: '05',
    shortLabel: '05',
    title: 'Minimizzazione dell\'energia',
    stationName: 'Nucleo Energetico',
    mood: 'energy',
    unmount: (ctx) => {
      clearScene(ctx);
      rig.setStandard3htb(true);
    },
    update: (dt, elapsed) => {
      // Beat 1: adaptive steepest-descent steps down the 3D PES
      if (pesGroup && walkerMesh && trailLine && !walkerDone) {
        stepTimer += dt;
        if (stepTimer > 0.22) {
          stepTimer = 0;
          const [gx, gz] = pesGrad(walkerX, walkerZ);
          const gNorm = Math.hypot(gx, gz);
          if (gNorm < 0.08) {
            walkerDone = true;
            fmaxMetric?.set(740, 0);
          } else {
            const nx = walkerX - (gx / gNorm) * stepSize;
            const nz = walkerZ - (gz / gNorm) * stepSize;
            if (pesHeight(nx, nz) < pesHeight(walkerX, walkerZ)) {
              walkerX = nx;
              walkerZ = nz;
              stepSize = Math.min(1.6, stepSize * 1.18);
              trailPts.push(new THREE.Vector3(walkerX, pesHeight(walkerX, walkerZ) + 0.55, walkerZ));
              trailLine.geometry.setFromPoints(trailPts);
            } else {
              stepSize *= 0.5;
            }
            walkerMesh.position.set(walkerX, pesHeight(walkerX, walkerZ) + 0.85, walkerZ);
            fmaxMetric?.set(Math.max(740, Math.round(gNorm * 145000)), 0);
          }
        }
      }
      if (pesGroup) {
        pesGroup.rotation.y = Math.sin(elapsed * 0.22) * 0.28;
      }

      // Beat 2: smooth EM minimization interpolation
      if (clashGroup && Math.abs(emT - emTarget) > 0.002) {
        emT += (emTarget - emT) * Math.min(1, dt * 3.4);
        if (Math.abs(emT - emTarget) <= 0.004) emT = emTarget;
        applyEmInterpolation(emT);
        emSliderRef?.setValue(emT);
      }

      // Beat 3: animate PME reciprocal wave
      if (pmeWaveMesh && pmeGridGroup) {
        pmeGridGroup.visible = pmeMode === 'pme';
        pmeWaveMesh.visible = pmeMode === 'pme';
        if (pmeCutoffRing) pmeCutoffRing.visible = true;
        const pos = pmeWaveMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const y = 1.8 * Math.sin(x * 0.22 + elapsed * 1.9) * Math.cos(z * 0.22 - elapsed * 1.4);
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    },
    beats: [
      {
        id: 'discesa',
        title: 'Discesa più ripida (steepest descent)',
        subtitle: 'Nessun tempo né temperatura: scendiamo lungo il gradiente della forza',
        bodyHtml:
          '<p>Dopo la solvatazione possono restare contatti troppo stretti: la repulsione <em>r⁻¹²</em> produrrebbe forze ' +
          'enormi capaci di far esplodere l\'integratore al primo passo.</p>' +
          '<p>La minimizzazione sposta ogni atomo nella direzione della forza con passo adattivo <em>h<sub>n</sub></em> ' +
          '(<code>×1,2</code> se l\'energia scende, <code>×0,5</code> se risale) finché <code>F<sub>max</sub> &lt; 1000 kJ mol⁻¹ nm⁻¹</code>.</p>',
        presenterNote:
          'Sottolineare che la discesa più ripida raggiunge il minimo locale più vicino — non supera barriere termiche!',
        bombinaCmd: 'gmx grompp -f ../mdp/em.mdp -c solv_ions.gro -p topol.top -o em.tpr\ngmx mdrun -deffnm em -nt 2',
        camera: pose([0, 24, 42], [0, 0, 0], 44),
        onEnter: (ctx) => {
          clearScene(ctx);
          rig.setStandard3htb(false);

          pesGroup = new THREE.Group();
          const geo = new THREE.PlaneGeometry(34, 34, 56, 56);
          geo.rotateX(-Math.PI / 2);
          const pos = geo.getAttribute('position') as THREE.BufferAttribute;
          const colors = new Float32Array(pos.count * 3);
          const c = new THREE.Color();
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const y = pesHeight(x, z);
            pos.setY(i, y);
            const norm = Math.max(0, Math.min(1, (y + 7.5) / 16));
            c.setHSL(0.60 - norm * 0.56, 0.78, 0.34 + norm * 0.24);
            colors[i * 3] = c.r;
            colors[i * 3 + 1] = c.g;
            colors[i * 3 + 2] = c.b;
          }
          geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          geo.computeVertexNormals();

          const mesh = new THREE.Mesh(
            geo,
            new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.45,
              metalness: 0.15,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.88,
            }),
          );
          const wire = new THREE.Mesh(
            geo,
            new THREE.MeshBasicMaterial({ color: 0x8ef6ff, wireframe: true, transparent: true, opacity: 0.16 }),
          );
          wire.position.y = 0.05;
          pesGroup.add(mesh, wire);

          walkerMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.9, 20, 14),
            new THREE.MeshStandardMaterial({ color: 0x00ffbb, emissive: 0x00b894, emissiveIntensity: 0.8 }),
          );
          trailLine = new THREE.Line(
            new THREE.BufferGeometry(),
            new THREE.LineBasicMaterial({ color: 0xf2a600 }),
          );
          pesGroup.add(walkerMesh, trailLine);
          ctx.space.stageGroup.add(pesGroup);

          const resetWalker = (): void => {
            walkerX = -2.0;
            walkerZ = 6.2;
            stepSize = 0.75;
            stepTimer = 0;
            walkerDone = false;
            trailPts = [new THREE.Vector3(walkerX, pesHeight(walkerX, walkerZ) + 0.55, walkerZ)];
            trailLine?.geometry.setFromPoints(trailPts);
            walkerMesh?.position.set(walkerX, pesHeight(walkerX, walkerZ) + 0.85, walkerZ);
            fmaxMetric?.set(485000, 0);
          };

          mountFormula(
            ctx.hud.mathSlot,
            '\\mathbf{r}_{n+1} = \\mathbf{r}_n + \\dfrac{\\mathbf{F}_n}{\\max_j |\\mathbf{F}_j|}\\, h_n',
            { reveal: true, accent: '#f2a600', caption: 'Passo adattivo: ×1,2 se V scende, ×0,5 se V risale.' },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          fmaxMetric = createMetricCounter(strip, 'F_max', 'kJ/mol·nm', '#f47230');

          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row,
            'Rilancia discesa',
            () => {
              resetWalker();
              ctx.audio.playClick();
            },
            'accent',
          );
          resetWalker();
        },
        onExit: (ctx) => clearScene(ctx),
      },
      {
        id: 'clash',
        title: 'Dal vivo: clash SOL9509 – Lys48 (1,74 → 2,86 Å)',
        subtitle: 'Dati reali della nostra simulazione prima e dopo em.mdp',
        bodyHtml:
          '<p>Prima della minimizzazione, le 12 acque generate da <code>solvate</code> puntano tutte nella <strong>stessa ' +
          'orientazione</strong> e <code>SOL9509</code> schiaccia l\'ossigeno di <code>Lys48</code> a soli <strong>1,74 Å</strong> ' +
          '(71 contatti sterici).</p>' +
          '<p>Premi <strong>Esegui minimizzazione</strong> per vederle riorientarsi e formare una rete di <strong>10 legami ' +
          'a idrogeno</strong> (verde)!</p>',
        presenterNote:
          'Questa è l\'animazione 3D diretta della figura migliorata in 05: notare le acque tutte parallele a t=0 che si riorientano formando H-bond reali.',
        bombinaCmd: 'printf "Potential\\n" | gmx energy -f em.edr -o potential.xvg',
        camera: pose([6, 8, 33], [0, 0, 0], 42),
        onEnter: (ctx) => {
          clearScene(ctx);
          rig.setStandard3htb(false);
          emT = 0;
          emTarget = 0;

          clashGroup = new THREE.Group();
          protAsm = createStickAssembly(protWork, emClash.proteinAtoms.elem, emClash.proteinBonds, {
            carbonColor: 0x94a3b8,
            atomScale: 1.55,
            bondRadius: 0.22,
          });
          watAsm = createStickAssembly(watWork, watElems, watBonds, {
            carbonColor: 0x38bdf8,
            atomScale: 1.75,
            bondRadius: 0.24,
          });
          // Tint Lys48 carbons blue and clash water oxygen bright cyan/orange for instant clarity
          emClash.proteinAtoms.resId.forEach((rid, i) => {
            if (rid === 48 && emClash.proteinAtoms.elem[i] === 'C') {
              protAsm!.setAtomColor(i, new THREE.Color(0x257de0));
            }
          });
          watAsm.setAtomColor(emClash.clashWater.index * 3, new THREE.Color(0xf47230));
          watAsm.setAtomScale(emClash.clashWater.index * 3, 1.32);

          clashOverlay = new THREE.Group();
          hbondOverlay = new THREE.Group();
          clashGroup.add(protAsm.group, watAsm.group, clashOverlay, hbondOverlay);
          ctx.space.stageGroup.add(clashGroup);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          distMetric = createMetricCounter(strip, 'd(SOL–Lys48)', 'Å', '#f47230');
          clashMetric = createMetricCounter(strip, 'Clash < 2,4 Å', '', '#ec4647');

          emSliderRef = createSlider(
            ctx.hud.controlsSlot,
            'Avanzamento minimizzazione (EM)',
            0,
            1,
            0.01,
            0,
            (v) => (v < 0.05 ? 'Prima di EM (solv_ions.gro)' : v > 0.95 ? 'Dopo EM (em.gro · 10 H-bond)' : `${Math.round(v * 100)}%`),
            (v) => {
              emT = v;
              emTarget = v;
              applyEmInterpolation(v);
            },
          );

          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row,
            'Esegui minimizzazione (1,74 → 2,86 Å)',
            () => {
              emTarget = 1;
              ctx.audio.playChordSuccess();
            },
            'accent',
          );
          createActionBtn(row, 'Torna al clash iniziale', () => {
            emTarget = 0;
            ctx.audio.playWarning();
          });
          applyEmInterpolation(0);
        },
        onExit: (ctx) => clearScene(ctx),
      },
      {
        id: 'pme',
        title: 'Elettrostatica PME: spazio reale + spazio reciproco',
        subtitle: 'Perché non basta troncare Coulomb a 1,0 nm',
        bodyHtml:
          '<p>Le forze di Lennard-Jones decadono come <em>r⁻⁶</em> e possono essere troncate a <code>1,0 nm</code>. ' +
          'L\'interazione elettrostatica decresce però come <strong>1/r</strong>: un taglio brusco introduce artefatti.</p>' +
          '<p><strong>Particle Mesh Ewald (PME)</strong> separa il calcolo in una parte schermata a corto raggio ' +
          '(<strong>spazio reale</strong>, ciano) e un\'onda periodica liscia risolta su griglia FFT ' +
          '(<strong>spazio reciproco</strong>, viola) in tempo <code>O(N log N)</code>.</p>',
        presenterNote:
          'Collegare al passo 04: PME richiede carica netta zero (ecco perché abbiamo neutralizzato con Na+/Cl-).',
        camera: pose([0, 20, 44], [0, 0, 0], 44),
        onEnter: (ctx) => {
          clearScene(ctx);
          rig.setStandard3htb(false);
          pmeMode = 'pme';

          pmeGroup = new THREE.Group();

          // Central point charge + short-range real-space screened sphere (r_c = 1.0 nm)
          const charge = new THREE.Mesh(
            new THREE.SphereGeometry(1.5, 24, 18),
            new THREE.MeshStandardMaterial({ color: 0xf47230, emissive: 0xf47230, emissiveIntensity: 0.7 }),
          );
          const screenSphere = new THREE.Mesh(
            new THREE.SphereGeometry(8.2, 32, 22),
            new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.16,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          );
          pmeCutoffRing = new THREE.Mesh(
            new THREE.TorusGeometry(8.2, 0.18, 10, 64),
            new THREE.MeshBasicMaterial({ color: 0x5fe3ff }),
          );
          pmeCutoffRing.rotation.x = Math.PI / 2;
          pmeGroup.add(charge, screenSphere, pmeCutoffRing);

          // 3D FFT Reciprocal-space lattice + smooth periodic wave sheet
          pmeGridGroup = new THREE.Group();
          const gridHelper = new THREE.GridHelper(32, 16, 0xa78bfa, 0x3b2d68);
          gridHelper.position.y = -4.5;
          pmeGridGroup.add(gridHelper);

          const waveGeo = new THREE.PlaneGeometry(32, 32, 44, 44);
          waveGeo.rotateX(-Math.PI / 2);
          pmeWaveMesh = new THREE.Mesh(
            waveGeo,
            new THREE.MeshBasicMaterial({
              color: 0xa78bfa,
              wireframe: true,
              transparent: true,
              opacity: 0.42,
            }),
          );
          pmeWaveMesh.position.y = 4.2;
          pmeGroup.add(pmeGridGroup, pmeWaveMesh);
          ctx.space.stageGroup.add(pmeGroup);

          mountFormula(
            ctx.hud.mathSlot,
            'V_{\\text{Coul}} = \\underbrace{V_{\\text{reale}}(r < r_c)}_{\\text{schermato}} + \\underbrace{V_{\\text{recip}}(\\mathbf{k})}_{\\text{griglia FFT}} - V_{\\text{auto}}',
            { reveal: true, accent: '#a78bfa', caption: 'Costo O(N log N) · richiede sistema complessivamente neutro.' },
          );

          const info = createCallout(
            ctx.hud.controlsSlot,
            '<strong>Modalità PME attiva:</strong> somma esatta delle code 1/r tramite griglia di Fourier (spazio reciproco).',
            'ok',
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Confronta con cutoff netto (senza PME)',
            false,
            (cut) => {
              pmeMode = cut ? 'cutoff' : 'pme';
              if (cut) {
                ctx.audio.playWarning();
                (pmeCutoffRing!.material as THREE.MeshBasicMaterial).color.setHex(0xec4647);
                info.className = 'ctrl-callout tone-warn';
                info.innerHTML =
                  '<strong>Cutoff netto a 1,0 nm:</strong> discontinuità dell\'energia sul bordo, riscaldamento artificiale e dipoli d\'acqua distorti!';
              } else {
                ctx.audio.playChordSuccess();
                (pmeCutoffRing!.material as THREE.MeshBasicMaterial).color.setHex(0x5fe3ff);
                info.className = 'ctrl-callout tone-ok';
                info.innerHTML =
                  '<strong>Modalità PME attiva:</strong> contributo a lungo raggio continuo e accurato su tutta la griglia periodica.';
              }
            },
            'danger',
          );
        },
        onExit: (ctx) => clearScene(ctx),
      },
    ],
  };
}
