/**
 * High-level interactive 3HTB (T4 lysozyme L99A/M102Q) + JZ4 viewer:
 * cartoon, Fresnel surface, ligand/mutation/pocket sticks, selection and interactions.
 */
import * as THREE from 'three';
import type { Htb3CrystalData, Jz4FullData, SsCode, SurfaceEntry } from '../data/types';
import type { CameraPose } from '../engine/StoryEngine';
import {
  CartoonRibbon, ELEM_COLOR, createDashedLine, createFresnelSurface, createStickAssembly, disposeObject,
  type StickAssembly,
} from './primitives';

/** PDB residue id (1..163), the JZ4 ligand, or nothing. */
export type SelectionTarget = number | 'JZ4' | null;

const SS_COLOR: Record<SsCode, number> = { H: 0xcbd5e1, E: 0x93c5fd, C: 0x94a3b8 };
const COBALT = 0x257de0;
const POCKET_GREY = 0x94a3b8;
const JZ4_ORANGE = 0xf47230;
const EMERALD = 0x10b981;
const GOLD = 0xf2c14e;
const SEL_CYAN = 0x22d3ee;
const SEL_LINE = 0x67e8f9;
const MUTATED = new Set([99, 102]);
const CONTACT_CUTOFF = 4.0;
const HYDRO_CUTOFF = 4.2;
const FOCUS_DIST = 16;

interface AtomSubset {
  coords: Float32Array;
  elems: string[];
  resIds: number[];
  bonds: number[];
}

const isHeavy = (e: string): boolean => e.trim().toUpperCase() !== 'H';
const isCarbon = (e: string): boolean => e.trim().toUpperCase() === 'C';

export class ProteinViewer {
  readonly root = new THREE.Group();
  readonly ribbon: CartoonRibbon;
  readonly surface: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly jz4Sticks: StickAssembly;
  readonly mutatedSticks: StickAssembly;
  readonly pocketSticks: StickAssembly;
  readonly selectedGroup = new THREE.Group();
  readonly hbondGroup = new THREE.Group();
  readonly hydroGroup = new THREE.Group();

  private readonly crystal: Htb3CrystalData;
  private readonly resIdToIdx = new Map<number, number>();
  private readonly protCoords: Float32Array;
  private readonly jz4Coords: Float32Array;
  private readonly jz4Elems: string[];
  private readonly jz4Heavy: number[] = [];
  private readonly mutatedSub: AtomSubset;
  private readonly pocketSub: AtomSubset;
  private readonly center = new THREE.Vector3();
  private readonly boundRadius: number;
  private selected: SelectionTarget = null;
  private hovered: SelectionTarget = null;

