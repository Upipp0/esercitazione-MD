/**
 * Chapter Extra — Cupola di Bio-Modellazione (lipasi di Mucor javanicus, MJL):
 *   Beat 1: precursor 395 aa → mature 268 aa cropping (3D propeptide tail + synced SequenceBar)
 *   Beat 2: live Closed (SW02 / 1LGY) ↔ Open (SW03 / 4TGL) lid morph with cross-faded Fresnel surfaces
 *   Beat 3: model chemistry — His144 HIP/HID auto-protonation bug, His256 HID relay, 3 CYX bridges
 *   Beat 4: staged MD relaxation, template-bias control and downstream pipeline
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { CartoonRibbon, createFresnelSurface, createStickAssembly, disposeObject } from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import type { SpecimenInfo, SpecimenKind } from '../mol/Picking';
import type { SequenceItem } from '../mol/SequenceBar';
import type { MjlKeyGroup, MjlResidue } from '../data/types';
import { createMetricCounter, mountFormula } from '../math3b1b/MathOverlay';
import { createActionBtn, createBtnRow, createCallout, createSlider, createToggleBtn, pose } from './shared';
import type { SharedRig } from './shared';

type MetricHandle = ReturnType<typeof createMetricCounter>;
type V3 = [number, number, number];

// ----------------------------------------------------------------------------- helpers
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function disposeDeep(obj: THREE.Object3D): void {
  obj.removeFromParent();
  disposeObject(obj);
  obj.traverse((o) => {
    if (o instanceof THREE.Line || o instanceof THREE.Points) {
      o.geometry.dispose();
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m.dispose();
    }
  });
}

function mountGlassCard(parent: HTMLElement, title: string, sub: string): { card: HTMLDivElement; body: HTMLDivElement } {
  const card = document.createElement('div');
  card.className = 'topo-monitor glass plot-card';
  const head = document.createElement('div');
  head.className = 'topo-monitor-head';
  const dot = document.createElement('span');
  dot.className = 'topo-dot';
  const t = document.createElement('span');
  t.textContent = title;
  const s = document.createElement('span');
  s.className = 'topo-sub';
  s.textContent = sub;
  head.append(dot, t, s);
  const body = document.createElement('div');
  body.className = 'plot-card-body';
  card.append(head, body);
  parent.append(card);
  return { card, body };
}

const fmt = (v: number, d: number): string => v.toFixed(d).replace('.', ',');
const smooth = (t: number): number => t * t * (3 - 2 * t);
const toArr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

interface DashPool {
  mesh: THREE.InstancedMesh;
  set(p1: THREE.Vector3, p2: THREE.Vector3): void;
}

function createDashPool(colorHex: number, radius = 0.07, maxDash = 32, dashLen = 0.26, gapLen = 0.16): DashPool {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false });
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1, 8), mat, maxDash);
  mesh.count = 0;
  mesh.frustumCulled = false;
  const dir = new THREE.Vector3();
  const c = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const m4 = new THREE.Matrix4();
  return {
    mesh,
    set(p1, p2) {
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (len < 1e-4) {
        mesh.count = 0;
        return;
      }
      dir.divideScalar(len);
      let period = dashLen + gapLen;
      let d = Math.min(dashLen, len);
      let n = Math.max(1, Math.floor((len + gapLen) / period));
      if (n > maxDash) {
        n = maxDash;
        period = (len + gapLen) / maxDash;
        d = period * 0.62;
      }
      const offset = Math.max(0, (len - (n * period - (period - d))) / 2);
      q.setFromUnitVectors(Y_AXIS, dir);
      s.set(1, d, 1);
      for (let k = 0; k < n; k++) {
        c.copy(p1).addScaledVector(dir, offset + k * period + d / 2);
        mesh.setMatrixAt(k, m4.compose(c, q, s));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function setRod(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.divideScalar(len));
  mesh.scale.set(r, Math.max(len, 1e-4), r);
}

// ----------------------------------------------------------------------------- constants
const SS_COLOR: Record<'H' | 'E' | 'C', number> = { H: 0xcbd5e1, E: 0x93c5fd, C: 0x94a3b8 };
const SS_LABEL: Record<'H' | 'E' | 'C', string> = { H: 'α-elica', E: 'β-foglietto', C: 'Coil / ansa' };
const LID_CLOSED = new THREE.Color(0xf47230);
const LID_OPEN = new THREE.Color(0x38bdf8);
const TRIAD_C = new THREE.Color(0x00e6ac);
const SS_GOLD = new THREE.Color(0xf2c14e);
const HIS_PINK = new THREE.Color(0xff7ab6);
const CRIMSON = new THREE.Color(0xec4647);
const SURF_OPACITY = 0.34;
const SASA_CLOSED = 0.6;
const SASA_OPEN = 28.4;

const AA_IT: Record<string, [string, Exclude<SpecimenKind, 'mutato' | 'ligando'>]> = {
  ALA: ['Alanina', 'idrofobico'], VAL: ['Valina', 'idrofobico'], LEU: ['Leucina', 'idrofobico'],
  ILE: ['Isoleucina', 'idrofobico'], MET: ['Metionina', 'idrofobico'], PHE: ['Fenilalanina', 'idrofobico'],
  TRP: ['Triptofano', 'idrofobico'], PRO: ['Prolina', 'idrofobico'], GLY: ['Glicina', 'idrofobico'],
  CYS: ['Cisteina', 'polare'], CYX: ['Cisteina (CYX)', 'polare'], SER: ['Serina', 'polare'], THR: ['Treonina', 'polare'],
  ASN: ['Asparagina', 'polare'], GLN: ['Glutammina', 'polare'], TYR: ['Tirosina', 'polare'],
  HIS: ['Istidina', 'basico'], HID: ['Istidina', 'basico'], HIE: ['Istidina', 'basico'], HIP: ['Istidina', 'basico'],
  LYS: ['Lisina', 'basico'], ARG: ['Arginina', 'basico'], ASP: ['Aspartato', 'acido'], GLU: ['Glutammato', 'acido'],
};

const GOLDEN_RULES =
  '<strong>4 regole d\'oro della modellazione proteica</strong><ol class="mjl-rules">' +
  '<li>Ritaglia il <strong>dominio maturo</strong>: segnale e propeptide non appartengono all\'enzima attivo.</li>' +
  '<li>Controlla lo <strong>stampo</strong>: tutti gli atomi pesanti (non solo Cα come <code>5TGL</code>) e la conformazione funzionale.</li>' +
  '<li>Fissa a mano <strong>protonazione</strong> (HID/HIE) e <strong>ponti S–S</strong> (CYX): mai fidarsi dell\'automatismo.</li>' +
  '<li>Rilassa con MD a stadi e verifica il <strong>template bias</strong> prima di docking, MetaD e QM/MM.</li></ol>';

interface MorphGroup {
  key: MjlKeyGroup;
  sticks: StickAssembly;
  closed: Float32Array;
  open: Float32Array;
  buf: Float32Array;
}

export function createChapterExtra(rig: SharedRig): ChapterDef {
  const { mjl, surfaces } = rig.data;
  const meta = mjl.meta;
  const OFFSET = meta.matureOffset;
  const residues = mjl.residues;
  const nRes = residues.length;
  const resIdx = new Map(residues.map((r, i) => [r.id, i] as const));
  const disulfPartner = new Map<number, number>();
  for (const [a, b] of meta.disulfidePairs) {
    disulfPartner.set(a, b);
    disulfPartner.set(b, a);
  }

  const caClosed = new Float32Array(nRes * 3);
  const caOpen = new Float32Array(nRes * 3);
  residues.forEach((r, i) => {
    const c = r.caClosed ?? r.caOpen ?? [0, 0, 0];
    const o = r.caOpen ?? r.caClosed ?? [0, 0, 0];
    caClosed.set(c, i * 3);
    caOpen.set(o, i * 3);
  });
  const caBuf = new Float32Array(caClosed);

  // ---------------------------------------------------------------- static geometry for camera poses
  const centroidOf = (flat: number[], filter?: (i: number) => boolean): THREE.Vector3 => {
    const c = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i * 3 + 2 < flat.length; i++) {
      if (filter && !filter(i)) continue;
      c.x += flat[i * 3];
      c.y += flat[i * 3 + 1];
      c.z += flat[i * 3 + 2];
      n++;
    }
    return n ? c.divideScalar(n) : c;
  };
  const triadCenter = centroidOf(mjl.keyAtoms.triad.open);
  const his144Center = centroidOf(mjl.keyAtoms.his144.open);
  const lidOpenC = new THREE.Vector3();
  const lidClosedC = new THREE.Vector3();
  let nLid = 0;
  residues.forEach((r, i) => {
    if (!r.isLid) return;
    lidOpenC.x += caOpen[i * 3];
    lidOpenC.y += caOpen[i * 3 + 1];
    lidOpenC.z += caOpen[i * 3 + 2];
    lidClosedC.x += caClosed[i * 3];
    lidClosedC.y += caClosed[i * 3 + 1];
    lidClosedC.z += caClosed[i * 3 + 2];
    nLid++;
  });
  if (nLid) {
    lidOpenC.divideScalar(nLid);
    lidClosedC.divideScalar(nLid);
  }
  const lidMid = lidOpenC.clone().add(lidClosedC).multiplyScalar(0.5);
  const cleftDir = lidMid.clone().add(triadCenter).normalize();
  if (!Number.isFinite(cleftDir.x) || cleftDir.lengthSq() < 0.5) cleftDir.set(0, 0.3, 1).normalize();
  const sideDir = new THREE.Vector3().crossVectors(cleftDir, Y_AXIS);
  if (sideDir.lengthSq() < 1e-4) sideDir.set(1, 0, 0);
  sideDir.normalize();
  const cleftTarget = triadCenter.clone().lerp(lidMid, 0.35);
  const camCleft = pose(
    toArr(cleftTarget.clone().addScaledVector(cleftDir, 46).addScaledVector(sideDir, 18).add(new THREE.Vector3(0, 8, 0))),
    toArr(cleftTarget),
    44,
  );
  const camChem = pose(
    toArr(triadCenter.clone().addScaledVector(cleftDir, 24).addScaledVector(sideDir, 8).add(new THREE.Vector3(0, 5, 0))),
    toArr(triadCenter),
    40,
  );

  const nterm = new THREE.Vector3(caClosed[0], caClosed[1], caClosed[2]);
  const tailDir = nterm.clone().normalize();
  if (tailDir.lengthSq() < 0.5) tailDir.set(-1, 0.2, 0).normalize();
  const tailP1 = new THREE.Vector3().crossVectors(tailDir, Y_AXIS);
  if (tailP1.lengthSq() < 1e-4) tailP1.set(1, 0, 0);
  tailP1.normalize();
  const tailP2 = new THREE.Vector3().crossVectors(tailDir, tailP1).normalize();
  const TAIL_LEN = 40;
  const tailMidPt = nterm.clone().addScaledVector(tailDir, TAIL_LEN * 0.35).multiplyScalar(0.6);
  const camSeq = pose(
    toArr(tailMidPt.clone().addScaledVector(tailP1, 86).add(new THREE.Vector3(0, 26, 0))),
    toArr(tailMidPt),
    46,
  );
  const camWide = pose([0, 30, 92], [0, 0, 0], 44);

  // ---------------------------------------------------------------- state
  let ctxRef: AppContext | null = null;
  let root: THREE.Group | null = null;
  let ribbon: CartoonRibbon | null = null;
  let triad: MorphGroup | null = null;
  let disulf: MorphGroup | null = null;
  let his144: MorphGroup | null = null;
  let lid: MorphGroup | null = null;
  let surfClosed: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  let surfOpen: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  let relayA: DashPool | null = null;
  let relayB: DashPool | null = null;
  let relayGroup: THREE.Group | null = null;
  let ssRods: THREE.Mesh[] = [];
  let ssGroup: THREE.Group | null = null;
  let tailGroup: THREE.Group | null = null;
  let tailMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  let cutRing: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial> | null = null;

  let morphT = 0;
  let morphGoal = 0;
  let surfaceOn = false;
  let hisMode = false;
  let hisBug = false;
  let showcase = false;
  let cropped = false;
  let cropAnim = 1;
  let tailClock = 0;
  let seqMode: 'precursor' | 'mature' = 'mature';
  let selId: number | null = null;
  let hoverId: number | null = null;

  // per-beat UI
  let rightCard: HTMLDivElement | null = null;
  let morphSlider: ReturnType<typeof createSlider> | null = null;
  let mRmsd: MetricHandle | null = null;
  let mSasa: MetricHandle | null = null;
  let mLen: MetricHandle | null = null;
  let cropBar: HTMLDivElement | null = null;
  let cropBtn: HTMLButtonElement | null = null;

  // ---------------------------------------------------------------- builders
  const makeGroup = (
    key: MjlKeyGroup,
    opts: { carbonColor?: number; atomScale?: number; bondRadius?: number; emissive?: number },
  ): MorphGroup => {
    const closed = Float32Array.from(key.closed);
    const open = Float32Array.from(key.open);
    const buf = new Float32Array(closed);
    const sticks = createStickAssembly(buf, key.elem, key.bonds, opts);
    return { key, sticks, closed, open, buf };
  };

  const morphGroup = (g: MorphGroup | null, t: number): void => {
    if (!g) return;
    for (let i = 0; i < g.buf.length; i++) g.buf[i] = g.closed[i] + (g.open[i] - g.closed[i]) * t;
    g.sticks.updatePositions(g.buf);
  };

  const atomIn = (g: MorphGroup | null, resId: number, name: string, out: THREE.Vector3): boolean => {
    if (!g) return false;
    for (let i = 0; i < g.key.resId.length; i++) {
      if (g.key.resId[i] === resId && g.key.name[i] === name) {
        out.set(g.buf[i * 3], g.buf[i * 3 + 1], g.buf[i * 3 + 2]);
        return true;
      }
    }
    return false;
  };

  const residueColors = (): THREE.Color[] =>
    residues.map((r) => {
      if (r.id === 144 && (hisMode || hisBug)) return (hisBug ? CRIMSON : HIS_PINK).clone();
      if (r.isTriad) return TRIAD_C.clone();
      if (r.isDisulfide) return SS_GOLD.clone();
      if (r.isLid) return LID_CLOSED.clone().lerp(LID_OPEN, morphT);
      const ss = morphT < 0.5 ? r.ssClosed : r.ssOpen;
      return new THREE.Color(SS_COLOR[ss]);
    });

  const syncSurfaces = (): void => {
    if (surfClosed) {
      const op = SURF_OPACITY * (1 - morphT);
      surfClosed.material.uniforms.uOpacity.value = op;
      surfClosed.visible = surfaceOn && op > 0.004;
    }
    if (surfOpen) {
      const op = SURF_OPACITY * morphT;
      surfOpen.material.uniforms.uOpacity.value = op;
      surfOpen.visible = surfaceOn && op > 0.004;
    }
  };

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();

  const updateRelay = (): void => {
    if (!relayA || !relayB) return;
    if (atomIn(triad, 256, 'ND1', v1)) {
      const hasD1 = atomIn(triad, 204, 'OD1', v2);
      const hasD2 = atomIn(triad, 204, 'OD2', v3);
      if (hasD1 && hasD2 && v3.distanceTo(v1) < v2.distanceTo(v1)) v2.copy(v3);
      if (hasD1 || hasD2) relayA.set(v2, v1);
    }
    if (atomIn(triad, 256, 'NE2', v1) && atomIn(triad, 145, 'OG', v2)) relayB.set(v1, v2);
  };

  const updateSsRods = (): void => {
    meta.disulfidePairs.forEach(([a, b], k) => {
      const rod = ssRods[k];
      if (!rod) return;
      if (atomIn(disulf, a, 'SG', v1) && atomIn(disulf, b, 'SG', v2)) {
        setRod(rod, v1, v2, 0.32);
        rod.visible = true;
      } else rod.visible = false;
    });
  };

  const syncMetrics = (): void => {
    mRmsd?.set(morphT * meta.lidRmsdA, 2);
    mSasa?.set(SASA_CLOSED + (SASA_OPEN - SASA_CLOSED) * smooth(morphT), 1);
  };

  const applyMorph = (t: number): void => {
    morphT = THREE.MathUtils.clamp(t, 0, 1);
    for (let i = 0; i < caBuf.length; i++) caBuf[i] = caClosed[i] + (caOpen[i] - caClosed[i]) * morphT;
    ribbon?.updateFromCA(caBuf);
    ribbon?.setBaseColors(residueColors());
    morphGroup(triad, morphT);
    morphGroup(disulf, morphT);
    morphGroup(his144, morphT);
    morphGroup(lid, morphT);
    syncSurfaces();
    updateRelay();
    updateSsRods();
    syncMetrics();
  };

  const buildTailGeometry = (clock: number): THREE.BufferGeometry => {
    const pts: THREE.Vector3[] = [];
    const N = 48;
    for (let k = 0; k <= N; k++) {
      const s = k / N;
      const amp = Math.min(1, s * 3);
      pts.push(
        nterm
          .clone()
          .addScaledVector(tailDir, s * TAIL_LEN)
          .addScaledVector(tailP1, Math.sin(s * 9 + clock * 1.7) * 3.4 * amp)
          .addScaledVector(tailP2, Math.cos(s * 7 + clock * 1.3) * 2.6 * amp),
      );
    }
    const SEG = 96;
    const RAD = 8;
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), SEG, 0.55, RAD, false);
    const count = geo.getAttribute('position').count;
    const col = new Float32Array(count * 3);
    const cA = new THREE.Color(0xf47230);
    const cB = new THREE.Color(0xec4647);
    const c = new THREE.Color();
    for (let v = 0; v < count; v++) {
      const seg = Math.floor(v / (RAD + 1));
      c.copy(cA).lerp(cB, seg / SEG);
      col[v * 3] = c.r;
      col[v * 3 + 1] = c.g;
      col[v * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };

  const buildScene = (ctx: AppContext): void => {
    root = new THREE.Group();
    root.name = 'extra-mjl';
    ribbon = new CartoonRibbon(caBuf, residues.map((r) => r.ssClosed), residueColors());
    triad = makeGroup(mjl.keyAtoms.triad, { carbonColor: 0x00b894, atomScale: 1.3, bondRadius: 0.17, emissive: 0x00b894 });
    disulf = makeGroup(mjl.keyAtoms.disulfides, { carbonColor: 0xcbd5e1, atomScale: 1.0, bondRadius: 0.14 });
    his144 = makeGroup(mjl.keyAtoms.his144, { carbonColor: 0xff7ab6, atomScale: 1.2, bondRadius: 0.15, emissive: 0xff7ab6 });
    lid = makeGroup(mjl.keyAtoms.lid, { carbonColor: 0xf47230, atomScale: 0.9, bondRadius: 0.12 });
    const gold = new THREE.Color(0xf2c14e);
    mjl.keyAtoms.disulfides.name.forEach((nm, i) => {
      if (nm !== 'SG') return;
      disulf?.sticks.setAtomScale(i, 1.45);
      disulf?.sticks.setAtomColor(i, gold);
    });
    his144.sticks.group.visible = false;
    lid.sticks.group.visible = false;

    surfClosed = createFresnelSurface(surfaces.mjlClosed, 0xf47230, SURF_OPACITY);
    surfOpen = createFresnelSurface(surfaces.mjlOpen, 0x38bdf8, SURF_OPACITY);

    relayGroup = new THREE.Group();
    relayA = createDashPool(0x00ffbb);
    relayB = createDashPool(0x00ffbb);
    relayGroup.add(relayA.mesh, relayB.mesh);
    relayGroup.visible = false;

    ssGroup = new THREE.Group();
    ssRods = meta.disulfidePairs.map(() => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 1, 14, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xf2c14e,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      ssGroup?.add(m);
      return m;
    });
    ssGroup.visible = false;

    tailGroup = new THREE.Group();
    tailMesh = new THREE.Mesh(
      buildTailGeometry(0),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.62,
        roughness: 0.5,
        emissive: 0x5a1a0a,
        emissiveIntensity: 0.6,
        depthWrite: false,
      }),
    );
    cutRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.14, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd6bc, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }),
    );
    cutRing.position.copy(nterm);
    cutRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tailDir);
    tailGroup.add(tailMesh);
    tailGroup.visible = false;

    root.add(
      ribbon.mesh,
      triad.sticks.group,
      disulf.sticks.group,
      his144.sticks.group,
      lid.sticks.group,
      relayGroup,
      ssGroup,
      surfClosed,
      surfOpen,
      tailGroup,
      cutRing,
    );
    ctx.space.stageGroup.add(root);
    applyMorph(0);
  };

  const disposeScene = (): void => {
    if (root) disposeDeep(root);
    root = null;
    ribbon = null;
    triad = null;
    disulf = null;
    his144 = null;
    lid = null;
    surfClosed = null;
    surfOpen = null;
    relayA = null;
    relayB = null;
    relayGroup = null;
    ssRods = [];
    ssGroup = null;
    tailGroup = null;
    tailMesh = null;
    cutRing = null;
  };

  // ---------------------------------------------------------------- RCSB-style picking & sequence
  const mjlInfo = (r: MjlResidue): SpecimenInfo => {
    const aa: [string, SpecimenKind] = AA_IT[r.name] ?? [r.name, 'polare'];
    const [fullName, cls] = aa;
    const ss = morphT < 0.5 ? r.ssClosed : r.ssOpen;
    let note = `Residuo ${r.id} della catena matura (precursore ${r.id + OFFSET}). Modello ${meta.closedModel} (chiuso) / ${meta.openModel} (aperto).`;
    if (r.isTriad) {
      note =
        'Triade catalitica Ser145–Asp204–His256: Asp204 orienta His256 (HID, Nδ1–H), che attiva l\'Oγ di Ser145 per l\'attacco ' +
        'nucleofilo all\'estere.';
    } else if (r.isLid) {
      note = `Elica del coperchio 83–97: si sposta di ${fmt(meta.lidRmsdA, 2)} Å (RMSD Cα) tra chiuso e aperto, scoprendo la triade.`;
    } else if (r.isDisulfide) {
      const p = disulfPartner.get(r.id);
      note = `Ponte disolfuro CYX${p !== undefined ? ` Cys${Math.min(r.id, p)}–Cys${Math.max(r.id, p)}` : ''}: conservato, ` +
        'riconosciuto da pdb2gmx («Linking CYS»).';
    } else if (r.isHis || r.hisTautomer) {
      note = `Istidina tautomero ${r.hisTautomer ?? 'HIE'} (neutra), assegnato esplicitamente per entrambi i modelli.`;
    }
    const role = r.isTriad ? ' · triade catalitica' : r.isLid ? ' · coperchio' : r.isDisulfide ? ' · ponte S–S' : '';
    return {
      id: r.id,
      title: `${r.name} ${r.id} · MJL`,
      subtitle: `${fullName}${role} · prec. ${r.id + OFFSET}`,
      code1: r.code1,
      kind: cls,
      ssLabel: SS_LABEL[ss],
      inPocket: r.isLid || r.isTriad,
      note,
    };
  };

  const syncRibbonHighlight = (): void => {
    const s = selId !== null ? resIdx.get(selId) ?? null : null;
    const h = hoverId !== null ? resIdx.get(hoverId) ?? null : null;
    ribbon?.setHighlight(s, h);
  };

  const focusPoseFor = (id: number): ReturnType<typeof pose> => {
    const i = resIdx.get(id) ?? 0;
    const local = new THREE.Vector3(caBuf[i * 3], caBuf[i * 3 + 1], caBuf[i * 3 + 2]);
    const target = root ? root.localToWorld(local.clone()) : local.clone();
    const dir = target.clone();
    if (dir.lengthSq() < 1) dir.set(0, 0.2, 1);
    dir.normalize();
    dir.y += 0.35;
    dir.normalize();
    const p = target.clone().addScaledVector(dir, 24);
    return pose(toArr(p), toArr(target), 40);
  };

  const selectResidue = (id: number | null, fly: boolean): void => {
    selId = id !== null && resIdx.has(id) ? id : null;
    syncRibbonHighlight();
    const r = selId !== null ? residues[resIdx.get(selId) ?? 0] : null;
    rig.panel.setInfo(r ? mjlInfo(r) : null);
    rig.seqBar.setSelected(selId === null ? null : seqMode === 'precursor' ? selId + OFFSET : selId);
    if (selId !== null && fly) ctxRef?.flyTo(focusPoseFor(selId), 1.2);
  };

  const matureItems = (): SequenceItem[] =>
    residues.map((r) => ({
      id: r.id,
      code1: r.code1,
      label: `${r.name} ${r.id} (prec. ${r.id + OFFSET})`,
      ss: r.ssOpen,
      inPocket: r.isLid,
      isHighlighted: r.isTriad || r.isDisulfide,
      badge: r.isTriad
        ? 'triade catalitica'
        : r.isDisulfide
          ? 'ponte S–S (CYX)'
          : r.isLid
            ? 'coperchio 83–97'
            : r.hisTautomer ?? undefined,
    }));

  const precursorItems = (): SequenceItem[] => {
    const seq = mjl.sequences.precursor;
    const out: SequenceItem[] = [];
    for (let p = 1; p <= seq.length; p++) {
      const code = seq[p - 1] ?? 'X';
      if (p <= OFFSET) {
        out.push({ id: p, code1: code, label: `${code} ${p} · segnale + propeptide`, ss: 'C', isHighlighted: true, badge: 'rimosso alla maturazione' });
        continue;
      }
      const r = residues[resIdx.get(p - OFFSET) ?? -1];
      out.push({
        id: p,
        code1: code,
        label: r ? `${r.name} ${r.id} (prec. ${p})` : `${code} prec. ${p} (non modellato)`,
        ss: r ? r.ssClosed : 'C',
        inPocket: r?.isLid ?? false,
      });
    }
    return out;
  };

  const setSeqMode = (mode: 'precursor' | 'mature'): void => {
    seqMode = mode;
    if (mode === 'precursor') {
      rig.seqBar.setItems(`Precursore MJL · ${mjl.sequences.precursorLen} aa (1–${OFFSET} segnale + propeptide)`, precursorItems());
    } else {
      rig.seqBar.setItems(`Sequenza matura MJL · res ${meta.residueRange[0]}–${meta.residueRange[1]}`, matureItems());
    }
    rig.seqBar.setSelected(selId === null ? null : mode === 'precursor' ? selId + OFFSET : selId);
  };

  const bindPicker = (): void => {
    const visible = (o: THREE.Object3D): boolean => {
      for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
      return true;
    };
    rig.picker.bindProtein(
      () => {
        const out: THREE.Object3D[] = [];
        if (ribbon) out.push(ribbon.mesh);
        for (const g of [triad, disulf, his144, lid]) if (g && visible(g.sticks.group)) out.push(g.sticks.atomMesh);
        return out;
      },
      (hit) => {
        if (ribbon && hit.object === ribbon.mesh && hit.faceIndex !== undefined && hit.faceIndex !== null) {
          return residues[ribbon.faceToResIdx[hit.faceIndex]]?.id ?? null;
        }
        for (const g of [triad, disulf, his144, lid]) {
          if (g && hit.object === g.sticks.atomMesh && hit.instanceId !== undefined) return g.key.resId[hit.instanceId] ?? null;
        }
        return null;
      },
      (t) => {
        if (t === 'JZ4') return 'MJL';
        const r = residues[resIdx.get(t) ?? -1];
        if (!r) return `Residuo ${t}`;
        const tag = r.isTriad ? ' · triade' : r.isLid ? ' · coperchio' : r.isDisulfide ? ' · CYX' : r.hisTautomer ? ` · ${r.hisTautomer}` : '';
        return `${r.name} ${r.id}${tag} (prec. ${r.id + OFFSET})`;
      },
      (t) => selectResidue(typeof t === 'number' ? t : null, typeof t === 'number'),
      (t) => {
        hoverId = typeof t === 'number' ? t : null;
        syncRibbonHighlight();
      },
    );
    rig.seqBar.onSelect((id) => {
      if (typeof id !== 'number') return;
      ctxRef?.audio.playAtomSelect(0);
      if (seqMode === 'precursor') {
        if (id <= OFFSET) {
          const code = mjl.sequences.precursor[id - 1] ?? 'X';
          selId = null;
          syncRibbonHighlight();
          rig.seqBar.setSelected(id);
          rig.panel.setInfo({
            id,
            title: `${code} ${id} · precursore MJL`,
            subtitle: 'Peptide segnale + propeptide (1–127)',
            code1: code,
            kind: 'polare',
            ssLabel: '—',
            inPocket: false,
            note: 'Rimosso durante la maturazione: non appartiene al dominio catalitico e non va incluso nel modello 3D.',
          });
          return;
        }
        selectResidue(id - OFFSET, true);
        return;
      }
      selectResidue(id, true);
    });
  };

  const showMjlPanel = (v: boolean): void => {
    rig.panel.setVisible(v);
    rig.panel.toolbar.hidden = true;
  };

  // ---------------------------------------------------------------- beat lifecycle
  const setLook = (o: { triad: boolean; disulf: boolean; his: boolean; lid: boolean; relay: boolean; ss: boolean; surface: boolean }): void => {
    if (triad) triad.sticks.group.visible = o.triad;
    if (disulf) disulf.sticks.group.visible = o.disulf;
    if (his144) his144.sticks.group.visible = o.his;
    if (lid) lid.sticks.group.visible = o.lid;
    if (relayGroup) relayGroup.visible = o.relay;
    if (ssGroup) ssGroup.visible = o.ss;
    surfaceOn = o.surface;
    syncSurfaces();
  };

  const setHisColors = (): void => {
    if (!his144) return;
    const c = new THREE.Color();
    his144.key.elem.forEach((e, i) => {
      if (e.toUpperCase() !== 'C') return;
      c.copy(hisBug ? CRIMSON : HIS_PINK);
      his144?.sticks.setAtomColor(i, c);
    });
    ribbon?.setBaseColors(residueColors());
  };

  const clearBeat = (ctx: AppContext): void => {
    if (rightCard) {
      rightCard.remove();
      rightCard = null;
    }
    morphSlider = null;
    mRmsd = null;
    mSasa = null;
    mLen = null;
    cropBar = null;
    cropBtn = null;
    ctx.setPlayPauseHandler(null);
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
    if (tailGroup) tailGroup.visible = false;
    if (cutRing) cutRing.material.opacity = 0;
    showcase = false;
    if (root) root.rotation.set(0, 0, 0);
    if (hisMode || hisBug) {
      hisMode = false;
      hisBug = false;
      setHisColors();
    }
    showMjlPanel(true);
    if (seqMode !== 'mature') setSeqMode('mature');
  };

  const goMorph = (goal: number): void => {
    morphGoal = THREE.MathUtils.clamp(goal, 0, 1);
  };

  const syncCropUi = (): void => {
    cropBar?.classList.toggle('cropped', cropped);
    if (cropBtn) cropBtn.textContent = cropped ? 'Ripristina precursore (395 aa)' : 'Ritaglia propeptide (1–127) → Catena matura 268 aa';
    mLen?.set(cropped ? mjl.sequences.matureLen : mjl.sequences.precursorLen, 0);
  };

  const buildCropBar = (parent: HTMLElement): HTMLDivElement => {
    const L = mjl.sequences.precursorLen;
    const pct = (p: number): string => `${(((p - 0.5) / L) * 100).toFixed(2)}%`;
    const wrap = document.createElement('div');
    wrap.className = 'mjl-seq-crop';
    const track = document.createElement('div');
    track.className = 'mjl-seq-track';
    const pro = document.createElement('div');
    pro.className = 'mjl-seg pro';
    pro.style.flexGrow = String(OFFSET);
    pro.textContent = `1–${OFFSET} Propeptide`;
    const mat = document.createElement('div');
    mat.className = 'mjl-seg mature';
    mat.style.flexGrow = String(L - OFFSET);
    mat.textContent = `${OFFSET + 1}–${L} Maturo (${mjl.sequences.matureLen} aa)`;
    track.append(pro, mat);
    const lidBand = document.createElement('i');
    lidBand.className = 'mjl-mk lid';
    lidBand.style.left = pct(meta.lidRange[0] + OFFSET);
    lidBand.style.width = `${(((meta.lidRange[1] - meta.lidRange[0] + 1) / L) * 100).toFixed(2)}%`;
    track.append(lidBand);
    for (const t of meta.triad) {
      const m = document.createElement('i');
      m.className = 'mjl-mk triad';
      m.style.left = pct(t + OFFSET);
      m.title = `Triade ${t} (prec. ${t + OFFSET})`;
      track.append(m);
    }
    for (const [a, b] of meta.disulfidePairs) {
      for (const c of [a, b]) {
        const m = document.createElement('i');
        m.className = 'mjl-mk ss';
        m.style.left = pct(c + OFFSET);
        m.title = `Cys${c} (ponte ${a}–${b})`;
        track.append(m);
      }
    }
    const legend = document.createElement('div');
    legend.className = 'mjl-seq-legend';
    legend.innerHTML =
      `<span><i class="mjl-sw lid"></i>Lid ${meta.lidRange[0]}–${meta.lidRange[1]}</span>` +
      `<span><i class="mjl-sw triad"></i>Triade ${meta.triad.join('/')}</span>` +
      `<span><i class="mjl-sw ss"></i>${meta.disulfidePairs.length}× S–S</span>`;
    wrap.append(track, legend);
    parent.append(wrap);
    return wrap;
  };

  const buildValidationCard = (ctx: AppContext): void => {
    const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'Validazione & controllo template bias', 'MJL · SW03');
    rightCard = card;
    const lo = 700;
    const hi = 1300;
    const bar = (label: string, a: number, b: number, cls: string): string => {
      const l = ((a - lo) / (hi - lo)) * 100;
      const w = ((b - a) / (hi - lo)) * 100;
      return (
        `<div class="mjl-sasa-row"><span class="mjl-sasa-lab">${label}</span>` +
        `<div class="mjl-sasa-track"><i class="mjl-sasa-fill ${cls}" style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%"></i></div>` +
        `<span class="mjl-sasa-val">${a}–${b} Å²</span></div>`
      );
    };
    body.innerHTML =
      '<div class="mjl-val-sec"><h4>1 · Rilassamento a stadi (323 K / 50 °C)</h4>' +
      '<div class="mjl-pipeline"><span class="mjl-pill">1000</span><span class="mjl-arrow">→</span><span class="mjl-pill">100</span>' +
      '<span class="mjl-arrow">→</span><span class="mjl-pill ok">0</span><span class="mjl-unit">kJ mol⁻¹ nm⁻²</span></div>' +
      '<p class="plot-card-cap">Vincolo <em>flat-bottom</em> <code>TRIAD_REST</code> (3 ns) + 5 ns liberi → snapshot del recettore a ' +
      '<strong>t = 3,2 ns</strong>.</p></div>' +
      '<div class="mjl-val-sec"><h4>2 · Apo 3 × 100 ns · SASA della tasca</h4>' +
      bar('SW02 chiuso', 793, 949, 'closed') +
      bar('SW03 aperto', 1118, 1246, 'open') +
      '<p class="plot-card-cap">H-bond <code>His256–Asp204</code> intatto <strong>96–99%</strong>. Apertura guidata con ' +
      '<strong>PLUMED</strong> da <code>1LGY</code> (71,5%) in 20 ns → converge allo stesso equilibrio aperto: ' +
      'nessun <em>template bias</em> da <code>4TGL</code>.</p></div>' +
      '<div class="mjl-val-sec"><h4>3 · Pipeline a valle</h4><div class="mjl-pipeline">' +
      '<span class="mjl-pill">AutoDock Vina (griglia 22 Å)</span><span class="mjl-arrow">→</span>' +
      '<span class="mjl-pill">MD olo + 2D WT-MetaD (GAFF2)</span><span class="mjl-arrow">→</span>' +
      '<span class="mjl-pill ok">QM/MM DFT (ORCA 6, r²SCAN-3c)</span></div></div>';
  };

  // ---------------------------------------------------------------- chapter
  return {
    id: 'extra',
    shortLabel: 'Extra',
    title: 'Modellazione molecolare',
    stationName: 'Cupola di Bio-Modellazione',
    mood: 'dome',
    mount: (ctx) => {
      ctxRef = ctx;
      rig.setStandard3htb(false, { showPanel: true, showSeq: true });
      rig.viewer.selectResidue(null);
      showMjlPanel(true);
      rig.panel.setInfo(null);
      morphT = 0;
      morphGoal = 0;
      surfaceOn = false;
      hisMode = false;
      hisBug = false;
      cropped = false;
      cropAnim = 1;
      selId = null;
      hoverId = null;
      buildScene(ctx);
      setSeqMode('mature');
      bindPicker();
      rig.panel.setActionHandlers(
        () => {
          ctx.audio.playClick();
          if (selId !== null) ctx.flyTo(focusPoseFor(selId), 1.2);
        },
        () => {
          ctx.audio.playClick();
          hoverId = null;
          selectResidue(null, false);
        },
      );
    },
    unmount: (ctx) => {
      clearBeat(ctx);
      disposeScene();
      rig.picker.unbindProtein();
      rig.seqBar.onSelect(null);
      rig.panel.setInfo(null);
      rig.setStandard3htb(true);
      rig.restore3htbSequence();
      rig.seqBar.setSelected(null);
      ctxRef = null;
    },
    update: (dt, elapsed) => {
      if (!root) return;
      // lid morph animation (presets)
      if (Math.abs(morphGoal - morphT) > 5e-4) {
        const next = Math.abs(morphGoal - morphT) < 2e-3 ? morphGoal : morphT + (morphGoal - morphT) * Math.min(1, dt * 2.4);
        applyMorph(next);
        morphSlider?.setValue(Number(morphT.toFixed(2)));
      }
      // propeptide tail
      if (tailGroup?.visible && tailMesh) {
        tailClock += dt;
        const old = tailMesh.geometry;
        tailMesh.geometry = buildTailGeometry(tailClock);
        old.dispose();
        if (cropped && cropAnim < 1) {
          cropAnim = Math.min(1, cropAnim + dt / 1.6);
          const e = smooth(cropAnim);
          tailGroup.position.copy(tailDir).multiplyScalar(e * 22);
          tailMesh.material.opacity = 0.62 * (1 - e);
          if (cutRing) {
            cutRing.material.opacity = 0.9 * Math.sin(Math.PI * Math.min(1, cropAnim * 1.4));
            cutRing.scale.setScalar(1 + e * 1.6);
          }
          if (cropAnim >= 1) {
            tailGroup.visible = false;
            if (cutRing) cutRing.material.opacity = 0;
          }
        }
      }
      // His144 bug pulse
      if (hisBug && his144) {
        const c = HIS_PINK.clone().lerp(CRIMSON, 0.5 + 0.5 * Math.sin(elapsed * 9));
        his144.key.elem.forEach((e, i) => {
          if (e.toUpperCase() === 'C') his144?.sticks.setAtomColor(i, c);
        });
      }
      if (showcase) root.rotation.y = Math.sin(elapsed * 0.14) * 0.6;
    },
    beats: [
      // ======================================================================= Beat 1
      {
        id: 'sequenza',
        title: 'Sequenza e ritaglio del dominio maturo: 395 → 268 aa',
        subtitle: 'Caso studio indipendente: lipasi di Mucor javanicus (MJL)',
        bodyHtml:
          '<p>Nuovo campione, non più 3HTB: la <strong>lipasi di <em>Mucor javanicus</em></strong>. UniProt fornisce il ' +
          '<strong>precursore</strong> (395 aa) con peptide segnale e propeptide <code>1–127</code>.</p>' +
          '<p>Si modella solo il <strong>dominio maturo</strong> (268 aa): ritaglia la coda!</p>',
        presenterNote:
          'Cliccare «Ritaglia»: la coda 3D si stacca e la sequenza in basso passa dal precursore alla catena matura. ' +
          'Numerazione: residuo maturo + 127 = posizione nel precursore.',
        bombinaCmd:
          "grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\\n' | wc -c\n" +
          "grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\\n' | cut -c128-395 | fold -w 60 > mjl_mature.fasta",
        camera: camSeq,
        onEnter: (ctx) => {
          clearBeat(ctx);
          goMorph(0);
          setLook({ triad: true, disulf: true, his: false, lid: false, relay: false, ss: false, surface: false });
          cropped = false;
          cropAnim = 1;
          if (tailGroup && tailMesh) {
            tailGroup.visible = true;
            tailGroup.position.set(0, 0, 0);
            tailMesh.material.opacity = 0.62;
          }
          setSeqMode('precursor');

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          mLen = createMetricCounter(strip, 'Lunghezza catena', 'aa', '#f47230');
          createMetricCounter(strip, 'Residui modellati', `aa (${meta.residueRange[0]}–${meta.residueRange[1]})`, '#38bdf8').set(nRes, 0);
          createMetricCounter(strip, 'Offset numerazione', 'prec. = maturo + 127', '#f2c14e').set(OFFSET, 0);

          cropBar = buildCropBar(ctx.hud.controlsSlot);
          const row = createBtnRow(ctx.hud.controlsSlot);
          cropBtn = createActionBtn(
            row,
            '',
            () => {
              cropped = !cropped;
              if (cropped) {
                cropAnim = 0;
                setSeqMode('mature');
                ctx.audio.playWarning();
              } else {
                cropAnim = 1;
                if (tailGroup && tailMesh) {
                  tailGroup.visible = true;
                  tailGroup.position.set(0, 0, 0);
                  tailMesh.material.opacity = 0.62;
                }
                if (cutRing) cutRing.material.opacity = 0;
                setSeqMode('precursor');
                ctx.audio.playClick();
              }
              syncCropUi();
            },
            'accent',
          );
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>Perché ritagliare?</strong> Segnale e propeptide vengono rimossi in vivo: lasciarli nel modello creerebbe una coda ' +
              'disordinata senza stampo, che falsa RMSD, carica netta e solvatazione.',
            'info',
          );
          syncCropUi();
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 2
      {
        id: 'coperchio',
        title: 'La trappola del coperchio chiuso ↔ stampo aperto 4TGL',
        subtitle: 'Morph live tra i modelli SW02 (chiuso) e SW03 (aperto)',
        bodyHtml:
          '<p>Con lo stampo chiuso <code>1LGY</code> l\'elica del <strong>coperchio 83–97</strong> copre la triade: il sito è ' +
          'inaccessibile. Lo stampo aperto <code>4TGL</code> mostra la forma attiva all\'interfaccia lipidica.</p>' +
          '<p>Trascina lo slider e guarda emergere <strong>Ser145–Asp204–His256</strong>.</p>',
        presenterNote:
          'Usare i preset Chiuso/Aperto per un\'animazione fluida; la superficie passa da arancio (chiuso) a blu (aperto). ' +
          'Sottolineare la trappola 5TGL: solo traccia Cα, inutilizzabile come stampo atomistico.',
        camera: camCleft,
        onEnter: (ctx) => {
          clearBeat(ctx);
          setLook({ triad: true, disulf: true, his: false, lid: false, relay: false, ss: false, surface: true });
          goMorph(0);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          mRmsd = createMetricCounter(strip, 'RMSD coperchio', 'Å', '#38bdf8');
          mSasa = createMetricCounter(strip, 'Ser145 Oγ SASA', 'Å²', '#00e6ac');
          syncMetrics();

          morphSlider = createSlider(
            ctx.hud.controlsSlot,
            'Conformazione coperchio: Chiuso (SW02 / 1LGY) ↔ Aperto (SW03 / 4TGL)',
            0,
            1,
            0.01,
            morphT,
            (v) => (v <= 0.01 ? 'Chiuso' : v >= 0.99 ? 'Aperto' : `${Math.round(v * 100)}%`),
            (v) => {
              morphGoal = v;
              applyMorph(v);
            },
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(row, 'Chiuso (SW02)', () => {
            goMorph(0);
            ctx.audio.playClick();
          });
          createActionBtn(
            row,
            'Aperto (SW03)',
            () => {
              goMorph(1);
              ctx.audio.playClick();
            },
            'accent',
          );
          const row2 = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(row2, 'Superficie tasca', true, (on) => {
            surfaceOn = on;
            syncSurfaces();
            ctx.audio.playClick();
          });
          createToggleBtn(row2, 'Catene laterali coperchio', false, (on) => {
            if (lid) lid.sticks.group.visible = on;
            ctx.audio.playClick();
          });
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>Trappola 5TGL:</strong> controllare sempre che lo stampo PDB contenga tutti gli atomi pesanti, non solo la ' +
              'traccia Cα come <code>5TGL</code>!',
            'warn',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 3
      {
        id: 'protonazione',
        title: 'Chimica del modello: bug His144, triade His256 HID e 3 ponti S–S',
        subtitle: 'Protonazione e disolfuri vanno fissati a mano',
        bodyHtml:
          '<p>In ciascun modello <code>pdb2gmx</code> sceglie la protonazione degli istidini dalla rete di legami H locale: ' +
          'con coperchi diversi, <strong>His144</strong> può cambiare stato e carica.</p>' +
          '<p>Nella triade, <strong>His256 (HID)</strong> fa da staffetta tra Asp204 e Ser145; i 3 ponti <strong>CYX</strong> restano.</p>',
        presenterNote:
          'Attivare il bug: His144 lampeggia in rosso. Spiegare la correzione con -his o con nomi espliciti HID/HIE nel PDB. ' +
          'Poi «3× Ponti disolfuro» e controllo con grep «Linking CYS».',
        bombinaCmd:
          'gmx pdb2gmx -f model_hid.pdb -o protein.gro -p topol.top -i posre.itp -ff amber99sb-ildn -water tip3p -ignh 2>&1 | tee pdb2gmx.log\n' +
          "grep -i 'Linking CYS' pdb2gmx.log",
        camera: camChem,
        onEnter: (ctx) => {
          clearBeat(ctx);
          goMorph(1);
          setLook({ triad: true, disulf: true, his: true, lid: false, relay: true, ss: true, surface: false });
          hisMode = true;
          hisBug = false;
          setHisColors();

          mountFormula(
            ctx.hud.mathSlot,
            '\\begin{aligned} q_{\\text{netta}} &= +3\\,e \\\\ \\text{His}109/208/218 &\\to \\text{HIE} \\\\ \\text{His}144/256 &\\to \\text{HID} \\end{aligned}',
            { reveal: true, accent: '#ff7ab6', caption: 'Tautomeri uniformi in entrambi i modelli: cariche confrontabili.' },
          );

          const row = createBtnRow(ctx.hud.controlsSlot);
          const bugCallout = createCallout(ctx.hud.controlsSlot, '', 'ok');
          const syncBug = (): void => {
            if (hisBug) {
              bugCallout.className = 'ctrl-callout tone-warn';
              bugCallout.innerHTML =
                '<strong>Bug di auto-protonazione:</strong> nel modello aperto <code>pdb2gmx</code> assegna a His144 <code>HIP</code> ' +
                '(+1) invece di <code>HID</code> (0) del chiuso, solo per l\'impaccamento diverso del coperchio → cariche nette diverse!';
            } else {
              bugCallout.className = 'ctrl-callout tone-ok';
              bugCallout.innerHTML =
                '<strong>Correzione:</strong> tautomeri espliciti e uniformi — His109/208/218 → <code>HIE</code>, His144/256 → ' +
                '<code>HID</code>: carica netta <strong>+3 e</strong> in entrambi i modelli.';
            }
          };
          createToggleBtn(
            row,
            'Simula bug auto-protonazione His144 (HIP +1 vs HID)',
            false,
            (on) => {
              hisBug = on;
              setHisColors();
              syncBug();
              if (on) {
                ctx.audio.playWarning();
                ctx.flyTo(pose(toArr(his144Center.clone().addScaledVector(cleftDir, 16).add(new THREE.Vector3(0, 5, 0))), toArr(his144Center), 38));
              } else ctx.audio.playClick();
            },
            'danger',
          );
          syncBug();
          const row2 = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(row2, 'Triade (Ser145–Asp204–His256)', () => {
            ctx.audio.playClick();
            selectResidue(256, false);
            ctx.flyTo(camChem);
          }, 'accent');
          createActionBtn(row2, '3× Ponti disolfuro (CYX)', () => {
            ctx.audio.playClick();
            selectResidue(29, false);
            ctx.flyTo(camWide);
          });
          createActionBtn(row2, 'His144', () => {
            ctx.audio.playClick();
            selectResidue(144, false);
            ctx.flyTo(pose(toArr(his144Center.clone().addScaledVector(cleftDir, 16).add(new THREE.Vector3(0, 5, 0))), toArr(his144Center), 38));
          });
          createCallout(
            ctx.hud.controlsSlot,
            '<span style="color:#00ffbb">- - -</span> Asp204 ··· His256 Nδ1–H e His256 Nε2 ··· Ser145 Oγ: la staffetta di protoni ' +
              'funziona solo con His256 <strong>HID</strong>.',
            'info',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 4
      {
        id: 'validazione',
        title: 'Rilassamento MD, controllo del template bias e pipeline a valle',
        subtitle: 'Il recettore aperto è pronto per docking, MetaD e QM/MM',
        bodyHtml:
          '<p>Il modello aperto viene rilassato con restrizioni decrescenti e validato con <strong>3 × 100 ns</strong> apo. ' +
          'Un\'apertura guidata da <code>1LGY</code> converge allo stesso stato: niente <em>template bias</em>.</p>',
        presenterNote:
          'Chiudere con le 4 regole d\'oro. Il pannello a destra riassume l\'intera validazione; ' +
          'la catena a valle porta fino al QM/MM della reazione.',
        camera: camWide,
        onEnter: (ctx) => {
          clearBeat(ctx);
          morphGoal = 1;
          applyMorph(1);
          setLook({ triad: true, disulf: true, his: false, lid: false, relay: false, ss: false, surface: true });
          showcase = true;
          showMjlPanel(false);
          buildValidationCard(ctx);
          createCallout(ctx.hud.controlsSlot, GOLDEN_RULES, 'ok');
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
