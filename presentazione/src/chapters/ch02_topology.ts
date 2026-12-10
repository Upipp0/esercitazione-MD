/**
 * Chapter 02 — Sala Topologia (pdb2gmx & Interactive topol.top Roll-Down Monitor):
 *   Beat 1: pdb2gmx materializing 1,313 hydrogens + their new X–H covalent bonds onto 3HTB amino-acid sticks
 *   Beat 2: CENTERPIECE Interactive `topol.top` Roll-Down Monitor paired with multi-atom
 *           clicking (1/2/3/4 atoms) on the freely rotating 3D JZ4 molecule!
 *   Beat 3: .pdb (Å) vs .gro (nm, 10x factor) & posre.itp restraint preview
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import type { TopolSection, TopolSectionKey } from '../data/types';
import {
  createAngleArc,
  createDashedLine,
  createDihedralVisual,
  createStickAssembly,
  disposeObject,
  elemColor,
} from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import { createPotentialPlot } from '../math3b1b/PlotCanvas';
import type { PotentialKind, PotentialOverride, PotentialPlotHandle } from '../math3b1b/PlotCanvas';
import { createActionBtn, createBtnRow, createCallout, pose } from './shared';
import type { SharedRig } from './shared';

export function createChapter02(rig: SharedRig): ChapterDef {
  const { htb3, jz4 } = rig.data;

  // --------------------------------------------------------------------------- Beat 1: Hydrogen spawn
  let hGroup: THREE.Group | null = null;
  let hMesh: THREE.InstancedMesh | null = null;
  let hBondMesh: THREE.InstancedMesh | null = null;
  let protSticks: StickAssembly | null = null;
  let hSpawnT = 0;
  const H_SPAWN_END = 1.2;

  // Precomputed once: parent heavy atom (P), final H position, unit P→H direction, bond length, bond orientation.
  const nH = htb3.hydrogens.length;
  const hParent = new Float32Array(nH * 3);
  const hFinal = new Float32Array(nH * 3);
  const hBondLen = new Float32Array(nH);
  const hBondQuat: THREE.Quaternion[] = [];
  {
    const Y_AXIS = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (let i = 0; i < nH; i++) {
      const [hx, hy, hz, pIdx] = htb3.hydrogens[i];
      const px = htb3.atoms.coords[pIdx * 3];
      const py = htb3.atoms.coords[pIdx * 3 + 1];
      const pz = htb3.atoms.coords[pIdx * 3 + 2];
      hParent.set([px, py, pz], i * 3);
      hFinal.set([hx, hy, hz], i * 3);
      dir.set(hx - px, hy - py, hz - pz);
      hBondLen[i] = dir.length();
      dir.normalize();
      hBondQuat.push(new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir));
    }
  }
  const glnCa = htb3.residues.find((r) => r.id === 102)?.ca ?? [0, 0, 0];

  const m4 = new THREE.Matrix4();
  const vPos = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const qIdent = new THREE.Quaternion();

  /** Grow hydrogen i from its parent heavy atom: sphere slides out along the new X–H bond, bond cylinder lengthens. */
  const writeHydrogen = (i: number, ease: number): void => {
    if (!hMesh || !hBondMesh) return;
    const o = i * 3;
    const cx = hParent[o] + (hFinal[o] - hParent[o]) * ease;
    const cy = hParent[o + 1] + (hFinal[o + 1] - hParent[o + 1]) * ease;
    const cz = hParent[o + 2] + (hFinal[o + 2] - hParent[o + 2]) * ease;
    const s = Math.max(0.001, ease);
    m4.compose(vPos.set(cx, cy, cz), qIdent, vScale.set(s, s, s));
    hMesh.setMatrixAt(i, m4);
    m4.compose(
      vPos.set((hParent[o] + cx) * 0.5, (hParent[o + 1] + cy) * 0.5, (hParent[o + 2] + cz) * 0.5),
      hBondQuat[i],
      vScale.set(1, Math.max(0.001, hBondLen[i] * ease), 1),
    );
    hBondMesh.setMatrixAt(i, m4);
  };

  const disposeHydrogens = (): void => {
    if (hGroup) {
      hGroup.removeFromParent();
      disposeObject(hGroup);
      hGroup = null;
      hMesh = null;
      hBondMesh = null;
      protSticks = null;
    }
  };

  const mountHydrogens = (ctx: AppContext): void => {
    disposeHydrogens();
    hGroup = new THREE.Group();

    // Full heavy-atom amino-acid sticks (no cartoon hiding the new X–H bonds)
    protSticks = createStickAssembly(Float32Array.from(htb3.atoms.coords), htb3.atoms.elem, htb3.bonds, {
      carbonColor: 0x94a3b8,
      atomScale: 0.72,
      bondRadius: 0.11,
    });
    // Subtle cobalt highlight on the mutated Ala99 & Gln102 carbons
    const cMut = new THREE.Color(0x257de0);
    htb3.atoms.resId.forEach((rid, i) => {
      if ((rid === 99 || rid === 102) && htb3.atoms.elem[i] === 'C') protSticks!.setAtomColor(i, cMut);
    });
    hGroup.add(protSticks.group);

    hMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.21, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xe6fbff, emissive: 0x38bdf8, emissiveIntensity: 0.65, roughness: 0.3 }),
      nH,
    );
    hBondMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.085, 0.085, 1, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x5fe3ff, emissive: 0x0ea5e9, emissiveIntensity: 0.65, roughness: 0.35 }),
      nH,
    );
    // instances start collapsed on their parents and grow every frame: skip the stale instance bounding sphere
    hMesh.frustumCulled = false;
    hBondMesh.frustumCulled = false;
    for (let i = 0; i < nH; i++) writeHydrogen(i, 0);
    hMesh.instanceMatrix.needsUpdate = true;
    hBondMesh.instanceMatrix.needsUpdate = true;
    hGroup.add(hBondMesh, hMesh);
    ctx.space.stageGroup.add(hGroup);
    hSpawnT = 0;
  };

  // --------------------------------------------------------------------------- Beat 2: Interactive Topology Monitor
  const SCALE = 3.35;
  const nJz4 = jz4.atoms.length;
  const jz4Coords = new Float32Array(nJz4 * 3);
  const jz4Elems = jz4.atoms.map((a) => a.elem);
  const jz4FlatBonds: number[] = [];
  const adj = new Map<number, Set<number>>();
  for (let i = 0; i < nJz4; i++) adj.set(i, new Set());
  for (const b of jz4.bonds) {
    jz4FlatBonds.push(b.a[0], b.a[1]);
    adj.get(b.a[0])?.add(b.a[1]);
    adj.get(b.a[1])?.add(b.a[0]);
  }
  jz4.atoms.forEach((a, i) => {
    jz4Coords[i * 3] = a.local[0] * SCALE;
    jz4Coords[i * 3 + 1] = a.local[1] * SCALE;
    jz4Coords[i * 3 + 2] = a.local[2] * SCALE;
  });

  const idxOf = (name: string): number => jz4.atoms.findIndex((a) => a.name === name);
  const CANON = [idxOf('C12'), idxOf('C13'), idxOf('C14'), idxOf('C4')];

  const atomVec = (i: number): THREE.Vector3 =>
    new THREE.Vector3(jz4Coords[i * 3], jz4Coords[i * 3 + 1], jz4Coords[i * 3 + 2]);

  // Compute 1-4 pair partner set for quick neighbor hints in `[ pairs ]`
  const pairNeighbors = new Map<number, Set<number>>();
  for (let i = 0; i < nJz4; i++) pairNeighbors.set(i, new Set());
  for (const [a, b] of jz4.pairs) {
    pairNeighbors.get(a)?.add(b);
    pairNeighbors.get(b)?.add(a);
  }

  let topoGroup: THREE.Group | null = null;
  let topoSticks: StickAssembly | null = null;
  let outlineGroup: THREE.Group | null = null;
  let monitorEl: HTMLElement | null = null;
  let potPlot: PotentialPlotHandle | null = null;
  let potKind: PotentialKind | null = null;
  let activeKey: TopolSectionKey = 'dihedrals';
  let selectedAtoms: number[] = [];
  let autoSpin = true;

  // Floating 3D atom tags (name, type, charge, mass) projected next to each clicked atom
  let labelsLayer: HTMLDivElement | null = null;
  let atomTags: { idx: number; el: HTMLDivElement; w: number; h: number }[] = [];
  const fmtSigned = (v: number, dec: number): string => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(dec).replace('.', ',')}`;
  const fmtMass = (m: number): string => (m >= 10 ? m.toFixed(2) : m.toFixed(3)).replace('.', ',');

  const rebuildAtomTags = (): void => {
    if (!labelsLayer) return;
    labelsLayer.replaceChildren();
    atomTags = selectedAtoms.map((idx, k) => {
      const a = jz4.atoms[idx];
      const tag = document.createElement('div');
      tag.className = 'atom-tag';
      const head = document.createElement('div');
      head.className = 'atom-tag-head';
      const n = document.createElement('span');
      n.className = 'atom-tag-idx';
      n.textContent = String(k + 1);
      const name = document.createElement('strong');
      name.className = 'atom-tag-name';
      name.textContent = a.name;
      const type = document.createElement('span');
      type.className = 'atom-tag-type';
      type.textContent = a.type;
      head.append(n, name, type);
      const meta = document.createElement('div');
      meta.className = 'atom-tag-meta';
      meta.textContent = `q = ${fmtSigned(a.charge, 3)} e · m = ${fmtMass(a.mass)} u`;
      tag.append(head, meta);
      labelsLayer!.append(tag);
      return { idx, el: tag, w: tag.offsetWidth, h: tag.offsetHeight };
    });
  };

  const tagCenter = new THREE.Vector3();
  const tagAtom = new THREE.Vector3();
  /** Project every tag next to its atom, pushed radially outward from the molecule centre, then de-overlap. */
  const layoutAtomTags = (ctx: AppContext): void => {
    if (!topoGroup || atomTags.length === 0) return;
    const cam = ctx.space.camera;
    cam.updateMatrixWorld();
    topoGroup.updateMatrixWorld();
    const W = window.innerWidth;
    const H = window.innerHeight;
    tagCenter.set(0, 0, 0).applyMatrix4(topoGroup.matrixWorld).project(cam);
    const cx = (tagCenter.x * 0.5 + 0.5) * W;
    const cy = (-tagCenter.y * 0.5 + 0.5) * H;
    const placed = atomTags.map((t) => {
      tagAtom.copy(atomVec(t.idx)).applyMatrix4(topoGroup!.matrixWorld).project(cam);
      const px = (tagAtom.x * 0.5 + 0.5) * W;
      const py = (-tagAtom.y * 0.5 + 0.5) * H;
      let dx = px - cx;
      let dy = py - cy;
      const len = Math.hypot(dx, dy);
      if (len < 1e-3) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
      const ax = px + dx * 28;
      const ay = py + dy * 28;
      const lx = dx >= 0 ? ax : ax - t.w;
      return { t, lx, ly: ay - t.h / 2, hidden: tagAtom.z > 1 };
    });
    // tiny 2-pass vertical separation (≥ 38 px when tags share a column) so 4 dihedral labels never overlap
    for (let pass = 0; pass < 2; pass++) {
      placed.sort((a, b) => a.ly - b.ly);
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const A = placed[i];
          const B = placed[j];
          if (Math.abs(A.lx - B.lx) < 140 && B.ly - A.ly < 38) {
            const push = (38 - (B.ly - A.ly)) / 2;
            A.ly -= push;
            B.ly += push;
          }
        }
      }
    }
    // keep every tag inside the free 3D zone between the story card and the right dock
    const cardRight = document.querySelector('.story-card')?.getBoundingClientRect().right ?? 0;
    const dock = document.querySelector('.dock-right');
    const dockLeft = dock && dock.childElementCount > 0 ? dock.getBoundingClientRect().left : W;
    for (const p of placed) {
      const lx = Math.min(Math.max(p.lx, cardRight + 6), Math.max(cardRight + 6, dockLeft - 6 - p.t.w));
      p.t.el.hidden = p.hidden;
      p.t.el.style.transform = `translate3d(${Math.round(lx)}px, ${Math.round(p.ly)}px, 0)`;
    }
  };

  const disposeMonitor = (ctx: AppContext): void => {
    rig.picker.setCustomAtomPicker(null, null);
    potPlot?.dispose();
    potPlot = null;
    potKind = null;
    labelsLayer?.remove();
    labelsLayer = null;
    atomTags = [];
    if (monitorEl) {
      monitorEl.remove();
      monitorEl = null;
    }
    if (topoGroup) {
      topoGroup.removeFromParent();
      disposeObject(topoGroup);
      topoGroup = null;
      topoSticks = null;
      outlineGroup = null;
    }
    ctx.hud.mathSlot.replaceChildren();
    ctx.hud.controlsSlot.replaceChildren();
  };

  // Match selected atom tuple against real JZ4 topology directives
  const matchDirectiveEntry = (key: TopolSectionKey, sel: number[]): string | null => {
    if (key === 'atoms' && sel.length === 1) {
      const a = jz4.atoms[sel[0]];
      return `; nr  type  res  atom   charge     mass\n  ${String(a.i + 1).padStart(2)}  ${a.type.padEnd(4)}  JZ4  ${a.name.padEnd(4)}  ${a.charge.toFixed(4).padStart(8)}  ${a.mass.toFixed(3)}`;
    }
    if (key === 'bonds' && sel.length === 2) {
      const [u, v] = sel;
      const b = jz4.bonds.find((x) => (x.a[0] === u && x.a[1] === v) || (x.a[0] === v && x.a[1] === u));
      if (!b) return null;
      return `; ai  aj  funct   r0 (nm)       k_b\n  ${String(u + 1).padStart(2)}  ${String(v + 1).padStart(2)}    ${b.funct}    ${b.r0.toFixed(4)}   ${b.k.toExponential(3)}  ; ${jz4.atoms[u].name}–${jz4.atoms[v].name}`;
    }
    if (key === 'angles' && sel.length === 3) {
      const [u, c, v] = sel;
      const ang = jz4.angles.find(
        (x) => x.a[1] === c && ((x.a[0] === u && x.a[2] === v) || (x.a[0] === v && x.a[2] === u)),
      );
      if (!ang) return null;
      return `; ai  aj  ak  funct  θ0 (deg)     k_θ\n  ${String(u + 1).padStart(2)}  ${String(c + 1).padStart(2)}  ${String(v + 1).padStart(2)}    ${ang.funct}    ${ang.theta0.toFixed(2)}    ${ang.k.toFixed(1)}  ; ${jz4.atoms[u].name}–${jz4.atoms[c].name}–${jz4.atoms[v].name}`;
    }
    if (key === 'dihedrals' && sel.length === 4) {
      const [a, b, c, d] = sel;
      const matches = jz4.dihedrals.filter(
        (x) =>
          (x.a[0] === a && x.a[1] === b && x.a[2] === c && x.a[3] === d) ||
          (x.a[0] === d && x.a[1] === c && x.a[2] === b && x.a[3] === a),
      );
      const list = matches.length ? matches : jz4.dihedrals.filter((x) => (x.a[1] === b && x.a[2] === c) || (x.a[1] === c && x.a[2] === b)).slice(0, 2);
      if (!list.length) return null;
      const hdr = '; ai  aj  ak  al  funct  phase   k_d   n';
      const rows = list.slice(0, 2).map(
        (x) =>
          `  ${String(x.a[0] + 1).padStart(2)}  ${String(x.a[1] + 1).padStart(2)}  ${String(x.a[2] + 1).padStart(2)}  ${String(x.a[3] + 1).padStart(2)}    ${x.funct}    ${x.phase.toFixed(1).padStart(5)}  ${x.kd.toFixed(3).padStart(6)}  ${x.pn}${x.isImproper ? ' (improprio)' : ''}`,
      );
      return `${hdr}\n${rows.join('\n')}`;
    }
    if (key === 'pairs' && sel.length === 2) {
      const [u, v] = sel;
      const found = jz4.pairs.some((p) => (p[0] === u && p[1] === v) || (p[0] === v && p[1] === u));
      if (!found) return null;
      return `; ai  aj  funct  (coppia 1-4 scalata)\n  ${String(u + 1).padStart(2)}  ${String(v + 1).padStart(2)}    1   ; ${jz4.atoms[u].name} ··· ${jz4.atoms[v].name}`;
    }
    return null;
  };

  // Beat 3: PDB vs GRO scale comparison group
  let groGroup: THREE.Group | null = null;
  const disposeGro = (): void => {
    if (groGroup) {
      groGroup.removeFromParent();
      disposeObject(groGroup);
      groGroup = null;
    }
  };

  const mountTopologyMonitor = (ctx: AppContext): void => {
    disposeMonitor(ctx);
    disposeHydrogens();
    disposeGro();
    rig.setStandard3htb(false);
    autoSpin = true;

    topoGroup = new THREE.Group();
    topoSticks = createStickAssembly(jz4Coords, jz4Elems, jz4FlatBonds, {
      carbonColor: 0x94a3b8,
      atomScale: 2.25,
      bondRadius: 0.34,
    });
    outlineGroup = new THREE.Group();
    topoGroup.add(topoSticks.group, outlineGroup);
    ctx.space.stageGroup.add(topoGroup);

    labelsLayer = document.createElement('div');
    labelsLayer.className = 'atom-labels-layer';
    labelsLayer.setAttribute('aria-hidden', 'true');
    document.body.append(labelsLayer);

    // Mount sleek Monitor topol.top inside rightSlot
    monitorEl = document.createElement('div');
    monitorEl.className = 'topo-monitor glass';

    const hdr = document.createElement('div');
    hdr.className = 'topo-monitor-head';
    hdr.innerHTML =
      '<span class="topo-dot"></span><strong>MONITOR topol.top</strong><span class="topo-sub">clicca una direttiva</span>';
    monitorEl.append(hdr);

    const statusBar = document.createElement('div');
    statusBar.className = 'topo-status';
    monitorEl.append(statusBar);

    const listEl = document.createElement('div');
    listEl.className = 'topo-accordion';
    monitorEl.append(listEl);

    const readoutPre = document.createElement('pre');
    readoutPre.className = 'topo-live-entry';
    monitorEl.append(readoutPre);

    const sectionItems = new Map<TopolSectionKey, { wrapper: HTMLElement; body: HTMLElement }>();
    const sectionByKey = new Map<TopolSectionKey, TopolSection>();

    const getValidNext = (): Set<number> => {
      const sec = sectionByKey.get(activeKey);
      if (!sec || sec.clicksRequired === 0 || selectedAtoms.length >= sec.clicksRequired) return new Set();
      if (selectedAtoms.length === 0) {
        return new Set(jz4.atoms.map((_, i) => i));
      }
      if (activeKey === 'pairs') {
        return new Set(pairNeighbors.get(selectedAtoms[0]) ?? []);
      }
      const last = selectedAtoms[selectedAtoms.length - 1];
      const next = new Set<number>();
      for (const nb of adj.get(last) ?? []) {
        if (!selectedAtoms.includes(nb)) next.add(nb);
      }
      return next;
    };

    const refresh3DAndMonitor = (): void => {
      if (!topoSticks || !outlineGroup) return;
      // Clear 3D outline overlays
      while (outlineGroup.children.length > 0) {
        const ch = outlineGroup.children[0];
        outlineGroup.remove(ch);
        disposeObject(ch);
      }

      const sec = sectionByKey.get(activeKey);
      const req = sec?.clicksRequired ?? 0;
      const validNext = getValidNext();

      // Color all atoms: base CPK/slate, pulsing cyan for valid next neighbors, vivid accent for selected
      const cSel = new THREE.Color(activeKey === 'pairs' ? 0x00b894 : activeKey === 'dihedrals' ? 0xa78bfa : 0xf47230);
      const cHint = new THREE.Color(0x5fe3ff);
      jz4.atoms.forEach((a, i) => {
        if (selectedAtoms.includes(i)) {
          topoSticks!.setAtomColor(i, cSel);
          topoSticks!.setAtomScale(i, 1.42);
        } else if (selectedAtoms.length > 0 && validNext.has(i)) {
          topoSticks!.setAtomColor(i, cHint);
          topoSticks!.setAtomScale(i, 1.18);
        } else {
          topoSticks!.setAtomColor(i, new THREE.Color(a.elem === 'C' ? 0x8b96a8 : elemColor(a.elem)));
          topoSticks!.setAtomScale(i, a.elem === 'H' ? 0.88 : 1.0);
        }
      });

      // Draw partial selection chain connectors
      for (let k = 0; k + 1 < selectedAtoms.length; k++) {
        if (activeKey !== 'pairs') {
          outlineGroup.add(
            createDashedLine(atomVec(selectedAtoms[k]), atomVec(selectedAtoms[k + 1]), 0xf47230, 0.22, 0.5, 0.2),
          );
        }
      }

      // Draw completed geometric outline!
      let geomLabel = '';
      let measurement: PotentialOverride = { value: null };
      if (req > 0 && selectedAtoms.length === req) {
        if (activeKey === 'atoms') {
          const p = atomVec(selectedAtoms[0]);
          const halo = new THREE.Mesh(
            new THREE.SphereGeometry(1.55, 20, 14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.26, depthWrite: false }),
          );
          halo.position.copy(p);
          outlineGroup.add(halo);
          const a = jz4.atoms[selectedAtoms[0]];
          geomLabel = `Atomo ${a.name} · tipo ${a.type} · q = ${a.charge >= 0 ? '+' : ''}${a.charge.toFixed(3)} e`;
        } else if (activeKey === 'bonds') {
          const p1 = atomVec(selectedAtoms[0]);
          const p2 = atomVec(selectedAtoms[1]);
          outlineGroup.add(createDashedLine(p1, p2, 0xf47230, 0.34, 0.65, 0.12));
          const dA = p1.distanceTo(p2) / SCALE;
          geomLabel = `Legame ${jz4.atoms[selectedAtoms[0]].name}–${jz4.atoms[selectedAtoms[1]].name} · r = ${dA.toFixed(2)} Å`;
          const [u, v] = selectedAtoms;
          const b = jz4.bonds.find((x) => (x.a[0] === u && x.a[1] === v) || (x.a[0] === v && x.a[1] === u));
          measurement = { value: dA * 0.1, r0: b?.r0, k: b?.k };
        } else if (activeKey === 'angles') {
          const arc = createAngleArc(
            atomVec(selectedAtoms[0]),
            atomVec(selectedAtoms[1]),
            atomVec(selectedAtoms[2]),
            0x00b894,
          );
          outlineGroup.add(arc.group);
          geomLabel = `Angolo ${selectedAtoms.map((i) => jz4.atoms[i].name).join('–')} · θ = ${arc.angleDeg.toFixed(1)}°`;
          const [u, c, v] = selectedAtoms;
          const ang = jz4.angles.find(
            (x) => x.a[1] === c && ((x.a[0] === u && x.a[2] === v) || (x.a[0] === v && x.a[2] === u)),
          );
          measurement = { value: arc.angleDeg, theta0: ang?.theta0, k: ang?.k };
        } else if (activeKey === 'dihedrals') {
          const dih = createDihedralVisual(
            atomVec(selectedAtoms[0]),
            atomVec(selectedAtoms[1]),
            atomVec(selectedAtoms[2]),
            atomVec(selectedAtoms[3]),
            0xa78bfa,
          );
          outlineGroup.add(dih.group);
          geomLabel = `Diedro ${selectedAtoms.map((i) => jz4.atoms[i].name).join('–')} · φ = ${dih.dihedralDeg.toFixed(1)}°`;
          const [a, b, c, d] = selectedAtoms;
          const exact = jz4.dihedrals.find(
            (x) =>
              (x.a[0] === a && x.a[1] === b && x.a[2] === c && x.a[3] === d) ||
              (x.a[0] === d && x.a[1] === c && x.a[2] === b && x.a[3] === a),
          );
          const dd = exact ?? jz4.dihedrals.find((x) => (x.a[1] === b && x.a[2] === c) || (x.a[1] === c && x.a[2] === b));
          measurement = { value: dih.dihedralDeg, kd: dd?.kd, pn: dd?.pn, phase: dd?.phase };
        } else if (activeKey === 'pairs') {
          const p1 = atomVec(selectedAtoms[0]);
          const p2 = atomVec(selectedAtoms[1]);
          outlineGroup.add(createDashedLine(p1, p2, 0x00b894, 0.24, 0.55, 0.35));
          const dA = p1.distanceTo(p2) / SCALE;
          geomLabel = `Coppia 1–4 ${jz4.atoms[selectedAtoms[0]].name}···${jz4.atoms[selectedAtoms[1]].name} · d = ${dA.toFixed(2)} Å`;
          measurement = { value: dA * 0.1 };
        }
      }

      // Update monitor status bar & matched directive readout
      if (req === 0) {
        statusBar.innerHTML = `<span class="topo-pill">Direttiva informativa</span> ${sec?.directive ?? ''}`;
        readoutPre.textContent = sec?.snippet ?? '';
      } else if (selectedAtoms.length < req) {
        const names = selectedAtoms.map((i) => jz4.atoms[i].name).join(' → ');
        statusBar.innerHTML =
          `<span class="topo-pill active">${sec?.directive}</span> ` +
          `Clicca <strong>${req}</strong> atomi (${selectedAtoms.length}/${req})` +
          (names ? ` · <code>${names}</code>` : '');
        readoutPre.textContent = sec?.snippet ?? '';
      } else {
        statusBar.innerHTML = `<span class="topo-pill ok">✓ ${geomLabel}</span>`;
        readoutPre.textContent = matchDirectiveEntry(activeKey, selectedAtoms) ?? sec?.snippet ?? '';
      }

      // Sync the 3B1B potential curve in mathSlot: the bead sits on the EXACT measured r / θ / φ (never oscillates)
      const kind: PotentialKind | null =
        activeKey === 'bonds'
          ? 'bond'
          : activeKey === 'angles'
            ? 'angle'
            : activeKey === 'dihedrals'
              ? 'dihedral'
              : activeKey === 'pairs'
                ? 'lj'
                : null;
      if (kind === null) {
        potPlot?.dispose();
        potPlot = null;
        potKind = null;
        ctx.hud.mathSlot.replaceChildren();
      } else {
        if (!potPlot) potPlot = createPotentialPlot(ctx.hud.mathSlot, { height: 176 });
        if (potKind !== kind) {
          potPlot.setKind(kind);
          potKind = kind;
        }
        potPlot.setMeasurement(req > 0 && selectedAtoms.length === req ? measurement : { value: null });
      }

      rebuildAtomTags();
      layoutAtomTags(ctx);
    };

    const selectDirective = (key: TopolSectionKey, prefillCanon = false): void => {
      activeKey = key;
      selectedAtoms = [];
      for (const [k, item] of sectionItems) {
        const open = k === key;
        item.wrapper.classList.toggle('open', open);
        item.body.hidden = !open;
      }
      if (prefillCanon) {
        if (key === 'atoms') selectedAtoms = [CANON[0]];
        else if (key === 'bonds') selectedAtoms = [CANON[0], CANON[1]];
        else if (key === 'angles') selectedAtoms = [CANON[0], CANON[1], CANON[2]];
        else if (key === 'dihedrals') selectedAtoms = [...CANON];
        else if (key === 'pairs') selectedAtoms = [CANON[0], CANON[3]];
      }
      refresh3DAndMonitor();
    };

    for (const sec of jz4.topolSections) {
      sectionByKey.set(sec.key, sec);
      const wrap = document.createElement('div');
      wrap.className = 'topo-sec';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'topo-sec-btn';
      const badge = sec.clicksRequired > 0 ? `<span class="topo-clicks">${sec.clicksRequired} atom${sec.clicksRequired === 1 ? 'o' : 'i'}</span>` : '';
      btn.innerHTML = `<span class="topo-dir">${sec.directive}</span>${badge}`;
      const body = document.createElement('div');
      body.className = 'topo-sec-body';
      body.textContent = sec.description;
      body.hidden = true;

      btn.addEventListener('click', () => {
        ctx.audio.playClick();
        selectDirective(sec.key, false);
      });
      wrap.append(btn, body);
      listEl.append(wrap);
      sectionItems.set(sec.key, { wrapper: wrap, body });
    }

    ctx.hud.rightSlot.append(monitorEl);

    // Register individual atom clicking on the rotating 3D JZ4 molecule!
    rig.picker.setCustomAtomPicker(
      topoSticks.atomMesh,
      (atomIdx: number) => {
        const sec = sectionByKey.get(activeKey);
        const req = sec?.clicksRequired ?? 0;
        if (req === 0) {
          selectDirective('atoms', false);
        }
        const need = sectionByKey.get(activeKey)?.clicksRequired ?? 1;
        // Start fresh if already complete
        if (selectedAtoms.length >= need) selectedAtoms = [];

        const valid = getValidNext();
        if (selectedAtoms.length > 0 && !valid.has(atomIdx)) {
          // Allow clicking a new starting atom cleanly
          selectedAtoms = [atomIdx];
          ctx.audio.playAtomSelect(0);
        } else {
          selectedAtoms.push(atomIdx);
          if (selectedAtoms.length === need) ctx.audio.playChordSuccess();
          else ctx.audio.playAtomSelect(selectedAtoms.length - 1);
        }
        refresh3DAndMonitor();
      },
      (atomIdx: number) => {
        const a = jz4.atoms[atomIdx];
        return `${a.name} (${a.type}, q=${a.charge >= 0 ? '+' : ''}${a.charge.toFixed(2)})`;
      },
    );

    // Quick preset controls in left controlsSlot
    const row = createBtnRow(ctx.hud.controlsSlot);
    createActionBtn(
      row,
      'Esempio guidato (C12–C13–C14–C4)',
      () => {
        ctx.audio.playChordSuccess();
        if ((sectionByKey.get(activeKey)?.clicksRequired ?? 0) === 0) activeKey = 'dihedrals';
        selectDirective(activeKey, true);
      },
      'accent',
    );
    createActionBtn(row, 'Azzera atomi', () => {
      selectedAtoms = [];
      ctx.audio.playClick();
      refresh3DAndMonitor();
    });
    createActionBtn(row, 'Pausa rotazione', () => {
      autoSpin = !autoSpin;
      ctx.audio.playClick();
    });

    // Open `[ dihedrals ]` with canonical C12-C13-C14-C4 pre-outlined so landing view is immediately dazzling!
    selectDirective('dihedrals', true);
    ctx.setPlayPauseHandler(() => {
      autoSpin = !autoSpin;
      ctx.audio.playClick();
    });
  };

  return {
    id: '02',
    shortLabel: '02',
    title: 'La topologia della proteina',
    stationName: 'Sala Topologia',
    mood: 'topology',
    unmount: (ctx) => {
      disposeHydrogens();
      disposeMonitor(ctx);
      disposeGro();
      ctx.setPlayPauseHandler(null);
      rig.setStandard3htb(true);
    },
    update: (dt, _elapsed, ctx) => {
      if (hMesh && hBondMesh && hSpawnT < H_SPAWN_END) {
        // residue-by-residue wave: hydrogens are stored in residue order
        hSpawnT = Math.min(H_SPAWN_END, hSpawnT + dt * 0.55);
        for (let i = 0; i < nH; i++) {
          const delay = (i / nH) * 0.65;
          const p = Math.max(0, Math.min(1, (hSpawnT - delay) / 0.35));
          writeHydrogen(i, 1 - Math.pow(1 - p, 3));
        }
        hMesh.instanceMatrix.needsUpdate = true;
        hBondMesh.instanceMatrix.needsUpdate = true;
      }
      if (topoGroup && autoSpin) {
        topoGroup.rotation.y += dt * 0.32;
      }
      if (atomTags.length > 0) layoutAtomTags(ctx);
    },
    beats: [
      {
        id: 'pdb2gmx',
        title: 'pdb2gmx: da coordinate a modello fisico',
        subtitle: '1 300 atomi pesanti → 2 614 atomi totali (+1 314 idrogeni) · carica netta +6 e',
        bodyHtml:
          '<p><code>gmx pdb2gmx</code> ricostruisce tutti gli <strong>idrogeni</strong> (sfere bianco-ciano) e i relativi ' +
          '<strong>nuovi legami covalenti X–H</strong> (bastoncini ciano) sugli amminoacidi della proteina, assegna tipi atomici, ' +
          'masse e cariche di <strong>amber99sb-ildn</strong>, e genera <code>topol.top</code> e <code>posre.itp</code>.</p>' +
          '<p><strong>Regola d\'oro:</strong> campo di forze proteico e modello d\'acqua (<code>tip3p</code>) vanno sempre ' +
          'scelti in coppia.</p>',
        presenterNote:
          'Ricordare la carica netta +6 e: dovremo neutralizzarla alla pagina 04 prima di applicare l\'elettrostatica PME.',
        bombinaCmd:
          'gmx pdb2gmx -f protein.pdb \\\n            -o protein_processed.gro \\\n            -p topol.top \\\n            -i posre.itp \\\n            -ff amber99sb-ildn \\\n            -water tip3p',
        camera: pose([-26, 10, 34], [0, 0, 0], 42),
        onEnter: (ctx) => {
          disposeMonitor(ctx);
          disposeGro();
          // amino-acid sticks replace the cartoon/surface so every new X–H bond is visible
          rig.setStandard3htb(false, { showPanel: false, showSeq: false });
          mountHydrogens(ctx);
          ctx.hud.controlsSlot.replaceChildren();
          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row,
            'Riproduci aggiunta idrogeni (+1 313 H)',
            () => {
              hSpawnT = 0;
              ctx.audio.playChordSuccess();
            },
            'accent',
          );
          createActionBtn(row, 'Zoom su Gln102 (vista legami X–H)', () => {
            const [gx, gy, gz] = glnCa;
            ctx.audio.playClick();
            ctx.flyTo(pose([gx + 6, gy + 3, gz + 7], [gx, gy, gz], 36));
          });
          createCallout(
            ctx.hud.controlsSlot,
            'Output atteso: <strong>163 residui · 2 614 atomi · 7 252 diedri · carica +6,000 e</strong>.',
            'ok',
          );
        },
        onExit: (ctx) => {
          disposeHydrogens();
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
      {
        id: 'monitor',
        title: 'Monitor interattivo di topol.top',
        subtitle: 'Scegli una direttiva sul monitor a destra e clicca gli atomi in 3D!',
        bodyHtml:
          '<p>Nonostante le 25 000 righe, una topologia GROMACS usa poche direttive chiave: <code>[ atoms ]</code>, ' +
          '<code>[ bonds ]</code>, <code>[ angles ]</code>, <code>[ dihedrals ]</code> e <code>[ pairs ]</code>.</p>' +
          '<p><strong>Prova dal vivo:</strong> apri una direttiva sul <strong>Monitor</strong> a destra, poi clicca ' +
          '<strong>1, 2, 3 o 4 atomi</strong> sulla molecola 3D per evidenziarne geometria e riga corrispondente!</p>',
        presenterNote:
          'Dimostrazione clou della Sala Topologia: aprire [ dihedrals ] e cliccare 4 atomi consecutivi (es. C12-C13-C14-C4) oppure [ angles ] (3 atomi) e [ pairs ] (coppia 1-4).',
        bombinaCmd: "grep -n '^\\[\\|^#include' topol.top",
        camera: pose([15, 13, 33], [0, 0, 0], 42),
        onEnter: (ctx) => mountTopologyMonitor(ctx),
        onExit: (ctx) => disposeMonitor(ctx),
      },
      {
        id: 'gro',
        title: 'Formato .gro e vincoli posre.itp',
        subtitle: 'Nanometri (×0,1 rispetto al PDB), conteggio atomi e vettori di scatola',
        bodyHtml:
          '<ul>' +
          '<li><strong>Unità:</strong> il PDB usa ångström (Å), il <code>.gro</code> usa <strong>nanometri (nm)</strong> — un fattore 10!</li>' +
          '<li><strong>Riga 2 e ultima riga:</strong> contengono il numero esatto di atomi e i vettori della scatola.</li>' +
          '<li><strong><code>posre.itp</code>:</strong> molla da <code>1000 kJ mol⁻¹ nm⁻²</code> su ogni atomo pesante (usata in equilibratura).</li>' +
          '</ul>',
        presenterNote:
          'Avvertire che nella pagina 03 modificheranno un file .gro a mano: la riga 2 deve coincidere esattamente col numero di atomi.',
        bombinaCmd: 'head -3 protein_processed.gro\ntail -2 protein_processed.gro\nhead -8 posre.itp',
        camera: pose([42, 16, 56]),
        onEnter: (ctx) => {
          disposeMonitor(ctx);
          disposeHydrogens();
          rig.setStandard3htb(true, { showPanel: true, showSeq: true });
          rig.viewer.setSurfaceVisible(true);
          ctx.hud.controlsSlot.replaceChildren();
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>PDB:</strong> <code>23.412 Å</code> → <strong>GRO:</strong> <code>2.341 nm</code> · Le traiettorie finali si salvano in binario compresso <code>.xtc</code>.',
            'info',
          );
        },
        onExit: (ctx) => {
          disposeGro();
          ctx.hud.controlsSlot.replaceChildren();
        },
      },
    ],
  };
}
