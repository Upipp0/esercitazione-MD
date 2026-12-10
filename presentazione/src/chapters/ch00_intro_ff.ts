/**
 * Prologue (Ponte di Osservazione) + Chapter 00 (Banco di Calibrazione del Campo di Forze).
 * Includes the live 3D JZ4 force-field mechanical simulator synced with the 3B1B equation
 * and potential-energy curves.
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import {
  createAngleArc,
  createDashedLine,
  createDihedralVisual,
  createStickAssembly,
  disposeObject,
} from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import { mountFormula, mountInteractiveFormula } from '../math3b1b/MathOverlay';
import type { FormulaTerm, InteractiveFormulaHandle } from '../math3b1b/MathOverlay';
import { createPotentialPlot, POTENTIAL_COLORS } from '../math3b1b/PlotCanvas';
import type { PotentialKind, PotentialPlotHandle } from '../math3b1b/PlotCanvas';
import { createCallout, createSlider, nearPoint, pose } from './shared';
import type { SharedRig } from './shared';

export function createIntroChapter(rig: SharedRig): ChapterDef {
  return {
    id: 'intro',
    shortLabel: 'Intro',
    title: 'Briefing di missione',
    stationName: 'Ponte di Osservazione',
    mood: 'bridge',
    mount: () => {
      rig.setStandard3htb(true, { showPanel: true, showSeq: true });
      rig.viewer.setSurfaceVisible(true);
      rig.viewer.setCartoonVisible(true);
      rig.viewer.setPocketVisible(false);
      rig.viewer.setInteractionsVisible(true, false);
    },
    beats: [
      {
        id: 'benvenuto',
        title: 'Benvenuti a bordo della Bombina-IV',
        subtitle: 'Dinamica molecolare del lisozima T4 L99A/M102Q + 2-propilfenolo (JZ4)',
        bodyHtml:
          '<p>Davanti a voi fluttua il <strong>lisozima T4</strong> (PDB <code>3HTB</code>, 163 amminoacidi): ' +
          'due mutazioni ingegnerizzate — <strong>Ala99</strong> e <strong>Gln102</strong> (blu) — scavano una ' +
          'cavità idrofobica con un solo gruppo polare, occupata dal ligando <strong>JZ4</strong> (arancione).</p>' +
          '<p><strong>Domanda della missione:</strong> durante la dinamica in acqua, l\'ossidrile del ligando trova ' +
          'davvero la <code>Gln102</code> e vi mantiene un legame a idrogeno?</p>',
        presenterNote:
          'Introdurre il contesto: 33 382 atomi totali (solo l\'8% è proteina + ligando), simulabili in un pomeriggio su CPU. Alla fine del percorso (sezione Extra) vedremo anche come costruire un modello proteico 3D dalla sola sequenza.',
        camera: pose([0, 10, 74]),
        onEnter: (ctx) => {
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>33 382 atomi totali</strong> · 2 636 proteina + ligando · 10 226 acque TIP3P · 0,15 M NaCl',
            'info',
          );
        },
        onExit: (ctx) => {
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
      {
        id: 'comandi',
        title: 'Esplorazione libera e controlli di bordo',
        subtitle: 'Ogni molecola è interattiva in tempo reale',
        bodyHtml:
          '<ul>' +
          '<li><code>←</code> / <code>→</code> avanza o torna indietro nella storia (<code>Shift</code> salta stazione)</li>' +
          '<li><strong>Trascina</strong> per ruotare in 3D, <strong>rotella</strong> per zoom, <code>R</code> ripristina la vista</li>' +
          '<li><strong>Clicca qualsiasi amminoacido</strong> in 3D o nella barra in basso per ispezionarlo (stile RCSB)</li>' +
          '<li><code>L</code> modalità aula · <code>P</code> pannello aiuto · <code>C</code> comandi Bombina · <code>M</code> musica</li>' +
          '</ul>',
        presenterNote:
          'Invitare gli studenti a cliccare Gln102 o JZ4 nella barra sequenza in basso per testare subito lo zoom automatico.',
        camera: pose(nearPoint(rig.pocketTarget, 22, 12, 34), rig.pocketTarget, 42),
        onEnter: (ctx) => {
          createCallout(
            ctx.hud.controlsSlot,
            'Suggerimento: clicca <code>Q102</code> o <code>JZ4</code> nella sequenza in basso per volare nella tasca.',
            'ok',
          );
        },
        onExit: (ctx) => {
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
    ],
  };
}

// ----------------------------------------------------------------------------- Chapter 00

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

export function createChapter00(rig: SharedRig): ChapterDef {
  const { jz4 } = rig.data;
  const SCALE = 3.2; // scale standalone JZ4 cleanly onto the pedestal

  // Build lookup of JZ4 atom indices by name
  const idxByName = new Map<string, number>();
  jz4.atoms.forEach((a, idx) => idxByName.set(a.name, idx));
  const iC12 = idxByName.get('C12') ?? 6;
  const iC13 = idxByName.get('C13') ?? 7;
  const iC14 = idxByName.get('C14') ?? 8;
  const iC4 = idxByName.get('C4') ?? 0;
  const iOAB = idxByName.get('OAB') ?? 9;
  const iH11 = idxByName.get('H11') ?? 21;

  // Atoms moving with C13-C14-C4 tail vs C14-C4 end
  const tail13 = new Set<number>();
  const tail14 = new Set<number>();
  for (const name of ['C13', 'H7', 'H8', 'C14', 'H9', 'H10', 'C4', 'H', 'H1', 'H2']) {
    const id = idxByName.get(name);
    if (id !== undefined) tail13.add(id);
  }
  for (const name of ['C14', 'H9', 'H10', 'C4', 'H', 'H1', 'H2']) {
    const id = idxByName.get(name);
    if (id !== undefined) tail14.add(id);
  }
  const endC4 = new Set<number>();
  for (const name of ['C4', 'H', 'H1', 'H2']) {
    const id = idxByName.get(name);
    if (id !== undefined) endC4.add(id);
  }

  const baseCoords = new Float32Array(jz4.atoms.length * 3);
  const workCoords = new Float32Array(jz4.atoms.length * 3);
  const elems = jz4.atoms.map((a) => a.elem);
  const flatBonds: number[] = [];
  for (const b of jz4.bonds) flatBonds.push(b.a[0], b.a[1]);
  jz4.atoms.forEach((a, i) => {
    baseCoords[i * 3] = a.local[0] * SCALE;
    baseCoords[i * 3 + 1] = a.local[1] * SCALE;
    baseCoords[i * 3 + 2] = a.local[2] * SCALE;
  });

  let ffGroup: THREE.Group | null = null;
  let sticks: StickAssembly | null = null;
  let overlayGroup: THREE.Group | null = null;
  let probeSphere: THREE.Mesh | null = null;
  let forceArrow: THREE.ArrowHelper | null = null;

  let formulaHandle: InteractiveFormulaHandle | null = null;
  let potPlot: PotentialPlotHandle | null = null;
  let activeKind: PotentialKind = 'bond';
  let ljDistA = 3.1; // interactive LJ slider in Å
  let paused = false;
  let animPhase = 0;

  const baseVec = (i: number): THREE.Vector3 =>
    new THREE.Vector3(baseCoords[i * 3], baseCoords[i * 3 + 1], baseCoords[i * 3 + 2]);
  const workVec = (i: number): THREE.Vector3 =>
    new THREE.Vector3(workCoords[i * 3], workCoords[i * 3 + 1], workCoords[i * 3 + 2]);

  const disposeFFDemo = (): void => {
    formulaHandle?.dispose();
    formulaHandle = null;
    potPlot?.dispose();
    potPlot = null;
    if (ffGroup) {
      ffGroup.removeFromParent();
      disposeObject(ffGroup);
      ffGroup = null;
      sticks = null;
      overlayGroup = null;
      probeSphere = null;
      forceArrow = null;
    }
  };

  const recolorForTerm = (kind: PotentialKind): void => {
    if (!sticks) return;
    const cDefault = new THREE.Color(0xc4c9d4);
    const cH = new THREE.Color(0xe2e8f0);
    const cO = new THREE.Color(0xec4647);
    const cHi = new THREE.Color(POTENTIAL_COLORS[kind]);
    jz4.atoms.forEach((a, i) => {
      if (kind === 'coulomb') {
        if (a.charge < -0.15) sticks!.setAtomColor(i, new THREE.Color(0xec4647));
        else if (a.charge > 0.15) sticks!.setAtomColor(i, new THREE.Color(0x38bdf8));
        else sticks!.setAtomColor(i, new THREE.Color(0x64748b));
      } else {
        const col = a.elem === 'O' ? cO : a.elem === 'H' ? cH : cDefault;
        sticks!.setAtomColor(i, col);
      }
      sticks!.setAtomScale(i, 1.0);
    });
    if (kind === 'bond') {
      for (const i of [iC12, iC13]) {
        sticks.setAtomColor(i, cHi);
        sticks.setAtomScale(i, 1.35);
      }
    } else if (kind === 'angle') {
      for (const i of [iC12, iC13, iC14]) {
        sticks.setAtomColor(i, cHi);
        sticks.setAtomScale(i, 1.3);
      }
    } else if (kind === 'dihedral') {
      for (const i of [iC12, iC13, iC14, iC4]) {
        sticks.setAtomColor(i, cHi);
        sticks.setAtomScale(i, 1.3);
      }
    } else if (kind === 'lj' || kind === 'coulomb') {
      sticks.setAtomScale(iOAB, 1.35);
      sticks.setAtomScale(iH11, 1.35);
    }
  };

  const mountFFDemo = (ctx: AppContext): void => {
    disposeFFDemo();
    rig.setStandard3htb(false);
    paused = false;
    animPhase = 0;

    ffGroup = new THREE.Group();
    workCoords.set(baseCoords);
    sticks = createStickAssembly(workCoords, elems, flatBonds, {
      carbonColor: 0xc4c9d4,
      atomScale: 2.1,
      bondRadius: 0.34,
    });
    ffGroup.add(sticks.group);

    overlayGroup = new THREE.Group();
    ffGroup.add(overlayGroup);

    // Probe atom for Lennard-Jones / Coulomb interaction demos
    probeSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 24, 18),
      new THREE.MeshStandardMaterial({
        color: 0xec4647,
        emissive: 0xec4647,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.1,
      }),
    );
    probeSphere.visible = false;
    ffGroup.add(probeSphere);

    forceArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(),
      3.5,
      0xec4647,
      1.1,
      0.7,
    );
    forceArrow.visible = false;
    ffGroup.add(forceArrow);

    ctx.space.stageGroup.add(ffGroup);

    const buildControls = (kind: PotentialKind): void => {
      ctx.hud.controlsSlot.replaceChildren();
      if (kind === 'lj') {
        createSlider(
          ctx.hud.controlsSlot,
          'Distanza ossigeno–ossigeno (r)',
          1.70,
          4.20,
          0.02,
          ljDistA,
          (v) => `${v.toFixed(2)} Å${v < 2.3 ? ' · URTO r⁻¹²!' : ''}`,
          (v) => {
            ljDistA = v;
            if (v < 2.0) ctx.audio.playWarning();
          },
        );
      } else {
        createCallout(
          ctx.hud.controlsSlot,
          'Premi <code>Spazio</code> per mettere in pausa/riprendere la vibrazione 3D, oppure clicca un altro termine nella formula.',
          'info',
        );
      }
    };

    activeKind = 'bond';
    formulaHandle = mountInteractiveFormula(
      ctx.hud.mathSlot,
      'V(\\mathbf{r}) =',
      FF_TERMS,
      (id) => {
        activeKind = id as PotentialKind;
        potPlot?.setKind(activeKind);
        recolorForTerm(activeKind);
        buildControls(activeKind);
        ctx.audio.playClick();
      },
      'bond',
    );
    potPlot = createPotentialPlot(ctx.hud.mathSlot, { height: 156 });
    potPlot.setKind('bond');
    recolorForTerm('bond');
    buildControls('bond');

    ctx.setPlayPauseHandler(() => {
      paused = !paused;
      ctx.audio.playClick();
    });
  };

  const updateFFDemo = (dt: number): void => {
    if (!ffGroup || !sticks || !overlayGroup || !potPlot || !probeSphere || !forceArrow) return;
    if (!paused) animPhase += dt * 2.1;

    workCoords.set(baseCoords);
    // Clear previous per-frame measurement overlay
    while (overlayGroup.children.length > 0) {
      const ch = overlayGroup.children[0];
      overlayGroup.remove(ch);
      disposeObject(ch);
    }
    probeSphere.visible = false;
    forceArrow.visible = false;

    const s = Math.sin(animPhase);
    let beadNorm = 0.5 + 0.36 * s;

    if (activeKind === 'bond') {
      const p12 = baseVec(iC12);
      const p13 = baseVec(iC13);
      const dir = p13.clone().sub(p12).normalize();
      const disp = dir.multiplyScalar(s * 1.15);
      for (const idx of tail13) {
        workCoords[idx * 3] += disp.x;
        workCoords[idx * 3 + 1] += disp.y;
        workCoords[idx * 3 + 2] += disp.z;
      }
      overlayGroup.add(createDashedLine(workVec(iC12), workVec(iC13), 0x38bdf8, 0.22, 0.55, 0.22));
    } else if (activeKind === 'angle') {
      const pivot = baseVec(iC13);
      const v1 = baseVec(iC12).sub(pivot);
      const v2 = baseVec(iC14).sub(pivot);
      const axis = new THREE.Vector3().crossVectors(v1, v2).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(axis, s * 0.42);
      for (const idx of tail14) {
        const p = baseVec(idx).sub(pivot).applyQuaternion(q).add(pivot);
        workCoords[idx * 3] = p.x;
        workCoords[idx * 3 + 1] = p.y;
        workCoords[idx * 3 + 2] = p.z;
      }
      const arc = createAngleArc(workVec(iC12), workVec(iC13), workVec(iC14), 0x00b894);
      overlayGroup.add(arc.group);
    } else if (activeKind === 'dihedral') {
      const p13 = baseVec(iC13);
      const p14 = baseVec(iC14);
      const axis = p14.clone().sub(p13).normalize();
      const angle = (animPhase * 0.65) % (Math.PI * 2);
      const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
      for (const idx of endC4) {
        const p = baseVec(idx).sub(p14).applyQuaternion(q).add(p14);
        workCoords[idx * 3] = p.x;
        workCoords[idx * 3 + 1] = p.y;
        workCoords[idx * 3 + 2] = p.z;
      }
      const dih = createDihedralVisual(workVec(iC12), workVec(iC13), workVec(iC14), workVec(iC4), 0xa78bfa);
      overlayGroup.add(dih.group);
      beadNorm = angle / (Math.PI * 2);
    } else if (activeKind === 'lj') {
      const pO = workVec(iOAB);
      const pC10 = workVec(idxByName.get('C10') ?? 4);
      const dir = pO.clone().sub(pC10).normalize();
      const probePos = pO.clone().addScaledVector(dir, ljDistA * SCALE);
      probeSphere.visible = true;
      probeSphere.position.copy(probePos);
      const mat = probeSphere.material as THREE.MeshStandardMaterial;
      const isClash = ljDistA < 2.35;
      mat.color.setHex(isClash ? 0xec4647 : 0x38bdf8);
      mat.emissive.setHex(isClash ? 0xec4647 : 0x257de0);
      mat.emissiveIntensity = isClash ? 0.85 : 0.35;

      overlayGroup.add(createDashedLine(pO, probePos, isClash ? 0xec4647 : 0xf2a600, 0.16, 0.5, 0.3));
      // Repulsive / attractive force arrow on probe
      forceArrow.visible = true;
      const pushOut = ljDistA < 3.1;
      const fDir = pushOut ? dir.clone() : dir.clone().negate();
      const fLen = pushOut ? Math.min(9.5, 1.4 + Math.pow(2.9 / Math.max(ljDistA, 1.6), 5)) : 2.2;
      forceArrow.position.copy(probePos);
      forceArrow.setDirection(fDir);
      forceArrow.setLength(fLen, Math.min(2.0, fLen * 0.35), 0.85);
      forceArrow.setColor(pushOut ? 0xec4647 : 0x00b894);
      beadNorm = (ljDistA - 1.7) / (4.2 - 1.7);
    } else if (activeKind === 'coulomb') {
      const pH = workVec(iH11);
      const pO = workVec(iOAB);
      const dir = pH.clone().sub(pO).normalize();
      const dOsc = 2.6 + 0.9 * s;
      const accPos = pH.clone().addScaledVector(dir, dOsc * SCALE);
      probeSphere.visible = true;
      probeSphere.position.copy(accPos);
      const mat = probeSphere.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0xec4647);
      mat.emissive.setHex(0xec4647);
      mat.emissiveIntensity = 0.45;
      overlayGroup.add(createDashedLine(pH, accPos, 0x00b894, 0.16, 0.45, 0.32));
      forceArrow.visible = true;
      forceArrow.position.copy(accPos);
      forceArrow.setDirection(dir.clone().negate());
      forceArrow.setLength(2.6, 0.9, 0.65);
      forceArrow.setColor(0x00b894);
      beadNorm = 0.5 + 0.32 * s;
    }

    sticks.updatePositions(workCoords);
    potPlot.setBead(Math.max(0.02, Math.min(0.98, beadNorm)));
  };

  return {
    id: '00',
    shortLabel: '00',
    title: 'Prima di iniziare',
    stationName: 'Banco di Calibrazione',
    mood: 'bridge',
    unmount: (ctx) => {
      disposeFFDemo();
      ctx.setPlayPauseHandler(null);
      ctx.hud.mathSlot.replaceChildren();
      ctx.hud.controlsSlot.replaceChildren();
      rig.setStandard3htb(true);
    },
    update: (dt) => {
      updateFFDemo(dt);
    },
    beats: [
      {
        id: 'bombina',
        title: 'Bombina e la seconda legge di Newton',
        subtitle: '16 core CPU · AVX-512 · nessuna GPU',
        bodyHtml:
          '<p>Su <strong>Bombina</strong> tutta l\'aula condivide 16 core (32 thread hardware) senza GPU: per questo ' +
          'useremo <code>-nt 2</code> a ogni comando, così tutti lavorano in parallelo senza bloccarsi.</p>' +
          '<p>Una simulazione di MD ripete milioni di volte lo stesso ciclo: dalle posizioni calcola le forze tramite il ' +
          'gradiente del potenziale <em>V</em>, aggiorna le velocità e poi le posizioni.</p>',
        presenterNote:
          'Ricordare che `module use /modules && module load gromacs/2026.2` va rieseguito in ogni nuovo terminale.',
        bombinaCmd: 'module use /modules\nmodule load gromacs/2026.2\ngmx --version | head -20',
        camera: pose([38, 14, 62]),
        onEnter: (ctx) => {
          disposeFFDemo();
          rig.setStandard3htb(true, { showPanel: true, showSeq: true });
          ctx.hud.mathSlot.replaceChildren();
          ctx.hud.controlsSlot.replaceChildren();
          mountFormula(
            ctx.hud.mathSlot,
            '\\mathbf{F}_i = -\\nabla_i V(\\mathbf{r}_1,\\dots,\\mathbf{r}_N), \\qquad m_i\\ddot{\\mathbf{r}}_i = \\mathbf{F}_i',
            {
              reveal: true,
              accent: '#38bdf8',
              caption: 'Tutta la chimica-fisica della simulazione è racchiusa nella funzione energia potenziale V(r).',
            },
          );
        },
        onExit: (ctx) => {
          ctx.hud.mathSlot.replaceChildren();
        },
      },
      {
        id: 'forze',
        title: 'Anatomia interattiva del campo di forze',
        subtitle: 'Clicca un termine della formula per animarlo in 3D su JZ4',
        bodyHtml:
          '<p>Un <strong>campo di forze</strong> classico (<em>amber99sb-ildn</em> per la proteina, <em>GAFF2</em> per ' +
          'il ligando) somma cinque termini meccanici. Non contiene elettroni: descrive bene i moti conformazionali, ma ' +
          'non rompe né forma legami covalenti.</p>',
        presenterNote:
          'Mostrare soprattutto il termine Lennard-Jones trascinando lo slider sotto 2,3 Å: dimezzare r moltiplica la repulsione per 4096!',
        camera: pose([16, 13, 32], [0, 0, 0], 42),
        onEnter: (ctx) => mountFFDemo(ctx),
        onExit: (ctx) => {
          disposeFFDemo();
          ctx.setPlayPauseHandler(null);
          ctx.hud.mathSlot.replaceChildren();
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
      {
        id: 'fasi',
        title: 'I quattro stadi della simulazione',
        subtitle: 'La preparazione decide la qualità del risultato',
        bodyHtml:
          '<ol>' +
          '<li><strong>Topologia</strong> (pagine 02–03): dare fisica, cariche e legami a proteina e ligando.</li>' +
          '<li><strong>Solvatazione</strong> (pagina 04): scatola dodecaedrica, acqua TIP3P e 0,15 M NaCl.</li>' +
          '<li><strong>Equilibratura</strong> (pagine 05–06): minimizzazione, riscaldamento NVT e densità NPT.</li>' +
          '<li><strong>Produzione e analisi</strong> (pagine 07–08): traiettoria libera, RMSD, RMSF e legami H.</li>' +
          '</ol>',
        presenterNote:
          'Sottolineare che quasi tutte le simulazioni fisicamente sbagliate derivano da un errore nei primi due passi.',
        camera: pose([-36, 18, 60]),
        onEnter: (ctx) => {
          disposeFFDemo();
          rig.setStandard3htb(true, { showPanel: true, showSeq: true });
          ctx.hud.mathSlot.replaceChildren();
          ctx.hud.controlsSlot.replaceChildren();
          createCallout(
            ctx.hud.controlsSlot,
            'Pronti per la sala successiva: apriamo il file cristallografico <code>3HTB.pdb</code>.',
            'ok',
          );
        },
        onExit: (ctx) => {
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
    ],
  };
}
