/**
 * Chapter 08 — Osservatorio 5 ns (Analisi della traiettoria):
 *   Beat 1: live 5 ns playback (84 keyframes, interpolated) + raw-PBC vs -pbc mol -center demonstration
 *   Beat 2: RMSD — Backbone → JZ4 (pose) vs JZ4 → JZ4 (internal deformation, real Horn/Kabsch superposition)
 *   Beat 3: RMSF 3D putty (radius + cobalt→white→amber scale), clickable plot ↔ 3D ↔ sequence
 *   Beat 4: live H-bond (Gln102 OE1 / Ala99 O), hydrophobic crown, 250 ps vs 5 ns, Domande di verifica
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { CartoonRibbon, createStickAssembly, disposeObject, elemColor } from '../mol/primitives';
import type { StickAssembly } from '../mol/primitives';
import { residueInfo3HTB } from '../mol/Picking';
import type { SelectionTarget } from '../mol/MolViewer';
import { createMetricCounter, mountFormula } from '../math3b1b/MathOverlay';
import { createDistributionPlot, createTimeSeriesPlot } from '../math3b1b/PlotCanvas';
import type { DistPlotHandle, TimeSeries as PlotSeries, TimeSeriesHandle } from '../math3b1b/PlotCanvas';
import type { AnalysisSummary } from '../data/types';
import { createActionBtn, createBtnRow, createCallout, createToggleBtn, nearPoint, pose } from './shared';
import type { SharedRig } from './shared';

type MetricHandle = ReturnType<typeof createMetricCounter>;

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

/** Leak-free reusable dashed line: one InstancedMesh, matrices rewritten in place. */
interface DashPool {
  mesh: THREE.InstancedMesh;
  mat: THREE.MeshBasicMaterial;
  set(p1: THREE.Vector3, p2: THREE.Vector3): void;
  hide(): void;
}

function createDashPool(colorHex: number, radius = 0.06, maxDash = 48, dashLen = 0.26, gapLen = 0.16): DashPool {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false, transparent: true, opacity: 1 });
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1, 8), mat, maxDash);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const dir = new THREE.Vector3();
  const c = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const m4 = new THREE.Matrix4();
  return {
    mesh,
    mat,
    set(p1, p2) {
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (len < 1e-4) {
        mesh.visible = false;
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
      mesh.visible = true;
    },
    hide() {
      mesh.visible = false;
    },
  };
}

/** Largest eigenpair of a symmetric 4×4 matrix (cyclic Jacobi). */
function maxEigen4(m: number[][]): number[] {
  const a = m.map((r) => r.slice());
  const v = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++) {
      for (let q = p + 1; q < 4; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < 4; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 4; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 4; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  let best = 0;
  for (let i = 1; i < 4; i++) if (a[i][i] > a[best][best]) best = i;
  return [v[0][best], v[1][best], v[2][best], v[3][best]];
}

interface FitResult {
  rmsd: number;
  /** rotation mapping centred `ref` onto centred `mob` */
  q: THREE.Quaternion;
  cMob: THREE.Vector3;
  cRef: THREE.Vector3;
}

/** Optimal rigid superposition (Horn quaternion ≡ Kabsch) of `ref` onto `mob`. */
function rigidFit(mob: THREE.Vector3[], ref: THREE.Vector3[]): FitResult {
  const n = Math.min(mob.length, ref.length);
  const cMob = new THREE.Vector3();
  const cRef = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    cMob.add(mob[i]);
    cRef.add(ref[i]);
  }
  cMob.divideScalar(Math.max(n, 1));
  cRef.divideScalar(Math.max(n, 1));
  let sxx = 0, sxy = 0, sxz = 0, syx = 0, syy = 0, syz = 0, szx = 0, szy = 0, szz = 0;
  const b = new THREE.Vector3();
  const a = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    b.subVectors(ref[i], cRef);
    a.subVectors(mob[i], cMob);
    sxx += b.x * a.x; sxy += b.x * a.y; sxz += b.x * a.z;
    syx += b.y * a.x; syy += b.y * a.y; syz += b.y * a.z;
    szx += b.z * a.x; szy += b.z * a.y; szz += b.z * a.z;
  }
  const N = [
    [sxx + syy + szz, syz - szy, szx - sxz, sxy - syx],
    [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy],
    [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz],
  ];
  const e = maxEigen4(N);
  const q1 = new THREE.Quaternion(e[1], e[2], e[3], e[0]).normalize();
  const q2 = q1.clone().invert();
  const resid = (q: THREE.Quaternion): number => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      b.subVectors(ref[i], cRef).applyQuaternion(q);
      a.subVectors(mob[i], cMob);
      s += b.distanceToSquared(a);
    }
    return Math.sqrt(s / Math.max(n, 1));
  };
  const r1 = resid(q1);
  const r2 = resid(q2);
  return r1 <= r2 ? { rmsd: r1, q: q1, cMob, cRef } : { rmsd: r2, q: q2, cMob, cRef };
}

// ----------------------------------------------------------------------------- constants
const SS_COLOR: Record<'H' | 'E' | 'C', number> = { H: 0xcbd5e1, E: 0x93c5fd, C: 0x94a3b8 };
const SLATE = 0x94a3b8;
const COBALT = 0x257de0;
const ORANGE = 0xf47230;
const GOLD = 0xf2c14e;
const HB_GLN = 0x00ffbb;
const HB_ALA = 0x38bdf8;
const VIOLET = 0xa78bfa;
const MUTATED_IDS = new Set([99, 102]);
const HYDRO_IDS = [153, 114, 118, 121, 84, 78];
const PBC_WINDOWS: [number, number][] = [
  [1.2, 1.9],
  [3.4, 4.1],
];
const PBC_JUMP_A = 38;
const PLAY_RATE = 0.55;
const HB_CUT_A = 3.5;
const HYDRO_CUT_A = 4.2;
const CELL_EDGE = 76;

const RMSF_LO = 0.043;
const RMSF_HI = 0.21;
const C_LO = new THREE.Color(0x257de0);
const C_MID = new THREE.Color(0xe2e8f0);
const C_HI = new THREE.Color(0xf47230);

