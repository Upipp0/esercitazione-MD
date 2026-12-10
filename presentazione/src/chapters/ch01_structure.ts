/**
 * Chapter 01 — Scanner Cristallografico (3HTB):
 *   1. Crystal contents (220 HOH, 2 PO4, 1 BME) visible in 3D around 3HTB
 *   2. Interactive Crystal Cleaner ("Pulisci tutto" dissolves buffer & waters)
 *   3. Live AltLoc A <-> B morph on Gln102 + "Break the Simulation" duplicate error demo
 *   4. Close-up of the engineered hydrophobic cavity (Ala99, Gln102, JZ4)
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { createStickAssembly, disposeObject } from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import {
  createActionBtn,
  createBtnRow,
  createCallout,
  createSlider,
  createToggleBtn,
  nearPoint,
  pose,
} from './shared';
import type { SharedRig } from './shared';

export function createChapter01(rig: SharedRig): ChapterDef {
  const { htb3 } = rig.data;

  // Compute Gln102 centroid for tight AltLoc camera focus
  const glnA = htb3.altLoc.gln102A;
  const glnB = htb3.altLoc.gln102B;
  const glnCenter: [number, number, number] = [0, 0, 0];
  const nGln = glnA.elem.length;
  for (let i = 0; i < nGln; i++) {
    glnCenter[0] += glnA.coords[i * 3] / nGln;
    glnCenter[1] += glnA.coords[i * 3 + 1] / nGln;
    glnCenter[2] += glnA.coords[i * 3 + 2] / nGln;
  }

  let extrasGroup: THREE.Group | null = null;
  let hohMesh: THREE.InstancedMesh | null = null;
  let po4Asm: StickAssembly | null = null;
  let bmeAsm: StickAssembly | null = null;
  let showHoh = true;
  let showPo4 = true;
  let showBme = true;
  let hohScale = 1;
  let po4Scale = 1;
  let bmeScale = 1;

  let altGroup: THREE.Group | null = null;
  let altAAsm: StickAssembly | null = null;
  let altBAsm: StickAssembly | null = null;
  let altMorphAsm: StickAssembly | null = null;
  let altMorphCoords = new Float32Array(glnA.coords.length);
  let altBreakMode = false;

  const disposeExtras = (): void => {
    if (extrasGroup) {
      extrasGroup.removeFromParent();
      disposeObject(extrasGroup);
      extrasGroup = null;
      hohMesh = null;
      po4Asm = null;
      bmeAsm = null;
    }
  };

  const disposeAltLoc = (): void => {
    if (altGroup) {
      altGroup.removeFromParent();
      disposeObject(altGroup);
      altGroup = null;
      altAAsm = null;
      altBAsm = null;
      altMorphAsm = null;
    }
    altBreakMode = false;
  };

  const mountExtras = (ctx: AppContext): void => {
    if (extrasGroup) return;
    extrasGroup = new THREE.Group();

    // 220 crystallographic water oxygens as glowing ice-blue spheres
    const nHoh = htb3.crystalExtras.hoh.length / 3;
    const wGeo = new THREE.SphereGeometry(0.44, 12, 10);
    const wMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.72,
      roughness: 0.25,
    });
    hohMesh = new THREE.InstancedMesh(wGeo, wMat, nHoh);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nHoh; i++) {
      dummy.position.set(
        htb3.crystalExtras.hoh[i * 3],
        htb3.crystalExtras.hoh[i * 3 + 1],
        htb3.crystalExtras.hoh[i * 3 + 2],
      );
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      hohMesh.setMatrixAt(i, dummy.matrix);
    }
    hohMesh.instanceMatrix.needsUpdate = true;
    extrasGroup.add(hohMesh);

    // 2x PO4 buffer ions
    po4Asm = createStickAssembly(
      new Float32Array(htb3.crystalExtras.po4.coords),
      htb3.crystalExtras.po4.elem,
      htb3.crystalExtras.po4.bonds,
      { atomScale: 1.4, bondRadius: 0.16, emissive: 0x552200 },
    );
    extrasGroup.add(po4Asm.group);

    // BME buffer molecule
    bmeAsm = createStickAssembly(
      new Float32Array(htb3.crystalExtras.bme.coords),
      htb3.crystalExtras.bme.elem,
      htb3.crystalExtras.bme.bonds,
      { carbonColor: 0xf2a600, atomScale: 1.35, bondRadius: 0.15, emissive: 0x332200 },
    );
    extrasGroup.add(bmeAsm.group);

    showHoh = true;
    showPo4 = true;
    showBme = true;
    hohScale = 1;
    po4Scale = 1;
    bmeScale = 1;
    ctx.space.stageGroup.add(extrasGroup);
  };

  const mountAltLoc = (ctx: AppContext): void => {
    disposeAltLoc();
    altGroup = new THREE.Group();

    altAAsm = createStickAssembly(
      new Float32Array(glnA.coords),
      glnA.elem,
      glnA.bonds,
      { carbonColor: 0x257de0, atomScale: 1.25, bondRadius: 0.17, emissive: 0x103070 },
    );
    altBAsm = createStickAssembly(
      new Float32Array(glnB.coords),
      glnB.elem,
      glnB.bonds,
      { carbonColor: 0xf47230, atomScale: 1.25, bondRadius: 0.17, emissive: 0x552008 },
    );
    altMorphCoords = new Float32Array(glnA.coords);
    altMorphAsm = createStickAssembly(
      altMorphCoords,
      glnA.elem,
      glnA.bonds,
      { carbonColor: 0x5fe3ff, atomScale: 1.35, bondRadius: 0.19, emissive: 0x14506a },
    );
    altGroup.add(altAAsm.group, altBAsm.group, altMorphAsm.group);
    ctx.space.stageGroup.add(altGroup);
  };

  const updateAltLocVisual = (t: number, broken: boolean): void => {
    if (!altAAsm || !altBAsm || !altMorphAsm) return;
    altAAsm.group.visible = broken || t < 0.99;
    altBAsm.group.visible = broken || t > 0.01;
    altMorphAsm.group.visible = !broken;
    if (!broken) {
      for (let i = 0; i < altMorphCoords.length; i++) {
        altMorphCoords[i] = glnA.coords[i] * (1 - t) + glnB.coords[i] * t;
      }
      altMorphAsm.updatePositions(altMorphCoords);
    }
  };

  return {
    id: '01',
    shortLabel: '01',
    title: 'La struttura di partenza',
    stationName: 'Scanner Cristallografico',
    mood: 'scanner',
    mount: () => {
      rig.setStandard3htb(true, { showPanel: true, showSeq: true });
      rig.viewer.setCartoonVisible(true);
      rig.viewer.setSurfaceVisible(true);
      rig.viewer.setPocketVisible(false);
      rig.viewer.setInteractionsVisible(true, false);
    },
    unmount: (ctx) => {
      disposeExtras();
      disposeAltLoc();
      ctx.hud.controlsSlot.replaceChildren();
    },
    update: (dt, elapsed) => {
      // Smooth dissolve animation for crystal extras
      if (extrasGroup && hohMesh && po4Asm && bmeAsm) {
        const step = Math.min(1, dt * 6);
        hohScale += ((showHoh ? 1 : 0) - hohScale) * step;
        po4Scale += ((showPo4 ? 1 : 0) - po4Scale) * step;
        bmeScale += ((showBme ? 1 : 0) - bmeScale) * step;
        hohMesh.visible = hohScale > 0.02;
        hohMesh.scale.setScalar(Math.max(0.001, hohScale));
        po4Asm.group.visible = po4Scale > 0.02;
        po4Asm.group.scale.setScalar(Math.max(0.001, po4Scale));
        bmeAsm.group.visible = bmeScale > 0.02;
        bmeAsm.group.scale.setScalar(Math.max(0.001, bmeScale));
      }
      // Subtle crimson pulse when AltLoc B error mode is active
      if (altBreakMode && altAAsm && altBAsm) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 8.0);
        const col = new THREE.Color().setRGB(0.92, 0.22 + 0.18 * pulse, 0.25);
        for (let i = 0; i < altAAsm.atomCount; i++) altAAsm.setAtomColor(i, col);
        for (let i = 0; i < altBAsm.atomCount; i++) altBAsm.setAtomColor(i, col);
      }
    },
    beats: [
      {
        id: 'pdb',
        title: 'Che cosa contiene davvero 3HTB.pdb',
        subtitle: 'Cristallografia a raggi X a 1,9 Å: mancano idrogeni, legami e cariche',
        bodyHtml:
          '<p>Il file PDB è un formato a <strong>colonne fisse</strong> (coordinate in ångström) che contiene:</p>' +
          '<ul>' +
          '<li><strong>1 364</strong> atomi <code>ATOM</code> (di cui 64 conformeri duplicati <code>altLoc B</code>)</li>' +
          '<li><strong>220</strong> acque superficiali <code>HOH</code> (azzurro), <strong>2 × PO₄</strong> (arancio/rosso) e <strong>BME</strong> (oro)</li>' +
          '<li><strong>10</strong> atomi pesanti del ligando <code>JZ4</code> — <em>zero idrogeni!</em></li>' +
          '</ul>',
        presenterNote:
          'Far notare che i raggi X diffondono sugli elettroni: a 1,9 Å gli idrogeni sono invisibili, quindi manca circa metà degli atomi del sistema.',
        bombinaCmd:
          "cd ~/esercitazione-MD/run\ncp ../input/3HTB.pdb .\ngrep -c '^ATOM' 3HTB.pdb\ngrep '^HETATM' 3HTB.pdb | cut -c18-20 | sort | uniq -c",
        camera: pose([0, 26, 66]),
        onEnter: (ctx) => {
          disposeAltLoc();
          rig.viewer.setSurfaceVisible(true);
          rig.viewer.setPocketVisible(false);
          mountExtras(ctx);
          ctx.hud.controlsSlot.replaceChildren();
          createCallout(
            ctx.hud.controlsSlot,
            'Attorno alla proteina vedi le <strong>220 acque cristallografiche</strong>, i <strong>2 fosfati</strong> e il <strong>BME</strong> del tampone.',
            'info',
          );
        },
      },
      {
        id: 'pulizia',
        title: 'Pulizia del cristallo e separazione',
        subtitle: 'Tieni solo proteina (catena A) e JZ4 in due file separati',
        bodyHtml:
          '<p>Proteina e ligando vanno separati in <code>protein.pdb</code> (1 300 atomi) e ' +
          '<code>jz4_crystal.pdb</code> (10 atomi), perché verranno parametrizzati con procedure diverse.</p>' +
          '<p>Prova i controlli qui sotto per ripulire il cristallo in 3D:</p>',
        presenterNote:
          'Ricordare l\'eccezione: le acque strutturali sepolte in un sito attivo a volte vanno conservate; in 3HTB sono tutte superficiali.',
        bombinaCmd:
          'awk \'/^ATOM/ && substr($0,22,1)=="A" && (substr($0,17,1)==" " || substr($0,17,1)=="A") {\n' +
          '  print substr($0,1,16) " " substr($0,18) } END {print "END"}\' 3HTB.pdb > protein.pdb\n' +
          'awk \'/^HETATM/ && substr($0,18,3)=="JZ4" {\n' +
          '  print substr($0,1,16) " " substr($0,18) } END {print "END"}\' 3HTB.pdb > jz4_crystal.pdb',
        camera: pose([36, 18, 56]),
        onEnter: (ctx) => {
          disposeAltLoc();
          mountExtras(ctx);
          ctx.hud.controlsSlot.replaceChildren();
          const status = createCallout(
            ctx.hud.controlsSlot,
            'Atomi HETATM presenti: <strong>234</strong> (220 HOH + 10 PO₄ + 4 BME) + 10 JZ4',
            'info',
          );
          const updateStatus = (): void => {
            const extraCount = (showHoh ? 220 : 0) + (showPo4 ? 10 : 0) + (showBme ? 4 : 0);
            if (extraCount === 0) {
              status.className = 'ctrl-callout tone-ok';
              status.innerHTML = '<strong>Cristallo pulito!</strong> Restano solo 1 300 atomi proteici + 10 atomi JZ4.';
            } else {
              status.className = 'ctrl-callout tone-info';
              status.innerHTML = `Residui del tampone ancora presenti: <strong>${extraCount}</strong> atomi estranei.`;
            }
          };
          const row = createBtnRow(ctx.hud.controlsSlot);
          const tHoh = createToggleBtn(row, '220 HOH', true, (v) => {
            showHoh = v;
            ctx.audio.playClick();
            updateStatus();
          });
          const tPo4 = createToggleBtn(row, '2× PO₄', true, (v) => {
            showPo4 = v;
            ctx.audio.playClick();
            updateStatus();
          });
          const tBme = createToggleBtn(row, 'BME', true, (v) => {
            showBme = v;
            ctx.audio.playClick();
            updateStatus();
          });
          const row2 = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row2,
            'Pulisci tutto (awk)',
            () => {
              showHoh = false;
              showPo4 = false;
              showBme = false;
              tHoh.setActive(false);
              tPo4.setActive(false);
              tBme.setActive(false);
              ctx.audio.playChordSuccess();
              updateStatus();
            },
            'accent',
          );
          createActionBtn(row2, 'Ripristina cristallo', () => {
            showHoh = true;
            showPo4 = true;
            showBme = true;
            tHoh.setActive(true);
            tPo4.setActive(true);
            tBme.setActive(true);
            ctx.audio.playClick();
            updateStatus();
          });
        },
        onExit: (ctx) => {
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
      {
        id: 'altloc',
        title: 'Conformazioni alternative (altLoc) su Gln102',
        subtitle: '64 atomi duplicati nel cristallo — proprio sul residuo chiave!',
        bodyHtml:
          '<p>Una catena laterale flessibile può popolare due orientazioni nel cristallo: <strong>conformero A</strong> ' +
          '(blu) e <strong>conformero B</strong> (arancione). Una simulazione ammette una sola posizione per atomo.</p>' +
          '<p>Conserviamo <code>A</code> e svuotiamo la colonna 17: in dinamica <code>Gln102</code> sarà poi libera di ruotare.</p>',
        presenterNote:
          'Usare il bottone "Rompi la simulazione" per mostrare subito che dimenticare AltLoc B fa fallire pdb2gmx con atomi duplicati.',
        bombinaCmd:
          "grep '^ATOM' 3HTB.pdb | cut -c17 | sort | uniq -c\ngrep '^ATOM' 3HTB.pdb | awk 'substr($0,17,1)!=\" \"' | cut -c18-27 | sort -u",
        camera: pose(nearPoint(glnCenter, 12, 6, 13), glnCenter, 36),
        onEnter: (ctx) => {
          disposeExtras();
          rig.viewer.setSurfaceVisible(false);
          rig.viewer.setPocketVisible(false);
          rig.panel.syncToolbar(rig.viewer.getVisibilityState());
          mountAltLoc(ctx);
          altBreakMode = false;
          updateAltLocVisual(0, false);

          ctx.hud.controlsSlot.replaceChildren();
          const slider = createSlider(
            ctx.hud.controlsSlot,
            'Confronta conformero A ↔ B (Gln102)',
            0,
            1,
            0.02,
            0,
            (v) => (v < 0.05 ? 'Conformero A (scelto)' : v > 0.95 ? 'Conformero B (scartato)' : `Transizione ${Math.round(v * 100)}%`),
            (v) => {
              altBreakMode = false;
              errBox.style.display = 'none';
              updateAltLocVisual(v, false);
            },
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row,
            'Rompi simulazione: tieni A + B',
            () => {
              altBreakMode = !altBreakMode;
              if (altBreakMode) {
                ctx.audio.playWarning();
                errBox.style.display = 'block';
                updateAltLocVisual(0.5, true);
              } else {
                ctx.audio.playClick();
                errBox.style.display = 'none';
                slider.setValue(0);
                mountAltLoc(ctx);
                updateAltLocVisual(0, false);
              }
            },
            'danger',
          );
          const errBox = createCallout(
            ctx.hud.controlsSlot,
            '<strong>ERRORE FATALE <code>pdb2gmx</code>:</strong> <em>Duplicate atom CD in residue GLN 102!</em> Due coordinate per lo stesso atomo bloccano la costruzione della topologia.',
            'warn',
          );
          errBox.style.display = 'none';
        },
        onExit: (ctx) => {
          disposeAltLoc();
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
      {
        id: 'cavita',
        title: 'La cavità ingegnerizzata: Ala99, Gln102 e JZ4',
        subtitle: 'Ispeziona il sito attivo in 3D prima di costruire la topologia',
        bodyHtml:
          '<p><strong>L99A</strong> (Leu→Ala) crea lo spazio nel nucleo apolare; <strong>M102Q</strong> (Met→Gln) ' +
          'aggiunge l\'unico accettore polare. L\'anello del 2-propilfenolo è circondato da catene idrofobiche mentre ' +
          'il suo gruppo <code>–OH</code> punta verso <code>Gln102</code>.</p>',
        presenterNote:
          'Mostrare la tasca completa con catene laterali apolari + tratteggio verde H-bond. Chiedere agli studenti di cliccare un residuo della tasca.',
        camera: pose(nearPoint(rig.pocketTarget, 15, 7, 19), rig.pocketTarget, 38),
        onEnter: (ctx) => {
          disposeExtras();
          disposeAltLoc();
          rig.viewer.setSurfaceVisible(false);
          rig.viewer.setPocketVisible(true);
          rig.viewer.setInteractionsVisible(true, true);
          rig.panel.syncToolbar(rig.viewer.getVisibilityState());
          ctx.hud.controlsSlot.replaceChildren();
          createCallout(
            ctx.hud.controlsSlot,
            'Clicca <strong>JZ4</strong> o uno qualsiasi dei 27 residui della tasca per leggere B-factor, RMSF e contatti nella scheda a destra.',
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