  constructor(crystal: Htb3CrystalData, jz4: Jz4FullData, surfaceEntry: SurfaceEntry) {
    this.crystal = crystal;
    this.root.name = 'protein-3htb';
    this.protCoords = Float32Array.from(crystal.atoms.coords);

    // ---- cartoon
    const res = crystal.residues;
    const ca = new Float32Array(res.length * 3);
    res.forEach((r, i) => {
      this.resIdToIdx.set(r.id, i);
      ca.set(r.ca, i * 3);
      this.center.add(new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]));
    });
    this.center.divideScalar(Math.max(1, res.length));
    let rMax = 0;
    for (const r of res) rMax = Math.max(rMax, this.center.distanceTo(new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2])));
    this.boundRadius = rMax + 4;
    const baseColors = res.map((r) => new THREE.Color(MUTATED.has(r.id) ? COBALT : SS_COLOR[r.ss]));
    this.ribbon = new CartoonRibbon(ca, res.map((r) => r.ss), baseColors);

    // ---- surface
    this.surface = createFresnelSurface(surfaceEntry, 0x9cc3ff, 0.42);
    this.surface.visible = true;

    // ---- JZ4 (protein frame)
    this.jz4Coords = new Float32Array(jz4.atoms.length * 3);
    this.jz4Elems = jz4.atoms.map((a) => a.elem);
    const idxOf = new Map<number, number>();
    jz4.atoms.forEach((a, k) => {
      this.jz4Coords.set(a.inProt, k * 3);
      idxOf.set(a.i, k);
      if (isHeavy(a.elem)) this.jz4Heavy.push(k);
    });
    const jzBonds: number[] = [];
    for (const b of jz4.bonds) jzBonds.push(idxOf.get(b.a[0]) ?? b.a[0], idxOf.get(b.a[1]) ?? b.a[1]);
    this.jz4Sticks = createStickAssembly(this.jz4Coords, this.jz4Elems, jzBonds, {
      carbonColor: JZ4_ORANGE, atomScale: 1.05, bondRadius: 0.16, emissive: 0x7c2d12,
    });
    jz4.atoms.forEach((a, k) => {
      if (a.name === 'OAB') this.jz4Sticks.setAtomColor(k, new THREE.Color(ELEM_COLOR.O));
      else if (a.name === 'H11') this.jz4Sticks.setAtomColor(k, new THREE.Color(EMERALD));
    });
    this.jz4Sticks.group.name = 'jz4';

    // ---- mutated + pocket residues
    const pocketSet = new Set(res.filter((r) => r.inPocket).map((r) => r.id));
    this.mutatedSub = this.subset((id) => MUTATED.has(id));
    this.mutatedSticks = createStickAssembly(this.mutatedSub.coords, this.mutatedSub.elems, this.mutatedSub.bonds, {
      carbonColor: COBALT, emissive: 0x0b3d91,
    });
    this.mutatedSticks.group.name = 'mutated';
    this.pocketSub = this.subset((id) => pocketSet.has(id) && !MUTATED.has(id));
    this.pocketSticks = createStickAssembly(this.pocketSub.coords, this.pocketSub.elems, this.pocketSub.bonds, {
      carbonColor: POCKET_GREY, atomScale: 0.85, bondRadius: 0.11,
    });
    this.pocketSticks.group.name = 'pocket';
    this.pocketSticks.group.visible = false;

    // ---- interactions
    this.buildHBond(jz4.atoms.findIndex((a) => a.name === 'OAB'));
    this.buildHydro(pocketSet);
    this.hbondGroup.name = 'hbonds';
    this.hydroGroup.name = 'hydrophobic';
    this.hydroGroup.visible = false;
    this.selectedGroup.name = 'selection';

    this.root.add(
      this.ribbon.mesh, this.surface, this.jz4Sticks.group, this.mutatedSticks.group, this.pocketSticks.group,
      this.selectedGroup, this.hbondGroup, this.hydroGroup,
    );
  }

  // --------------------------------------------------------------------------- picking
  getPickables(): THREE.Object3D[] {
    return [this.ribbon.mesh, this.jz4Sticks.atomMesh, this.mutatedSticks.atomMesh, this.pocketSticks.atomMesh];
  }

  resolveHit(hit: THREE.Intersection): SelectionTarget {
    const obj = hit.object;
    if (!this.isShown(obj)) return null;
    if (obj === this.ribbon.mesh) {
      if (hit.faceIndex == null) return null;
      const idx = this.ribbon.faceToResIdx[hit.faceIndex];
      return this.crystal.residues[idx]?.id ?? null;
    }
    const id = hit.instanceId;
    if (id === undefined) return null;
    if (obj === this.jz4Sticks.atomMesh) return 'JZ4';
    if (obj === this.mutatedSticks.atomMesh) return this.mutatedSub.resIds[id] ?? null;
    if (obj === this.pocketSticks.atomMesh) return this.pocketSub.resIds[id] ?? null;
    return null;
  }

  selectResidue(target: SelectionTarget): void {
    this.selected = target;
    this.clearSelection();
    this.syncHighlight();
    if (target !== null) this.populateSelection(target);
  }

  hoverResidue(target: SelectionTarget): void {
    if (target === this.hovered) return;
    const wasJz4 = this.hovered === 'JZ4';
    this.hovered = target;
    this.syncHighlight();
    if (wasJz4 !== (target === 'JZ4')) {
      const s = target === 'JZ4' ? 1.15 : 1;
      for (let i = 0; i < this.jz4Sticks.atomCount; i++) this.jz4Sticks.setAtomScale(i, s);
    }
  }

  getSelected(): SelectionTarget {
    return this.selected;
  }

  /** Camera pose (world frame) ~16 Å out along the radial vector through the target. */
  getFocusPose(target: SelectionTarget): CameraPose {
    const focus = new THREE.Vector3();
    const dir = new THREE.Vector3();
    let dist = FOCUS_DIST;
    if (target === null) {
      focus.copy(this.center);
      dir.set(0, 0.2, 1);
      dist = this.boundRadius * 2.6;
    } else {
      const pts = target === 'JZ4' ? this.jz4Points() : this.residuePoints(target);
      if (pts.length > 0) {
        pts.forEach((p) => focus.add(p));
        focus.divideScalar(pts.length);
      } else focus.copy(this.center);
      dir.subVectors(focus, this.center);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    }
    dir.normalize();
    const pos = focus.clone().addScaledVector(dir, dist);
    this.root.updateWorldMatrix(true, false);
    this.root.localToWorld(pos);
    this.root.localToWorld(focus);
    return { pos: [pos.x, pos.y, pos.z], target: [focus.x, focus.y, focus.z] };
  }

  // --------------------------------------------------------------------------- visibility
  setSurfaceVisible(v: boolean): void {
    this.surface.visible = v;
  }

  setCartoonVisible(v: boolean): void {
    this.ribbon.mesh.visible = v;
  }

  setPocketVisible(v: boolean): void {
    this.pocketSticks.group.visible = v;
  }

  setInteractionsVisible(hb: boolean, hydro: boolean): void {
    this.hbondGroup.visible = hb;
    this.hydroGroup.visible = hydro;
  }

  getVisibilityState(): { surface: boolean; cartoon: boolean; pocket: boolean; hbonds: boolean; hydro: boolean } {
    return {
      surface: this.surface.visible,
      cartoon: this.ribbon.mesh.visible,
      pocket: this.pocketSticks.group.visible,
      hbonds: this.hbondGroup.visible,
      hydro: this.hydroGroup.visible,
    };
  }

  dispose(): void {
    this.clearSelection();
    this.ribbon.dispose();
    this.surface.geometry.dispose();
    this.surface.material.dispose();
    this.jz4Sticks.dispose();
    this.mutatedSticks.dispose();
    this.pocketSticks.dispose();
    disposeObject(this.hbondGroup);
    disposeObject(this.hydroGroup);
    this.root.clear();
    this.root.removeFromParent();
  }

  // --------------------------------------------------------------------------- internals
  private subset(pred: (resId: number) => boolean): AtomSubset {
    const { resId, elem, coords } = this.crystal.atoms;
    const map = new Int32Array(resId.length).fill(-1);
    const out: AtomSubset = { coords: new Float32Array(0), elems: [], resIds: [], bonds: [] };
    const xyz: number[] = [];
    for (let i = 0; i < resId.length; i++) {
      if (!pred(resId[i]) || !isHeavy(elem[i])) continue;
      map[i] = out.elems.length;
      out.elems.push(elem[i]);
      out.resIds.push(resId[i]);
      xyz.push(coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2]);
    }
    const b = this.crystal.bonds;
    for (let k = 0; k + 1 < b.length; k += 2) {
      const i = map[b[k]] ?? -1;
      const j = map[b[k + 1]] ?? -1;
      if (i >= 0 && j >= 0) out.bonds.push(i, j);
    }
    out.coords = Float32Array.from(xyz);
    return out;
  }

  private protAtom(i: number): THREE.Vector3 {
    const c = this.protCoords;
    return new THREE.Vector3(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
  }

  private jz4Atom(k: number): THREE.Vector3 {
    const c = this.jz4Coords;
    return new THREE.Vector3(c[k * 3], c[k * 3 + 1], c[k * 3 + 2]);
  }

  private jz4Points(): THREE.Vector3[] {
    return this.jz4Heavy.map((k) => this.jz4Atom(k));
  }

  private residuePoints(resId: number): THREE.Vector3[] {
    const { resId: ids, elem } = this.crystal.atoms;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < ids.length; i++) if (ids[i] === resId && isHeavy(elem[i])) pts.push(this.protAtom(i));
    if (pts.length === 0) {
      const r = this.crystal.residues[this.resIdToIdx.get(resId) ?? -1];
      if (r) pts.push(new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]));
    }
    return pts;
  }

  private buildHBond(oab: number): void {
    const { resId, name } = this.crystal.atoms;
    const oe1 = resId.findIndex((id, i) => id === 102 && name[i] === 'OE1');
    if (oab < 0 || oe1 < 0) return;
    this.hbondGroup.add(createDashedLine(this.jz4Atom(oab), this.protAtom(oe1), EMERALD, 0.07, 0.22, 0.14));
  }

  private buildHydro(pocketSet: Set<number>): void {
    const { resId, elem } = this.crystal.atoms;
    const jzC = this.jz4Heavy.filter((k) => isCarbon(this.jz4Elems[k])).map((k) => this.jz4Atom(k));
    for (let i = 0; i < resId.length; i++) {
      if (!pocketSet.has(resId[i]) || !isCarbon(elem[i])) continue;
      const p = this.protAtom(i);
      for (const q of jzC) if (p.distanceTo(q) < HYDRO_CUTOFF) this.hydroGroup.add(createDashedLine(q, p, GOLD, 0.04, 0.18, 0.14));
    }
  }

  private populateSelection(target: Exclude<SelectionTarget, null>): void {
    let pts: THREE.Vector3[];
    if (target === 'JZ4') pts = this.jz4Points();
    else {
      if (!this.resIdToIdx.has(target)) return;
      const sub = this.subset((id) => id === target);
      if (sub.elems.length === 0) return;
      const sticks = createStickAssembly(sub.coords, sub.elems, sub.bonds, {
        carbonColor: SEL_CYAN, atomScale: 1.18, bondRadius: 0.17, emissive: 0x0e7490,
      });
      this.selectedGroup.add(sticks.group);
      pts = this.residuePoints(target);
    }
    if (pts.length === 0) return;

    // translucent halo
    const centroid = new THREE.Vector3();
    pts.forEach((p) => centroid.add(p));
    centroid.divideScalar(pts.length);
    const radius = pts.reduce((m, p) => Math.max(m, p.distanceTo(centroid)), 0) + 1.1;
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 32, 24),
      new THREE.MeshBasicMaterial({
        color: SEL_CYAN, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    );
    halo.position.copy(centroid);
    this.selectedGroup.add(halo);

    // contacts ≤ 4.0 Å to other residues (excluding covalent neighbours i±1) and to JZ4
    const { resId, elem } = this.crystal.atoms;
    for (let j = 0; j < resId.length; j++) {
      if (!isHeavy(elem[j]) || (typeof target === 'number' && Math.abs(resId[j] - target) <= 1)) continue;
      const q = this.protAtom(j);
      for (const p of pts) if (p.distanceTo(q) <= CONTACT_CUTOFF) this.selectedGroup.add(createDashedLine(p, q, SEL_LINE, 0.035));
    }
    if (typeof target === 'number') {
      for (const q of this.jz4Points()) {
        for (const p of pts) if (p.distanceTo(q) <= CONTACT_CUTOFF) this.selectedGroup.add(createDashedLine(p, q, SEL_LINE, 0.035));
      }
    }
  }

  private clearSelection(): void {
    disposeObject(this.selectedGroup);
    this.selectedGroup.clear();
  }

  private syncHighlight(): void {
    const toIdx = (t: SelectionTarget): number | null => (typeof t === 'number' ? this.resIdToIdx.get(t) ?? null : null);
    this.ribbon.setHighlight(toIdx(this.selected), toIdx(this.hovered));
  }

  private isShown(obj: THREE.Object3D): boolean {
    for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
      if (!o.visible) return false;
      if (o === this.root) return true;
    }
    return true;
  }
}