const QUIZ: [string, string][] = [
  [
    'L\'RMSD dello scheletro cresce rapidamente nei primi picosecondi e poi raggiunge un plateau: perché? Difetto di equilibratura o effetto fisico atteso?',
    'Effetto fisico atteso: la struttura cristallina (impaccamento nel cristallo, bassa temperatura) si rilassa nel nuovo ambiente ' +
      '(acqua esplicita, 300 K, campo di forze). Dopo il salto iniziale il plateau a ~0,09 nm descrive fluttuazioni termiche attorno a ' +
      'un nuovo equilibrio. Sarebbe un problema solo una deriva continua senza plateau.',
  ],
  [
    'La persistenza del legame H passa dal 38% (250 ps) al 61% (5 ns): quale valore riporteresti e cosa indica lo scarto?',
    'Si riporta il <strong>61%</strong> (5 ns) indicando le soglie (D–A ≤ 0,35 nm, angolo ≤ 30°) e, idealmente, un\'incertezza ' +
      '(medie a blocchi o repliche). Lo scarto mostra che 250 ps contengono pochi eventi indipendenti di rottura/riformazione: ' +
      'la statistica di una corsa breve è poco affidabile.',
  ],
  [
    'L\'RMSF della tasca è più basso del resto: formula due spiegazioni distinte e una simulazione di controllo.',
    '(1) <em>Architettura</em>: la cavità è sepolta nel nucleo del dominio C-terminale, tra eliche impaccate, quindi rigida di per sé. ' +
      '(2) <em>Ligando</em>: JZ4 riempie la cavità e la irrigidisce con contatti idrofobici e il legame H. Controllo: simulazione ' +
      '<strong>apo</strong> (senza JZ4) nelle stesse condizioni, confrontando l\'RMSF degli stessi 27 residui.',
  ],
  [
    'Come cambierebbe l\'RMSD del ligando allineando su JZ4 invece che sul Backbone, e a quale domanda risponderebbe?',
    'La curva scenderebbe a ~0,03–0,05 nm: la sovrapposizione sul ligando elimina traslazioni e rotazioni nella tasca e misura solo ' +
      'la <strong>deformazione interna</strong> (anello rigido, catena propilica flessibile). Risponde a «JZ4 cambia conformazione?» ' +
      'e non più a «JZ4 si sposta dentro la tasca?».',
  ],
];

const CMP_ROWS: [string, (s: AnalysisSummary) => string, boolean][] = [
  ['RMSD backbone (media)', (s) => `${fmt(s.rmsdBackboneMean, 3)} nm`, false],
  ['RMSD JZ4 (media)', (s) => `${fmt(s.rmsdJz4Mean, 3)} nm`, false],
  ['RMSF tasca / resto', (s) => `${fmt(s.rmsfPocket, 3)} / ${fmt(s.rmsfRest, 3)}`, false],
  ['Persistenza legame H', (s) => `${fmt(s.hbOccupancyPct, 0)}%`, true],
  ['Distanza D–A media', (s) => `${fmt(s.hbDistMean, 3)} nm`, false],
  ['Residui della tasca', (s) => String(s.pocketCount), false],
  ['Fotogrammi', (s) => String(s.frames), false],
];

interface TrajBar {
  input: HTMLInputElement;
  timeEl: HTMLSpanElement;
  playBtn: HTMLButtonElement;
}

