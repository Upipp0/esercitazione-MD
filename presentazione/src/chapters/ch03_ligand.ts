/**
 * Chapter 03 — Fucina del Ligando (JZ4):
 *   Beat 1: Open Babel hydrogen addition (10 -> 22 atoms) + GAFF2 atom-type colouring (AM1-BCC charges on hover)
 *   Beat 2: Interactive `topol.top` Include-Order & `at.num` Diagnostics Console (rightSlot)
 *   Beat 3: Merging complex.gro (2614 + 22 = 2636 atoms) & grompp consistency verification
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { createDashedLine, createStickAssembly, disposeObject, elemColor } from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import {
  createActionBtn,
  createBtnRow,
  createCallout,
  createToggleBtn,
  nearPoint,
  pose,
} from './shared';
import type { SharedRig } from './shared';

export function createChapter03(rig: SharedRig): ChapterDef {
  const { jz4 } = rig.data;
  const SCALE = 3.25;
  const nAtoms = jz4.atoms.length;
  const coords = new Float32Array(nAtoms * 3);
  const elems = jz4.atoms.map((a) => a.elem);
  const flatBonds: number[] = [];
  for (const b of jz4.bonds) flatBonds.push(b.a[0], b.a[1]);
  jz4.atoms.forEach((a, i) => {
    coords[i * 3] = a.local[0] * SCALE;
    coords[i * 3 + 1] = a.local[1] * SCALE;
    coords[i * 3 + 2] = a.local[2] * SCALE;
  });

  // Parent heavy atom of every hydrogen (its single bond partner): H atoms grow out of it when added
  const hParentIdx = new Int32Array(nAtoms).fill(-1);
  for (const b of jz4.bonds) {
    const [u, v] = b.a;
    if (jz4.atoms[u].elem === 'H' && jz4.atoms[v].elem !== 'H') hParentIdx[u] = v;
    else if (jz4.atoms[v].elem === 'H' && jz4.atoms[u].elem !== 'H') hParentIdx[v] = u;
  }
  const animCoords = new Float32Array(coords);

  const iOAB = jz4.atoms.findIndex((a) => a.name === 'OAB');
  const iH11 = jz4.atoms.findIndex((a) => a.name === 'H11');

  let forgeGroup: THREE.Group | null = null;
  let sticks: StickAssembly | null = null;
  let hbondHalo: THREE.Group | null = null;
  let consoleEl: HTMLElement | null = null;

  let hTarget = 0; // 0 = heavy only (10), 1 = all 22 atoms
  let hAnim = 0;
  let colorByCharge = false;
  let errorShake = 0;
  let autoSpin = true;

  const disposeForge = (ctx: AppContext): void => {
    rig.picker.setCustomAtomPicker(null, null);
    if (consoleEl) {
      consoleEl.remove();
      consoleEl = null;
    }
    if (forgeGroup) {
      forgeGroup.removeFromParent();
      disposeObject(forgeGroup);
      forgeGroup = null;
      sticks = null;
      hbondHalo = null;
    }
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
  };

  /** GAFF2 atom-type palette, drawn entirely from the presentation's existing colours. */
  const GAFF2_TYPE_COLOR: Record<string, { hex: number; css: string; label: string }> = {
    c3: { hex: 0x94a3b8, css: '#94a3b8', label: 'c3 (C alifatico sp³)' },
    ca: { hex: 0xff7ab6, css: '#ff7ab6', label: 'ca (C aromatico sp²)' },
    oh: { hex: 0xec4647, css: '#ec4647', label: 'oh (O ossidrilico)' },
    hc: { hex: 0xf2c14e, css: '#f2c14e', label: 'hc (H su C alifatico)' },
    ha: { hex: 0xc38bff, css: '#c38bff', label: 'ha (H su C aromatico)' },
    ho: { hex: 0x5fe3ff, css: '#5fe3ff', label: 'ho (H ossidrilico)' },
  };
  const GAFF2_STATUS_HTML =
    '<strong>Colorazione per tipo atomico GAFF2</strong> (cariche AM1-BCC al passaggio del mouse · carica netta 0,000 e):' +
    '<div class="gaff-legend">' +
    '<span><i style="background:#94a3b8"></i><code>c3</code> C alifatico</span>' +
    '<span><i style="background:#ff7ab6"></i><code>ca</code> C aromatico</span>' +
    '<span><i style="background:#ec4647"></i><code>oh</code> O fenolico (−0,50 e)</span>' +
    '<span><i style="background:#f2c14e"></i><code>hc</code> H alifatico</span>' +
    '<span><i style="background:#c38bff"></i><code>ha</code> H aromatico</span>' +
    '<span><i style="background:#5fe3ff"></i><code>ho</code> H fenolico (+0,42 e)</span>' +
    '</div>';

  const applyColors = (forceErr = false): void => {
    if (!sticks) return;
    jz4.atoms.forEach((a, i) => {
      if (forceErr) {
        sticks!.setAtomColor(i, new THREE.Color(0xec4647));
      } else if (colorByCharge) {
        sticks!.setAtomColor(i, new THREE.Color(GAFF2_TYPE_COLOR[a.type]?.hex ?? elemColor(a.elem)));
      } else if (a.elem === 'H') {
        sticks!.setAtomColor(i, new THREE.Color(0xf7d070));
      } else if (a.elem === 'C') {
        sticks!.setAtomColor(i, new THREE.Color(0xf47230));
      } else {
        sticks!.setAtomColor(i, new THREE.Color(elemColor(a.elem)));
      }
    });
  };

  const syncHydrogenVisibility = (val: number): void => {
    if (!sticks) return;
    const clamped = Math.max(0, Math.min(1, val));
    // Hydrogens slide out of their parent heavy atom: with H off every C–H / O–H bond collapses to zero
    // length, while the heavy C–C / C–O skeleton of the 10-atom crystal ligand stays fully visible.
    animCoords.set(coords);
    jz4.atoms.forEach((a, i) => {
      if (a.elem === 'H') {
        const p = hParentIdx[i];
        if (p >= 0) {
          for (let d = 0; d < 3; d++) {
            animCoords[i * 3 + d] = coords[p * 3 + d] + (coords[i * 3 + d] - coords[p * 3 + d]) * clamped;
          }
        }
        sticks!.setAtomScale(i, clamped < 0.02 ? 0.001 : 0.86 * clamped);
      } else {
        sticks!.setAtomScale(i, 1.08);
      }
    });
    sticks.updatePositions(animCoords);
  };

  const mountForgeMolecule = (ctx: AppContext, withHydrogens: boolean): void => {
    disposeForge(ctx);
    rig.setStandard3htb(false);
    autoSpin = true;
    errorShake = 0;

    forgeGroup = new THREE.Group();
    sticks = createStickAssembly(coords, elems, flatBonds, {
      carbonColor: 0xf47230,
      atomScale: 2.15,
      bondRadius: 0.32,
    });
    hbondHalo = new THREE.Group();
    forgeGroup.add(sticks.group, hbondHalo);
    ctx.space.stageGroup.add(forgeGroup);

    hTarget = withHydrogens ? 1 : 0;
    hAnim = withHydrogens ? 1 : 0;
    colorByCharge = false;
    applyColors();
    syncHydrogenVisibility(hAnim);

    rig.picker.setCustomAtomPicker(
      sticks.atomMesh,
      (idx) => {
        ctx.audio.playAtomSelect(idx % 5);
      },
      (idx) => {
        const a = jz4.atoms[idx];
        return `${a.name} · tipo ${a.type} · q = ${a.charge >= 0 ? '+' : ''}${a.charge.toFixed(4)} e`;
      },
    );
  };

  return {
    id: '03',
    shortLabel: '03',
    title: 'Inserire il ligando',
    stationName: 'Fucina del Ligando',
    mood: 'forge',
    unmount: (ctx) => {
      disposeForge(ctx);
      ctx.setPlayPauseHandler(null);
      rig.setStandard3htb(true);
    },
    update: (dt, elapsed) => {
      if (sticks && Math.abs(hAnim - hTarget) > 0.004) {
        hAnim += (hTarget - hAnim) * Math.min(1, dt * 6.5);
        syncHydrogenVisibility(hAnim);
      }
      if (forgeGroup) {
        if (autoSpin) forgeGroup.rotation.y += dt * 0.38;
        if (errorShake > 0) {
          errorShake = Math.max(0, errorShake - dt * 2.4);
          forgeGroup.position.x = Math.sin(elapsed * 48) * errorShake * 1.1;
        } else {
          forgeGroup.position.x = 0;
        }
      }
    },
    beats: [
      {
        id: 'idrogeni',
        title: 'Da 10 atomi cristallografici a GAFF2 + AM1-BCC',
        subtitle: 'Open Babel aggiunge 12 idrogeni · acpype assegna tipi e cariche parziali',
        bodyHtml:
          '<p>Il campo di forze proteico <em>amber99sb-ildn</em> non conosce il <strong>2-propilfenolo (JZ4)</strong>: ' +
          'usiamo il suo gemello per molecole organiche <strong>GAFF2</strong>, con cariche parziali <strong>AM1-BCC</strong>.</p>' +
          '<p>Passa il mouse sugli atomi in 3D per leggerne tipo GAFF2 e carica; attiva i controlli qui sotto:</p>',
        presenterNote:
          'Ricordare la verifica chimica di protonazione: il fenolo ha pKa ~10, quindi a pH 7 è neutro (-n 0). Per un acido carbossilico (pKa ~4) servirebbe -n -1.',
        bombinaCmd:
          'obabel -ipdb jz4_crystal.pdb -omol2 -O jz4_h.mol2 -h\n' +
          'acpype -i jz4_h.mol2 -b JZ4 -n 0 -a gaff2 -c bcc',
        camera: pose([15, 12, 33], [0, 0, 0], 42),
        onEnter: (ctx) => {
          mountForgeMolecule(ctx, false);
          const status = createCallout(
            ctx.hud.controlsSlot,
            'Stato iniziale cristallo: <strong>10 atomi pesanti</strong> (0 idrogeni). Premi <em>Aggiungi H</em>.',
            'info',
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          const btnH = createToggleBtn(
            row,
            'Aggiungi H (obabel -h)',
            false,
            (on) => {
              hTarget = on ? 1 : 0;
              if (on) ctx.audio.playChordSuccess();
              else ctx.audio.playClick();
              status.className = on ? 'ctrl-callout tone-ok' : 'ctrl-callout tone-info';
              status.innerHTML = on
                ? '<strong>22 atomi completi!</strong> 10 pesanti + 12 H (oro) pronti per <code>acpype -a gaff2 -c bcc</code>.'
                : 'Stato iniziale cristallo: <strong>10 atomi pesanti</strong> (0 idrogeni).';
            },
            'accent',
          );
          createToggleBtn(
            row,
            'Tipi GAFF2 e cariche AM1-BCC',
            false,
            (on) => {
              colorByCharge = on;
              if (on && hTarget < 1) {
                hTarget = 1;
                btnH.setActive(true);
              }
              applyColors();
              ctx.audio.playClick();
              status.className = 'ctrl-callout tone-ok';
              status.innerHTML = on
                ? GAFF2_STATUS_HTML
                : '<strong>22 atomi completi!</strong> 10 pesanti + 12 H (oro) pronti per <code>acpype -a gaff2 -c bcc</code>.';
            },
            'accent',
          );
          ctx.setPlayPauseHandler(() => {
            autoSpin = !autoSpin;
            ctx.audio.playClick();
          });
        },
        onExit: (ctx) => disposeForge(ctx),
      },
      {
        id: 'ordine',
        title: 'Due trappole classiche in topol.top',
        subtitle: 'Ordine degli #include e colonna at.num (numero atomico)',
        bodyHtml:
          '<p><code>acpype</code> genera <code>JZ4_GMX.itp</code> con <code>[ atomtypes ]</code> e <code>[ moleculetype ]</code> ' +
          'nello stesso file. In GROMACS <strong>tutti gli <code>[ atomtypes ]</code> vanno prima di qualunque ' +
          '<code>[ moleculetype ]</code></strong>.</p>' +
          '<p>Usa i due interruttori sulla console a destra per provocare dal vivo entrambi gli errori!</p>',
        presenterNote:
          'Mostrare prima l\'errore di ordine ("Atomtype c3 not found") e poi la trappola subdola di at.num mancante che lascia correre tutta la MD ma rende cieco gmx hbond.',
        bombinaCmd:
          "awk '/^\\[ atomtypes \\]/{f=1} /^\\[ moleculetype \\]/{f=0} f' JZ4.acpype/JZ4_GMX.itp > jz4_atomtypes.itp\n" +
          "awk '/^\\[ moleculetype \\]/{f=1} f' JZ4.acpype/JZ4_GMX.itp > jz4.itp",
        camera: pose([16, 12, 34], [0, 0, 0], 42),
        onEnter: (ctx) => {
          mountForgeMolecule(ctx, true);
          colorByCharge = true;
          applyColors();

          // Highlight the polar OAB-H11 group in 3D
          const refreshOHHalo = (atNumOk: boolean): void => {
            if (!hbondHalo) return;
            while (hbondHalo.children.length > 0) {
              const ch = hbondHalo.children[0];
              hbondHalo.remove(ch);
              disposeObject(ch);
            }
            if (iOAB < 0 || iH11 < 0) return;
            const pO = new THREE.Vector3(coords[iOAB * 3], coords[iOAB * 3 + 1], coords[iOAB * 3 + 2]);
            const pH = new THREE.Vector3(coords[iH11 * 3], coords[iH11 * 3 + 1], coords[iH11 * 3 + 2]);
            const mid = pO.clone().add(pH).multiplyScalar(0.5);
            const ring = new THREE.Mesh(
              new THREE.SphereGeometry(2.0, 20, 14),
              new THREE.MeshBasicMaterial({
                color: atNumOk ? 0x00b894 : 0xec4647,
                transparent: true,
                opacity: 0.22,
                depthWrite: false,
              }),
            );
            ring.position.copy(mid);
            hbondHalo.add(ring);
            const tip = pH.clone().add(pH.clone().sub(pO).normalize().multiplyScalar(4.0));
            hbondHalo.add(createDashedLine(pH, tip, atNumOk ? 0x00b894 : 0xec4647, 0.16, 0.45, 0.35));
          };

          let orderOk = true;
          let atNumOk = true;

          // Build interactive Diagnostics Console in rightSlot
          consoleEl = document.createElement('div');
          consoleEl.className = 'topo-monitor glass';
          consoleEl.innerHTML =
            '<div class="topo-monitor-head"><span class="topo-dot"></span><strong>DIAGNOSTICA TOPOL.TOP</strong><span class="topo-sub">sandbox</span></div>';

          const codePre = document.createElement('pre');
          codePre.className = 'console-pre';
          const outBox = createCallout(consoleEl, '', 'ok');
          consoleEl.append(codePre, outBox);
          ctx.hud.rightSlot.append(consoleEl);

          const renderDiag = (): void => {
            applyColors(!orderOk);
            refreshOHHalo(atNumOk);
            const atLines = atNumOk
              ? '; name  at.num   mass    charge\n  ca      6    12.0110   0.000\n  oh      8    15.9994   0.000\n  ho      1     1.0080   0.000'
              : '; name   mass    charge  (at.num OMESSO!)\n  ca   12.0110   0.000\n  oh   15.9994   0.000\n  ho    1.0080   0.000';

            if (!orderOk) {
              codePre.innerHTML =
                `<span class="hl-dim">#include "amber99sb-ildn.ff/forcefield.itp"</span>\n` +
                `[ moleculetype ]  ; Protein_chain_A\n...\n` +
                `<span class="hl-err">#include "JZ4_GMX.itp"  &lt;-- [ atomtypes ] TROPPO TARDI!</span>`;
              outBox.className = 'ctrl-callout tone-warn';
              outBox.innerHTML =
                '<strong>ERRORE FATALE <code>grompp</code>:</strong> <em>Invalid order for directive atomtypes / Atomtype c3 not found</em>.';
            } else if (!atNumOk) {
              codePre.innerHTML =
                `<span class="hl-ok">#include "jz4_atomtypes.itp"</span>\n` +
                `<span class="hl-err">${atLines}</span>`;
              outBox.className = 'ctrl-callout tone-warn';
              outBox.innerHTML =
                '<strong>TRAPPOLA <code>gmx hbond</code>:</strong> la MD gira, ma senza numero atomico (<code>8</code>/<code>1</code>) <code>gmx hbond</code> trova <strong>0 donatori / 0 accettori</strong> su JZ4!';
            } else {
              codePre.innerHTML =
                `<span class="hl-dim">#include "amber99sb-ildn.ff/forcefield.itp"</span>\n` +
                `<span class="hl-ok">#include "jz4_atomtypes.itp"</span>   ; PRIMA di moleculetype!\n` +
                `[ moleculetype ]  ; Protein_chain_A\n` +
                `<span class="hl-ok">#include "jz4.itp"</span>             ; DOPO Protein\n\n` +
                `<span class="hl-ok">${atLines}</span>`;
              outBox.className = 'ctrl-callout tone-ok';
              outBox.innerHTML =
                '<strong>✓ Topologia valida:</strong> <code>grompp</code> riconosce tutti i tipi GAFF2 e <code>gmx hbond</code> vede il gruppo <code>OAB–H11</code>.';
            }
          };

          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Rompi ordine #include',
            false,
            (broken) => {
              orderOk = !broken;
              if (broken) {
                errorShake = 1;
                ctx.audio.playWarning();
              } else {
                ctx.audio.playChordSuccess();
              }
              renderDiag();
            },
            'danger',
          );
          createToggleBtn(
            row,
            'Ometti colonna at.num',
            false,
            (omit) => {
              atNumOk = !omit;
              if (omit) ctx.audio.playWarning();
              else ctx.audio.playChordSuccess();
              renderDiag();
            },
            'danger',
          );
          renderDiag();
        },
        onExit: (ctx) => disposeForge(ctx),
      },
      {
        id: 'fusione',
        title: 'Fusione del complesso (complex.gro)',
        subtitle: '2 614 atomi proteina + 22 atomi JZ4 = 2 636 atomi verificati da grompp',
        bodyHtml:
          '<p>Uniamo le coordinate di <code>protein_processed.gro</code> e <code>jz4.gro</code> aggiornando il contatore ' +
          'alla riga 2 (<strong>2 636</strong>) e aggiungendo <code>JZ4  1</code> in fondo a <code>[ molecules ]</code>.</p>' +
          '<p><strong>Test d\'oro prima della scatola:</strong> <code>gmx grompp</code> verifica all\'istante che coordinate e ' +
          'topologia abbiano lo stesso identico numero e ordine di atomi.</p>',
        presenterNote:
          'Consigliare agli studenti di fare sempre il test a vuoto con grompp qui: scoprire un disallineamento dopo aver aggiunto 30 000 atomi di acqua è molto più scomodo.',
        bombinaCmd:
          'head -n -1 protein_processed.gro > complex.gro\n' +
          'sed -n \'3,24p\' jz4.gro >> complex.gro\n' +
          'tail -n 1 protein_processed.gro >> complex.gro\n' +
          'sed -i \'2s/.*/2636/\' complex.gro',
        camera: pose(nearPoint(rig.pocketTarget, -17, 8, 22), rig.pocketTarget, 38),
        onEnter: (ctx) => {
          disposeForge(ctx);
          rig.setStandard3htb(true, { showPanel: true, showSeq: true });
          rig.viewer.setSurfaceVisible(false);
          rig.viewer.setPocketVisible(true);
          rig.viewer.setInteractionsVisible(true, true);
          rig.panel.syncToolbar(rig.viewer.getVisibilityState());

          ctx.hud.controlsSlot.replaceChildren();
          const row = createBtnRow(ctx.hud.controlsSlot);
          const checkBox = createCallout(
            ctx.hud.controlsSlot,
            'Pronto per il controllo: <code>Protein_chain_A (2614) + JZ4 (22) = 2636</code>.',
            'info',
          );
          createActionBtn(
            row,
            'Simula verifica grompp',
            () => {
              ctx.audio.playChordSuccess();
              checkBox.className = 'ctrl-callout tone-ok';
              checkBox.innerHTML =
                '<strong>✓ grompp OK!</strong> 2 636 atomi in <code>complex.gro</code> == 2 636 atomi in <code>topol.top</code> · carica netta <code>+6,000 e</code>.';
            },
            'accent',
          );
        },
        onExit: (ctx) => {
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
    ],
  };
}