export function createChapter08(rig: SharedRig): ChapterDef {
  const { htb3, analysis, trajMeta: tm, trajCoords: coords, jz4 } = rig.data;
  const NA = tm.nAtoms;
  const NF = tm.nFrames;
  const times = tm.timesNs;
  const T0 = times[0] ?? 0;
  const T_MAX = times[NF - 1] ?? 4.98;
  const caIdx = tm.caIndices;
  const nRes = caIdx.length;

  // ---------------------------------------------------------------- index maps
  const findAtom = (resId: number | null, name: string, role: 'jz4' | null, fallback: number): number => {
    for (let i = 0; i < NA; i++) {
      if (tm.atomName[i] !== name) continue;
      if (role !== null && tm.atomRole[i] !== role) continue;
      if (resId !== null && tm.atomResId[i] !== resId) continue;
      return i;
    }
    return fallback;
  };
  const IDX_OE1 = findAtom(102, 'OE1', null, 200);
  const IDX_O99 = findAtom(99, 'O', null, 185);
  const IDX_OAB = findAtom(null, 'OAB', 'jz4', 365);
  const IDX_H11 = findAtom(null, 'H11', 'jz4', 366);

  const pocketSet = new Set<number>();
  for (const k of tm.pocketBonds) pocketSet.add(k);
  for (let i = 0; i < NA; i++) if (tm.atomRole[i] === 'pocket') pocketSet.add(i);
  for (const k of tm.jz4Indices) pocketSet.delete(k);
  const pocketAtomIds = Array.from(pocketSet).sort((x, y) => x - y);
  const pocketLocal = new Int32Array(NA).fill(-1);
  pocketAtomIds.forEach((g, l) => (pocketLocal[g] = l));
  const pocketBondsLocal: number[] = [];
  for (let k = 0; k + 1 < tm.pocketBonds.length; k += 2) {
    const a = pocketLocal[tm.pocketBonds[k]];
    const b = pocketLocal[tm.pocketBonds[k + 1]];
    if (a >= 0 && b >= 0) pocketBondsLocal.push(a, b);
  }
  const pocketElems = pocketAtomIds.map((g) => tm.atomElem[g]);

  const jz4Ids = tm.jz4Indices;
  const jzLocal = new Int32Array(NA).fill(-1);
  jz4Ids.forEach((g, l) => (jzLocal[g] = l));
  const jz4BondsLocal: number[] = [];
  for (let k = 0; k + 1 < tm.jz4Bonds.length; k += 2) {
    const a = jzLocal[tm.jz4Bonds[k]];
    const b = jzLocal[tm.jz4Bonds[k + 1]];
    if (a >= 0 && b >= 0) jz4BondsLocal.push(a, b);
  }
  const jz4Elems = jz4Ids.map((g) => tm.atomElem[g]);
  const jzHeavy = jz4Ids.map((_, l) => l).filter((l) => jz4Elems[l].toUpperCase() !== 'H');
  const jzCarbons = jz4Ids.filter((g) => tm.atomElem[g].toUpperCase() === 'C');

  const hydroCarbons = HYDRO_IDS.map((rid) =>
    pocketAtomIds.filter((g) => tm.atomResId[g] === rid && tm.atomElem[g].toUpperCase() === 'C'),
  );

  // crystal JZ4 reference (matched by atom name, fallback frame 0)
  const crystalByName = new Map(jz4.atoms.map((a) => [a.name, a.inProt] as const));
  const jzRef: THREE.Vector3[] = jz4Ids.map((g) => {
    const p = crystalByName.get(tm.atomName[g]);
    return p ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(coords[g * 3], coords[g * 3 + 1], coords[g * 3 + 2]);
  });
  const jzRefHeavy = jzHeavy.map((l) => jzRef[l]);

  // residue lookup
  const rmsfById = new Map<number, number>();
  analysis.rmsf.resId.forEach((id, i) => rmsfById.set(id, analysis.rmsf.y[i]));
  const resIdxById = new Map(htb3.residues.map((r, i) => [r.id, i] as const));
  const ssList = htb3.residues.map((r) => r.ss);

  const defaultColors = htb3.residues.map((r) => new THREE.Color(SS_COLOR[r.ss]));
  const puttyRadii = new Float32Array(nRes);
  const puttyColors: THREE.Color[] = [];
  for (let i = 0; i < nRes; i++) {
    const id = htb3.residues[i]?.id ?? i + 1;
    const y = rmsfById.get(id) ?? RMSF_LO;
    const s = THREE.MathUtils.clamp((y - RMSF_LO) / (RMSF_HI - RMSF_LO), 0, 1);
    puttyRadii[i] = 0.62 + s * (2.35 - 0.62);
    const c = s < 0.5 ? C_LO.clone().lerp(C_MID, s / 0.5) : C_MID.clone().lerp(C_HI, (s - 0.5) / 0.5);
    puttyColors.push(c);
  }

  // JZ4 → JZ4 internal deformation RMSD (lazy, real rigid superposition per keyframe)
  let internalSeries: number[] | null = null;
  const getInternalSeries = (): number[] => {
    if (internalSeries) return internalSeries;
    const out: number[] = [];
    const mob = jzHeavy.map(() => new THREE.Vector3());
    for (let f = 0; f < NF; f++) {
      jzHeavy.forEach((l, k) => {
        const o = (f * NA + jz4Ids[l]) * 3;
        mob[k].set(coords[o], coords[o + 1], coords[o + 2]);
      });
      out.push(rigidFit(mob, jzRefHeavy).rmsd / 10);
    }
    internalSeries = out;
    return out;
  };
  const meanOf = (arr: number[]): number => arr.reduce((s, v) => s + v, 0) / Math.max(arr.length, 1);

  // ---------------------------------------------------------------- live state
  let ctxRef: AppContext | null = null;
  let live: THREE.Group | null = null;
  let trajRibbon: CartoonRibbon | null = null;
  let pocketSticks: StickAssembly | null = null;
  let jz4Sticks: StickAssembly | null = null;
  let ghostSticks: StickAssembly | null = null;
  let hbPool: DashPool | null = null;
  let contactLines: THREE.LineSegments | null = null;
  let cellBox: THREE.LineSegments | null = null;
  let toast: HTMLDivElement | null = null;

  const cur = new Float32Array(NA * 3);
  const caBuf = new Float32Array(nRes * 3);
  const pocketBuf = new Float32Array(pocketAtomIds.length * 3);
  const jz4Buf = new Float32Array(jz4Ids.length * 3);
  const ghostBuf = new Float32Array(jz4Ids.length * 3);
  const offset = new THREE.Vector3();
  const jzCentroid = new THREE.Vector3();

  let playTimeNs = 0;
  let playing = false;
  let rawPbc = false;
  let jumped = false;
  let wasJumped = false;
  let dirty = true;
  let putty = false;
  let hydroOn = false;
  let jz4Fit = false;
  let ghostOn = false;
  let ghostBlend = 0;
  let selTarget: SelectionTarget = null;
  let hoverTarget: SelectionTarget = null;
  let dGln = 99;
  let dAla = 99;
  let hbState: 'gln' | 'ala' | 'none' = 'none';
  let uiTimer = 0;

  // per-beat UI
  let rightCard: HTMLDivElement | null = null;
  let bars: TrajBar[] = [];
  let rmsdPlot: TimeSeriesHandle | null = null;
  let rmsfPlot: TimeSeriesHandle | null = null;
  let hbPlot: TimeSeriesHandle | null = null;
  let distPlot: DistPlotHandle | null = null;
  let mTime: MetricHandle | null = null;
  let mGln: MetricHandle | null = null;
  let mAla: MetricHandle | null = null;
  let mState: MetricHandle | null = null;
  let pbcCallout: HTMLDivElement | null = null;
  let pbcShown = '';
  let modeCallout: HTMLDivElement | null = null;

  // ---------------------------------------------------------------- geometry helpers
  const atomPos = (g: number, out: THREE.Vector3): THREE.Vector3 => {
    out.set(cur[g * 3] + offset.x, cur[g * 3 + 1] + offset.y, cur[g * 3 + 2] + offset.z);
    if (jumped && jzLocal[g] >= 0) out.x += PBC_JUMP_A;
    return out;
  };
  const caPos = (idx: number, out: THREE.Vector3): THREE.Vector3 =>
    out.set(caBuf[idx * 3], caBuf[idx * 3 + 1], caBuf[idx * 3 + 2]);
  const inPbcWindow = (t: number): boolean => PBC_WINDOWS.some(([a, b]) => t >= a && t <= b);
  const frameParams = (): { f0: number; f1: number; a: number } => {
    const u = THREE.MathUtils.clamp(((playTimeNs - T0) / Math.max(T_MAX - T0, 1e-6)) * (NF - 1), 0, NF - 1);
    const f0 = Math.floor(u);
    const f1 = Math.min(NF - 1, f0 + 1);
    return { f0, f1, a: u - f0 };
  };

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const vD = new THREE.Vector3();

  const applyFrame = (): void => {
    const { f0, f1, a } = frameParams();
    const o0 = f0 * NA * 3;
    const o1 = f1 * NA * 3;
    for (let i = 0; i < NA * 3; i++) cur[i] = coords[o0 + i] + (coords[o1 + i] - coords[o0 + i]) * a;
    dGln = tm.hbondGlnDistA[f0] + ((tm.hbondGlnDistA[f1] ?? tm.hbondGlnDistA[f0]) - tm.hbondGlnDistA[f0]) * a;
    dAla = tm.hbondAlaDistA[f0] + ((tm.hbondAlaDistA[f1] ?? tm.hbondAlaDistA[f0]) - tm.hbondAlaDistA[f0]) * a;

    if (rawPbc) {
      const w = playTimeNs;
      offset.set(11 * Math.sin(w * 1.1), 5 * Math.sin(w * 0.7 + 0.6), 8 * Math.cos(w * 0.9) - 8);
      jumped = inPbcWindow(playTimeNs);
    } else {
      offset.set(0, 0, 0);
      jumped = false;
    }

    for (let i = 0; i < nRes; i++) {
      const g = caIdx[i];
      caBuf[i * 3] = cur[g * 3] + offset.x;
      caBuf[i * 3 + 1] = cur[g * 3 + 1] + offset.y;
      caBuf[i * 3 + 2] = cur[g * 3 + 2] + offset.z;
    }
    pocketAtomIds.forEach((g, l) => {
      pocketBuf[l * 3] = cur[g * 3] + offset.x;
      pocketBuf[l * 3 + 1] = cur[g * 3 + 1] + offset.y;
      pocketBuf[l * 3 + 2] = cur[g * 3 + 2] + offset.z;
    });
    jzCentroid.set(0, 0, 0);
    jz4Ids.forEach((g, l) => {
      atomPos(g, vA);
      jz4Buf[l * 3] = vA.x;
      jz4Buf[l * 3 + 1] = vA.y;
      jz4Buf[l * 3 + 2] = vA.z;
      jzCentroid.add(vA);
    });
    jzCentroid.divideScalar(Math.max(jz4Ids.length, 1));

    trajRibbon?.updateFromCA(caBuf, putty ? puttyRadii : undefined);
    pocketSticks?.updatePositions(pocketBuf);
    jz4Sticks?.updatePositions(jz4Buf);

    // H-bond dashed line (H11 ··· acceptor)
    hbState = 'none';
    if (hbPool) {
      if (!jumped && dGln <= HB_CUT_A) {
        hbState = 'gln';
        hbPool.mat.color.setHex(HB_GLN);
        hbPool.set(atomPos(IDX_H11, vA), atomPos(IDX_OE1, vB));
      } else if (!jumped && dAla <= HB_CUT_A) {
        hbState = 'ala';
        hbPool.mat.color.setHex(HB_ALA);
        hbPool.set(atomPos(IDX_H11, vA), atomPos(IDX_O99, vB));
      } else hbPool.hide();
    }

    // hydrophobic crown contacts
    if (contactLines) {
      contactLines.visible = hydroOn && !jumped;
      if (contactLines.visible) {
        const attr = contactLines.geometry.getAttribute('position') as THREE.BufferAttribute;
        let n = 0;
        for (const list of hydroCarbons) {
          let best = Infinity;
          for (const g of list) {
            atomPos(g, vA);
            for (const j of jzCarbons) {
              const d = atomPos(j, vB).distanceTo(vA);
              if (d < best) {
                best = d;
                vC.copy(vA);
                vD.copy(vB);
              }
            }
          }
          if (best < HYDRO_CUT_A) {
            attr.setXYZ(n * 2, vC.x, vC.y, vC.z);
            attr.setXYZ(n * 2 + 1, vD.x, vD.y, vD.z);
            n++;
          }
        }
        attr.needsUpdate = true;
        contactLines.geometry.setDrawRange(0, n * 2);
        contactLines.computeLineDistances();
      }
    }
    if (cellBox) cellBox.visible = rawPbc;
  };

  const updateGhost = (): void => {
    if (!ghostSticks) return;
    ghostSticks.group.visible = ghostOn;
    if (!ghostOn) return;
    const mob = jzHeavy.map((l) => new THREE.Vector3(jz4Buf[l * 3], jz4Buf[l * 3 + 1], jz4Buf[l * 3 + 2]));
    const fit = rigidFit(mob, jzRefHeavy);
    const q = new THREE.Quaternion().slerp(fit.q, ghostBlend);
    const trans = fit.cRef.clone().lerp(fit.cMob, ghostBlend);
    jzRef.forEach((p, l) => {
      vA.subVectors(p, fit.cRef).applyQuaternion(q).add(trans);
      ghostBuf[l * 3] = vA.x;
      ghostBuf[l * 3 + 1] = vA.y;
      ghostBuf[l * 3 + 2] = vA.z;
    });
    ghostSticks.updatePositions(ghostBuf);
  };

  const tintGhost = (fitMode: boolean): void => {
    if (!ghostSticks) return;
    const c = new THREE.Color();
    for (let l = 0; l < jz4Ids.length; l++) {
      if (fitMode) c.setHex(VIOLET);
      else c.setHex(jz4Elems[l].toUpperCase() === 'C' ? 0xf8fafc : elemColor(jz4Elems[l]));
      ghostSticks.setAtomColor(l, c);
    }
  };

  const setHydroColors = (on: boolean): void => {
    if (!pocketSticks) return;
    const c = new THREE.Color();
    const hydro = new Set(HYDRO_IDS);
    pocketAtomIds.forEach((g, l) => {
      if (tm.atomElem[g].toUpperCase() !== 'C') return;
      const rid = tm.atomResId[g];
      if (MUTATED_IDS.has(rid)) c.setHex(COBALT);
      else if (on && hydro.has(rid)) c.setHex(GOLD);
      else c.setHex(SLATE);
      pocketSticks?.setAtomColor(l, c);
    });
  };

  const buildLive = (ctx: AppContext): void => {
    live = new THREE.Group();
    live.name = 'ch08-live-traj';

    const { f0 } = frameParams();
    for (let i = 0; i < NA * 3; i++) cur[i] = coords[f0 * NA * 3 + i];
    for (let i = 0; i < nRes; i++) {
      const g = caIdx[i];
      caBuf.set([cur[g * 3], cur[g * 3 + 1], cur[g * 3 + 2]], i * 3);
    }
    trajRibbon = new CartoonRibbon(caBuf, ssList, defaultColors);
    pocketSticks = createStickAssembly(pocketBuf, pocketElems, pocketBondsLocal, { carbonColor: SLATE, atomScale: 0.85, bondRadius: 0.11 });
    jz4Sticks = createStickAssembly(jz4Buf, jz4Elems, jz4BondsLocal, { carbonColor: ORANGE, atomScale: 1.25, bondRadius: 0.16 });
    ghostSticks = createStickAssembly(jz4Buf, jz4Elems, jz4BondsLocal, { carbonColor: 0xf8fafc, atomScale: 1.1, bondRadius: 0.13 });
    for (const m of [ghostSticks.atomMesh.material, ghostSticks.bondMesh.material]) {
      if (m instanceof THREE.MeshStandardMaterial) {
        m.transparent = true;
        m.opacity = 0.36;
        m.depthWrite = false;
        m.emissive.setHex(0x6d5bd0);
        m.emissiveIntensity = 0.35;
      }
    }
    ghostSticks.group.visible = false;
    ghostSticks.group.renderOrder = 3;
    hbPool = createDashPool(HB_GLN, 0.07);

    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(HYDRO_IDS.length * 2 * 3), 3));
    cg.setDrawRange(0, 0);
    contactLines = new THREE.LineSegments(
      cg,
      new THREE.LineDashedMaterial({ color: GOLD, dashSize: 0.32, gapSize: 0.22, transparent: true, opacity: 0.65, toneMapped: false }),
    );
    contactLines.frustumCulled = false;
    contactLines.visible = false;

    cellBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_EDGE, CELL_EDGE, CELL_EDGE)),
      new THREE.LineBasicMaterial({ color: 0xec4647, transparent: true, opacity: 0.45, toneMapped: false }),
    );
    cellBox.visible = false;

    live.add(trajRibbon.mesh, pocketSticks.group, jz4Sticks.group, ghostSticks.group, hbPool.mesh, contactLines, cellBox);
    ctx.space.stageGroup.add(live);
    setHydroColors(false);
    dirty = true;
    applyFrame();
  };

  const disposeLive = (): void => {
    if (live) disposeDeep(live);
    live = null;
    trajRibbon = null;
    pocketSticks = null;
    jz4Sticks = null;
    ghostSticks = null;
    hbPool = null;
    contactLines = null;
    cellBox = null;
  };

  // ---------------------------------------------------------------- selection / picking
  const tooltipFor = (t: Exclude<SelectionTarget, null>): string => {
    if (t === 'JZ4') return 'JZ4 · ligando (traiettoria 5 ns)';
    const r = htb3.residues[resIdxById.get(t) ?? -1];
    const rm = rmsfById.get(t);
    return r ? `${r.name} ${t}${rm !== undefined ? ` · RMSF ${fmt(rm, 3)} nm` : ''}` : `Residuo ${t}`;
  };

  const syncRibbonHighlight = (): void => {
    const sel = typeof selTarget === 'number' ? resIdxById.get(selTarget) ?? null : null;
    const hov = typeof hoverTarget === 'number' ? resIdxById.get(hoverTarget) ?? null : null;
    trajRibbon?.setHighlight(sel, hov);
  };

  const renderToast = (): void => {
    if (!toast) return;
    if (selTarget === null) {
      toast.hidden = true;
      return;
    }
    const info = residueInfo3HTB(htb3, selTarget);
    if (!info) {
      toast.hidden = true;
      return;
    }
    const rm = typeof selTarget === 'number' ? rmsfById.get(selTarget) : undefined;
    toast.hidden = false;
    toast.innerHTML =
      `<span class="insp-badge kind-${info.kind}${info.code1.length > 1 ? ' wide' : ''}">${info.code1}</span>` +
      `<div class="live-res-body"><strong>${info.title}</strong><span>${info.subtitle} · ${info.ssLabel}` +
      `${rm !== undefined ? ` · RMSF ${fmt(rm, 3)} nm` : ''}${info.inPocket ? ' · tasca' : ''}</span></div>`;
  };

  const focusPoseFor = (t: Exclude<SelectionTarget, null>): ReturnType<typeof pose> => {
    const target = new THREE.Vector3();
    if (t === 'JZ4') target.copy(jzCentroid);
    else caPos(resIdxById.get(t) ?? 0, target);
    const dir = target.clone().sub(offset);
    if (dir.lengthSq() < 1) dir.set(0, 0.2, 1);
    dir.normalize();
    dir.y += 0.35;
    dir.normalize();
    const p = target.clone().addScaledVector(dir, t === 'JZ4' ? 16 : 22);
    return pose([p.x, p.y, p.z], [target.x, target.y, target.z], 40);
  };

  const selectTarget = (t: SelectionTarget, fly: boolean): void => {
    selTarget = t;
    syncRibbonHighlight();
    rig.seqBar.setSelected(t);
    rmsfPlot?.setHighlightX(typeof t === 'number' ? t : null);
    renderToast();
    if (t !== null && fly) ctxRef?.flyTo(focusPoseFor(t), 1.2);
  };

  const bindLivePicker = (): void => {
    rig.picker.bindProtein(
      () => {
        const out: THREE.Object3D[] = [];
        if (trajRibbon) out.push(trajRibbon.mesh);
        if (jz4Sticks) out.push(jz4Sticks.atomMesh, jz4Sticks.bondMesh);
        if (pocketSticks?.group.visible) out.push(pocketSticks.atomMesh);
        return out;
      },
      (hit) => {
        if (trajRibbon && hit.object === trajRibbon.mesh && hit.faceIndex !== undefined && hit.faceIndex !== null) {
          const idx = trajRibbon.faceToResIdx[hit.faceIndex];
          return htb3.residues[idx]?.id ?? null;
        }
        if (jz4Sticks && (hit.object === jz4Sticks.atomMesh || hit.object === jz4Sticks.bondMesh)) return 'JZ4';
        if (pocketSticks && hit.object === pocketSticks.atomMesh && hit.instanceId !== undefined) {
          const g = pocketAtomIds[hit.instanceId];
          return g === undefined ? null : tm.atomResId[g];
        }
        return null;
      },
      tooltipFor,
      (t) => selectTarget(t, t !== null),
      (t) => {
        hoverTarget = t;
        syncRibbonHighlight();
      },
    );
    rig.seqBar.onSelect((id) => {
      ctxRef?.audio.playAtomSelect(0);
      selectTarget(id, true);
    });
  };

  // ---------------------------------------------------------------- playback UI
  const syncBars = (): void => {
    for (const b of bars) {
      if (document.activeElement !== b.input) b.input.value = String(playTimeNs);
      b.timeEl.textContent = `t = ${fmt(playTimeNs, 2)} ns`;
      b.playBtn.textContent = playing ? '❚❚ Pausa' : '▶ Play';
    }
  };

  const togglePlay = (): void => {
    playing = !playing;
    if (playing && playTimeNs >= T_MAX - 1e-3) playTimeNs = T0;
    ctxRef?.audio.playClick();
    syncBars();
  };

  const scrubTo = (t: number): void => {
    playTimeNs = THREE.MathUtils.clamp(t, T0, T_MAX);
    dirty = true;
    syncBars();
  };

  const buildTrajBar = (parent: HTMLElement): TrajBar => {
    const root = document.createElement('div');
    root.className = 'traj-bar';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ctrl-btn ctrl-accent';
    playBtn.title = 'Play / Pausa (Spazio)';
    playBtn.addEventListener('click', () => {
      togglePlay();
      playBtn.blur();
    });
    const timeEl = document.createElement('span');
    timeEl.className = 'traj-time';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(T0);
    input.max = String(T_MAX);
    input.step = '0.01';
    input.setAttribute('aria-label', 'Tempo di simulazione (ns)');
    input.addEventListener('input', () => scrubTo(Number(input.value)));
    input.addEventListener('change', () => input.blur());
    root.append(playBtn, timeEl, input);
    parent.append(root);
    const bar: TrajBar = { input, timeEl, playBtn };
    bars.push(bar);
    syncBars();
    return bar;
  };

  const updatePbcCallout = (ctx: AppContext): void => {
    if (!pbcCallout) return;
    const state = !rawPbc ? 'ok' : jumped ? 'jump' : 'raw';
    if (state === pbcShown) return;
    pbcShown = state;
    if (state === 'ok') {
      pbcCallout.className = 'ctrl-callout tone-ok';
      pbcCallout.innerHTML =
        '<strong>-pbc mol -center:</strong> molecole ricomposte e complesso centrato nella cella: ogni salto è fisico, non un artefatto.';
    } else if (state === 'jump') {
      pbcCallout.className = 'ctrl-callout tone-warn';
      pbcCallout.innerHTML =
        '<strong>Senza -pbc mol -center le molecole saltano tra le facce della cella → picchi RMSD artificiali di &gt;3 nm!</strong>';
      ctx.audio.playWarning();
    } else {
      pbcCallout.className = 'ctrl-callout tone-info';
      pbcCallout.innerHTML =
        '<strong>Traiettoria grezza:</strong> il centro della proteina deriva nella cella periodica (bordo rosso).';
    }
  };

  const updateMetrics = (): void => {
    mTime?.set(playTimeNs, 2);
    mGln?.set(jumped ? Number.NaN : dGln, 2);
    mAla?.set(jumped ? Number.NaN : dAla, 2);
    if (mState) {
      const v = mState.element.querySelector<HTMLElement>('.math-metric-value');
      const txt = hbState === 'none' ? 'ASSENTE' : 'PRESENTE';
      if (v && v.textContent !== txt) v.textContent = txt;
      const u = mState.element.querySelector<HTMLElement>('.math-metric-unit');
      const unit = hbState === 'gln' ? 'Gln102 OE1' : hbState === 'ala' ? 'Ala99 O' : '> 3,5 Å';
      if (u && u.textContent !== unit) u.textContent = unit;
      mState.element.style.setProperty('--math-accent', hbState === 'none' ? '#ec4647' : hbState === 'gln' ? '#00ffbb' : '#38bdf8');
    }
  };

  // ---------------------------------------------------------------- beat lifecycle
  const clearBeat = (ctx: AppContext): void => {
    rmsdPlot?.dispose();
    rmsfPlot?.dispose();
    hbPlot?.dispose();
    distPlot?.dispose();
    rmsdPlot = null;
    rmsfPlot = null;
    hbPlot = null;
    distPlot = null;
    if (rightCard) {
      rightCard.remove();
      rightCard = null;
    }
    bars = [];
    mTime = null;
    mGln = null;
    mAla = null;
    mState = null;
    pbcCallout = null;
    pbcShown = '';
    modeCallout = null;
    ctx.setPlayPauseHandler(null);
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();

    if (rawPbc) {
      rawPbc = false;
      dirty = true;
    }
    if (putty) {
      putty = false;
      trajRibbon?.setBaseColors(defaultColors);
      dirty = true;
    }
    if (hydroOn) {
      hydroOn = false;
      setHydroColors(false);
      dirty = true;
    }
    ghostOn = false;
    ghostBlend = 0;
    jz4Fit = false;
    if (ghostSticks) ghostSticks.group.visible = false;
    if (pocketSticks) pocketSticks.group.visible = true;
    rig.seqBar.root.hidden = false;
  };

  const enterBeat = (ctx: AppContext): void => {
    clearBeat(ctx);
    ctxRef = ctx;
    ctx.setPlayPauseHandler(togglePlay);
  };

  const rmsdSeries = (): PlotSeries[] => {
    const bb: PlotSeries = {
      name: `Backbone (${fmt(analysis.summary5ns.rmsdBackboneMean, 3)} nm)`,
      color: '#5fe3ff',
      x: analysis.rmsdBackbone.t,
      y: analysis.rmsdBackbone.y,
    };
    if (!jz4Fit) {
      return [bb, { name: `JZ4 · fit Backbone (${fmt(analysis.summary5ns.rmsdJz4Mean, 3)} nm)`, color: '#f47230', x: analysis.rmsdJz4.t, y: analysis.rmsdJz4.y }];
    }
    const s = getInternalSeries();
    return [bb, { name: `JZ4 · fit JZ4 (~${fmt(meanOf(s), 3)} nm)`, color: '#a78bfa', x: times.slice(0, s.length), y: s }];
  };

  const syncModeCallout = (): void => {
    if (!modeCallout) return;
    if (jz4Fit) {
      const m = meanOf(getInternalSeries());
      modeCallout.className = 'ctrl-callout tone-info';
      modeCallout.innerHTML =
        `<strong>Fit su JZ4:</strong> RMSD ~${fmt(m, 3)} nm — solo deformazione interna. Il fantasma viola si sovrappone ` +
        'al ligando: lo spostamento nella tasca diventa invisibile.';
    } else {
      modeCallout.className = 'ctrl-callout tone-ok';
      modeCallout.innerHTML =
        `<strong>Fit su Backbone:</strong> RMSD JZ4 ${fmt(analysis.summary5ns.rmsdJz4Mean, 3)} nm — misura la posa rispetto ` +
        'alla tasca. Il fantasma bianco è JZ4 cristallografico nella sua posizione originale.';
    }
  };

  const buildQuiz = (parent: HTMLElement): HTMLDivElement => {
    const list = document.createElement('div');
    list.className = 'quiz-list';
    QUIZ.forEach(([q, a], i) => {
      const item = document.createElement('div');
      item.className = 'quiz-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-q';
      const qs = document.createElement('span');
      qs.textContent = `${i + 1}. ${q}`;
      const ic = document.createElement('span');
      ic.className = 'quiz-icon';
      ic.textContent = '+';
      btn.append(qs, ic);
      const ans = document.createElement('div');
      ans.className = 'quiz-a';
      ans.innerHTML = a;
      ans.hidden = true;
      btn.addEventListener('click', () => {
        const open = !item.classList.contains('open');
        item.classList.toggle('open', open);
        ans.hidden = !open;
        ic.textContent = open ? '−' : '+';
        ctxRef?.audio.playClick();
        btn.blur();
      });
      item.append(btn, ans);
      list.append(item);
    });
    parent.append(list);
    return list;
  };

  const buildCmpTable = (parent: HTMLElement): void => {
    const table = document.createElement('table');
    table.className = 'cmp-table';
    const thead = document.createElement('thead');
    thead.innerHTML = '<tr><th>Metrica</th><th>250 ps</th><th>5 ns</th></tr>';
    const tbody = document.createElement('tbody');
    for (const [label, f, hl] of CMP_ROWS) {
      const tr = document.createElement('tr');
      if (hl) tr.className = 'cmp-hl';
      const th = document.createElement('th');
      th.textContent = label;
      const a = document.createElement('td');
      a.textContent = f(analysis.summary250ps);
      const b = document.createElement('td');
      b.textContent = f(analysis.summary5ns);
      tr.append(th, a, b);
      tbody.append(tr);
    }
    table.append(thead, tbody);
    parent.append(table);
  };

  // ---------------------------------------------------------------- chapter
  const pocketT = rig.pocketTarget;

  return {
    id: '08',
    shortLabel: '08',
    title: 'Analisi della traiettoria',
    stationName: 'Osservatorio 5 ns',
    mood: 'observatory',
    warpBefore: true,
    mount: (ctx) => {
      ctxRef = ctx;
      rig.setStandard3htb(false, { showPanel: false, showSeq: true });
      playTimeNs = T0;
      playing = false;
      rawPbc = false;
      jumped = false;
      wasJumped = false;
      putty = false;
      hydroOn = false;
      selTarget = null;
      hoverTarget = null;
      buildLive(ctx);
      rig.restore3htbSequence();
      rig.picker.unbindProtein();
      bindLivePicker();
      rig.seqBar.setSelected(null);
      toast = document.createElement('div');
      toast.className = 'glass live-res-toast';
      toast.hidden = true;
      ctx.hud.rightSlot.append(toast);
    },
    unmount: (ctx) => {
      clearBeat(ctx);
      playing = false;
      disposeLive();
      toast?.remove();
      toast = null;
      ctx.setPlayPauseHandler(null);
      rig.picker.unbindProtein();
      rig.seqBar.onSelect(null);
      rig.setStandard3htb(true);
      rig.restore3htbSequence();
      rig.seqBar.setSelected(null);
      ctxRef = null;
    },
    update: (dt, elapsed, ctx) => {
      if (!live) return;
      if (playing) {
        playTimeNs += dt * PLAY_RATE;
        if (playTimeNs > T_MAX) playTimeNs = T0;
        dirty = true;
      }
      if (dirty) {
        dirty = false;
        applyFrame();
        syncBars();
        const x = playTimeNs;
        rmsdPlot?.setCursorX(x);
        hbPlot?.setCursorX(x);
        if (jumped && !wasJumped) updatePbcCallout(ctx);
        wasJumped = jumped;
      }
      // ghost superposition animation (Kabsch concept)
      if (ghostOn) {
        const goal = jz4Fit ? 1 : 0;
        ghostBlend += (goal - ghostBlend) * Math.min(1, dt * 2.6);
        if (Math.abs(goal - ghostBlend) < 1e-3) ghostBlend = goal;
        updateGhost();
      }
      // blinking H-bond glow
      if (hbPool?.mesh.visible) hbPool.mat.opacity = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(elapsed * 7));

      uiTimer += dt;
      if (uiTimer > 0.1) {
        uiTimer = 0;
        updateMetrics();
        updatePbcCallout(ctx);
      }
    },
    beats: [
      // ======================================================================= Beat 1
      {
        id: 'pbc-play',
        title: 'Correzione PBC e riproduzione live dei 5 ns',
        subtitle: '84 fotogrammi reali, interpolati a 60 FPS',
        bodyHtml:
          '<p>Prima di ogni analisi si ricompongono le molecole spezzate dalle condizioni periodiche e si centra il complesso ' +
          '(<code>-pbc mol -center</code>).</p>' +
          '<p>Premi <strong>Spazio</strong> e guarda JZ4 respirare nella tasca per 5 ns.</p>',
        presenterNote:
          'Avviare la riproduzione, poi attivare la traiettoria grezza: tra 1,2–1,9 ns e 3,4–4,1 ns JZ4 salta sulla faccia ' +
          'opposta della cella. Cliccare un residuo (3D o sequenza) per seguirlo durante la dinamica.',
        bombinaCmd:
          "printf 'Protein_JZ4\\n' | gmx convert-tpr -s md.tpr -n index.ndx -o analysis/pl.tpr\n" +
          "printf 'Protein\\nSystem\\n' | gmx trjconv -s analysis/pl.tpr -f md.xtc -o analysis/traj.xtc -pbc mol -center",
        camera: pose([40, 24, 74], [0, 0, 0], 46),
        onEnter: (ctx) => {
          enterBeat(ctx);
          playing = true;
          buildTrajBar(ctx.hud.controlsSlot);
          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Mostra traiettoria grezza (senza -pbc mol -center)',
            false,
            (on) => {
              rawPbc = on;
              dirty = true;
              pbcShown = '';
              ctx.audio.playClick();
              ctx.flyTo(on ? pose([70, 46, 118], [0, 0, 0], 46) : pose([40, 24, 74], [0, 0, 0], 46));
            },
            'danger',
          );
          pbcCallout = createCallout(ctx.hud.controlsSlot, '', 'ok');
          updatePbcCallout(ctx);

          const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'Stato traiettoria 5 ns', 'live');
          rightCard = card;
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          body.append(strip);
          mTime = createMetricCounter(strip, 'Tempo', 'ns', '#5fe3ff');
          mGln = createMetricCounter(strip, 'd(JZ4–Gln102)', 'Å', '#00ffbb');
          mAla = createMetricCounter(strip, 'd(JZ4–Ala99)', 'Å', '#38bdf8');
          mState = createMetricCounter(strip, 'Stato H-bond', '', '#00ffbb');
          const check = document.createElement('div');
          check.className = 'topo-status';
          check.innerHTML =
            '<span class="topo-pill ok">1</span><code>gmx convert-tpr</code> → <code>pl.tpr</code> (solo Protein_JZ4)<br>' +
            '<span class="topo-pill ok">2</span><code>gmx trjconv -pbc mol -center</code> → <code>traj.xtc</code><br>' +
            '<span class="topo-pill active">!</span>Mai analizzare <code>md.xtc</code> grezzo';
          body.append(check);
          updateMetrics();
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 2
      {
        id: 'rmsd',
        title: 'RMSD, allineamento Kabsch e posa del ligando',
        subtitle: 'Primo gruppo: allineamento · secondo gruppo: misura',
        bodyHtml:
          '<p><code>gmx rms</code> sovrappone ogni fotogramma (rotazione + traslazione ottimali, Kabsch) e poi misura lo scarto. ' +
          'Allineare sul <strong>Backbone</strong> e misurare <strong>JZ4</strong> chiede: <em>il ligando si è spostato nella tasca?</em></p>',
        presenterNote:
          'Alternare le due modalità: nel fit su JZ4 il fantasma viola scivola sul ligando (Kabsch) e la curva crolla a ~0,04 nm. ' +
          'Cliccare il grafico per saltare a un istante della traiettoria.',
        bombinaCmd:
          "printf 'Backbone\\nBackbone\\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc -o analysis/rmsd_backbone.xvg -tu ns\n" +
          "printf 'Backbone\\nJZ4\\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc -o analysis/rmsd_jz4.xvg -tu ns",
        camera: pose(nearPoint(pocketT, 22, 14, 34), pocketT, 42),
        onEnter: (ctx) => {
          enterBeat(ctx);
          ghostOn = true;
          ghostBlend = 0;
          jz4Fit = false;
          tintGhost(false);
          updateGhost();

          mountFormula(
            ctx.hud.mathSlot,
            '\\text{RMSD}(t) = \\sqrt{\\frac{1}{N}\\sum_{i=1}^{N} \\|\\mathbf{r}_i(t) - \\mathbf{r}_i^{\\,\\text{rif}}\\|^2}',
            { reveal: true, accent: '#f47230', caption: 'Dopo la sovrapposizione ottimale sul primo gruppo (least-squares fit).' },
          );
          buildTrajBar(ctx.hud.mathSlot);

          const row = createBtnRow(ctx.hud.controlsSlot);
          /** Selected alignment glows with a lit LED (● emerald / ● violet); the other keeps the calm window glass (○). */
          const syncModeButtons = (fit: boolean): void => {
            bbBtn.setActive(!fit);
            jzBtn.setActive(fit);
            bbBtn.btn.innerHTML = `<span class="state-dot ${!fit ? 'on' : 'off'}"></span> Allinea su Backbone → misura JZ4 (posa)`;
            jzBtn.btn.innerHTML = `<span class="state-dot ${fit ? 'violet' : 'off'}"></span> Allinea su JZ4 → misura JZ4 (deformazione interna)`;
          };
          const setMode = (fit: boolean): void => {
            jz4Fit = fit;
            syncModeButtons(fit);
            tintGhost(fit);
            rmsdPlot?.setSeries(rmsdSeries());
            syncModeCallout();
            ctx.audio.playClick();
            if (fit) ctx.flyTo(pose(nearPoint([jzCentroid.x, jzCentroid.y, jzCentroid.z], 8, 5, 11), [jzCentroid.x, jzCentroid.y, jzCentroid.z], 34));
            else ctx.flyTo(pose(nearPoint(pocketT, 22, 14, 34), pocketT, 42));
          };
          const bbBtn = createToggleBtn(row, 'Allinea su Backbone → misura JZ4 (posa)', true, () => setMode(false), 'accent');
          const jzBtn = createToggleBtn(row, 'Allinea su JZ4 → misura JZ4 (deformazione interna)', false, () => setMode(true), 'violet');
          syncModeButtons(false);
          modeCallout = createCallout(ctx.hud.controlsSlot, '', 'ok');
          syncModeCallout();

          const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'RMSD · 5 ns', 'clic = salta nel tempo');
          rightCard = card;
          rmsdPlot = createTimeSeriesPlot(body, {
            title: 'RMSD · 5 ns',
            xLabel: 't (ns)',
            yLabel: 'RMSD (nm)',
            series: rmsdSeries(),
            yMin: 0,
            height: 210,
            onClickX: (x) => scrubTo(x),
          });
          rmsdPlot.setCursorX(playTimeNs);
          const cap = document.createElement('p');
          cap.className = 'plot-card-cap';
          cap.innerHTML =
            'Curve piatte = struttura stabile e posa conservata. Un gradino indicherebbe un cambio di orientazione, ' +
            'una crescita continua il distacco dal sito.';
          body.append(cap);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 3
      {
        id: 'rmsf',
        title: 'RMSF e visualizzazione 3D «Putty»',
        subtitle: 'Fluttuazione per residuo resa con spessore e colore del nastro 3D (confronto con il fattore B)',
        bodyHtml:
          '<p>Mentre l\'RMSD dà un valore per ogni fotogramma, l\'<strong>RMSF</strong> (<em>Root-Mean-Square Fluctuation</em>) ' +
          'assegna un valore a ciascun <strong>residuo</strong>, misurandone la mobilità attorno alla posizione media.</p>' +
          '<p>Nel modello 3D usiamo la rappresentazione grafica <strong>«Putty»</strong> (<em>tubo a spessore variabile</em>): ' +
          'il raggio e il colore del nastro codificano l\'RMSF locale (sottile e blu = rigido, spesso e arancione = mobile). ' +
          'La tasca (punti verdi) è tra le regioni più rigide: <strong>0,073 nm</strong> contro <strong>0,091 nm</strong>.</p>',
        presenterNote:
          'Cliccare i picchi nel grafico o i pulsanti: la camera vola sul residuo e lo evidenzia anche nella sequenza. ' +
          'Collegare al fattore B cristallografico: stesse anse mobili nel cristallo e in simulazione.',
        bombinaCmd:
          "printf 'Protein\\n' | gmx rmsf -s analysis/pl.tpr -f analysis/traj.xtc -o analysis/rmsf_residue.xvg -res",
        camera: pose([8, 20, 78], [0, 0, 0], 46),
        onEnter: (ctx) => {
          enterBeat(ctx);
          putty = true;
          trajRibbon?.setBaseColors(puttyColors);
          if (pocketSticks) pocketSticks.group.visible = false;
          dirty = true;

          mountFormula(
            ctx.hud.mathSlot,
            '\\begin{aligned} \\text{RMSF}_i &= \\sqrt{\\frac{1}{T}\\sum_{t=1}^{T} \\|\\mathbf{r}_i(t) - \\langle\\mathbf{r}_i\\rangle\\|^2} \\\\[4pt] B_i &= \\frac{8\\pi^2}{3}\\,\\text{RMSF}_i^{\\,2} \\end{aligned}',
            {
              reveal: true,
              accent: '#f2c14e',
              caption: 'Fluttuazione quadratica media rispetto alla posizione media ⟨rᵢ⟩ e legame diretto con il fattore B cristallografico.',
            },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          createMetricCounter(strip, 'RMSF tasca', 'nm', '#3ddc97').set(analysis.summary5ns.rmsfPocket, 3);
          createMetricCounter(strip, 'RMSF resto', 'nm', '#f47230').set(analysis.summary5ns.rmsfRest, 3);

          const row = createBtnRow(ctx.hud.controlsSlot);
          const jumps: [string, number][] = [
            ['Picco Arg119 (0,21 nm)', 119],
            ['C-term Asn163 (0,19 nm)', 163],
            ['Ansa Arg76 (0,17 nm)', 76],
            ['Tasca rigida Gln102 (0,06 nm)', 102],
          ];
          for (const [label, id] of jumps) {
            createActionBtn(
              row,
              label,
              () => {
                ctx.audio.playAtomSelect(0);
                selectTarget(id, true);
              },
              id === 102 ? 'accent' : 'default',
            );
          }
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>Visualizzazione 3D «Putty»:</strong> <span style="color:#5fa8ff">blu sottile</span> (0,04 nm, rigido) → ' +
              '<span style="color:#e2e8f0">bianco</span> → <span style="color:#f47230">arancio spesso</span> (0,21 nm, mobile). ' +
              'I picchi corrispondono alle estremità e alle anse esposte al solvente.',
            'info',
          );

          const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'RMSF per residuo', 'clic = vola al residuo');
          rightCard = card;
          const pocketY = analysis.pocketResidues.map((id) => rmsfById.get(id) ?? 0);
          rmsfPlot = createTimeSeriesPlot(body, {
            title: 'RMSF per residuo',
            xLabel: 'residuo',
            yLabel: 'RMSF (nm)',
            series: [
              {
                name: 'RMSF',
                color: '#f2c14e',
                x: analysis.rmsf.resId,
                y: analysis.rmsf.y,
                fillAlpha: 0.12,
                dots: { x: analysis.pocketResidues, y: pocketY, color: '#3ddc97' },
              },
            ],
            yMin: 0,
            height: 210,
            onClickX: (x) => {
              const id = THREE.MathUtils.clamp(Math.round(x), analysis.rmsf.resId[0] ?? 1, analysis.rmsf.resId[analysis.rmsf.resId.length - 1] ?? 163);
              ctx.audio.playAtomSelect(0);
              selectTarget(id, true);
            },
          });
          rmsfPlot.setHighlightX(typeof selTarget === 'number' ? selTarget : null);
          const cap = document.createElement('p');
          cap.className = 'plot-card-cap';
          cap.innerHTML =
            `<span style="color:#3ddc97">●</span> ${analysis.pocketResidues.length} residui della tasca: ` +
            `${fmt(analysis.summary5ns.rmsfPocket, 3)} nm vs ${fmt(analysis.summary5ns.rmsfRest, 3)} nm del resto.`;
          body.append(cap);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 4
      {
        id: 'contatti-verdetto',
        title: 'Legami a idrogeno, corona idrofobica e verdetto',
        subtitle: 'Gln102 e Ala99 — i due residui introdotti per mutagenesi',
        bodyHtml:
          '<p><code>gmx hbond</code> trova da solo <strong>Gln102 OE1</strong> e <strong>Ala99 O</strong> come accettori di ' +
          '<code>OAB–H11</code>: il legame lampeggia, presente nel <strong>61%</strong> dei fotogrammi.</p>' +
          '<p>A tenere JZ4 nella tasca è la corona idrofobica (oro), sempre presente.</p>',
        presenterNote:
          'Far scorrere la traiettoria: il legame si rompe e si riforma. Confrontare 38% (250 ps) e 61% (5 ns). ' +
          'Chiudere con le 4 domande di verifica.',
        bombinaCmd:
          "gmx hbond -f analysis/traj.xtc -s analysis/pl.tpr -r 'resname JZ4' -t 'group Protein' -num analysis/hbnum.xvg -dist analysis/hbdist.xvg -o analysis/hbond.ndx",
        camera: pose(nearPoint(pocketT, 15, 7, 19), pocketT, 38),
        onEnter: (ctx) => {
          enterBeat(ctx);
          hydroOn = true;
          setHydroColors(true);
          rig.seqBar.root.hidden = true;
          dirty = true;
          if (!playing) playing = true;

          buildTrajBar(ctx.hud.controlsSlot);
          const row = createBtnRow(ctx.hud.controlsSlot);
          let quiz: HTMLDivElement | null = null;
          createToggleBtn(
            row,
            'Domande di verifica (4)',
            false,
            (on) => {
              ctx.audio.playClick();
              if (on) quiz = buildQuiz(ctx.hud.controlsSlot);
              else {
                quiz?.remove();
                quiz = null;
              }
            },
            'accent',
          );

          const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'Legame H & verdetto', '250 ps vs 5 ns');
          rightCard = card;
          hbPlot = createTimeSeriesPlot(body, {
            xLabel: 't (ns)',
            yLabel: 'n. legami H',
            series: [{ name: 'hbnum', color: '#3ddc97', x: analysis.hbnum.t, y: analysis.hbnum.y, step: true, fillAlpha: 0.18 }],
            yMin: -0.1,
            yMax: 1.25,
            height: 115,
            onClickX: (x) => scrubTo(x),
          });
          hbPlot.setCursorX(playTimeNs);
          distPlot = createDistributionPlot(body, {
            xLabel: 'distanza D–A (nm)',
            yLabel: 'p(r)',
            curves: [{ name: 'hbdist', color: '#00ffbb', x: analysis.hbdist.r, y: analysis.hbdist.p, fillAlpha: 0.18 }],
            vLine: { x: 0.35, label: '0,35 nm soglia', color: '#f47230' },
            height: 115,
          });
          buildCmpTable(body);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
