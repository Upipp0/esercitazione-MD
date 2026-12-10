/**
 * Chapter 06 — Camera Termo-Barica (Equilibratura NVT / NPT):
 *   Beat 1: index.ndx `Protein_JZ4` + POSRES anchor springs on 24 Cα, 320 real solvent waters that thaw 0 → 300 K
 *   Beat 2: NVT at 300 K — v-rescale (canonical, σ ≈ 2,93 K) vs Berendsen (σ ≈ 0,9 K) distribution + 100 ps T(t)
 *   Beat 3: NPT at 1 bar — breathing c-rescale box, 18 POSRES springs, `refcoord-scaling = com` vs omitted trap
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { disposeObject } from '../mol/primitives';
import { createMetricCounter, mountFormula } from '../math3b1b/MathOverlay';
import { createDistributionPlot, createTimeSeriesPlot } from '../math3b1b/PlotCanvas';
import type { DistCurve, DistPlotHandle, TimeSeries, TimeSeriesHandle } from '../math3b1b/PlotCanvas';
import { createBtnRow, createCallout, createSlider, createToggleBtn, pose } from './shared';
import type { SharedRig } from './shared';

type MetricHandle = ReturnType<typeof createMetricCounter>;

// ----------------------------------------------------------------------------- helpers
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(rng(), 1e-9);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Remove + dispose meshes (via disposeObject) and also Line / Points resources. */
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

const gaussPdf = (x: number, mu: number, sigma: number): number =>
  Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));

const SIGMA_VRESCALE = 2.93;
const SIGMA_BERENDSEN = 0.9;
const RHO_FINAL = 1019.3;
const RHO_SIGMA = 3.6;
const RHO_WATER = 997;

const C_ICE = new THREE.Color(0xe6f6ff);
const C_WATER = new THREE.Color(0x38bdf8);
const C_HOT = new THREE.Color(0xf47230);
const C_COLD = new THREE.Color(0x7c9cff);
const C_CALM = new THREE.Color(0x3ddc97);
const C_STRESS = new THREE.Color(0xec4647);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function createChapter06(rig: SharedRig): ChapterDef {
  const { htb3, waterOw } = rig.data;
  const residues = htb3.residues;
  const caCenter = new THREE.Vector3();
  for (const r of residues) caCenter.add(new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]));
  caCenter.divideScalar(Math.max(1, residues.length));
  let rMaxCa = 0;
  for (const r of residues) rMaxCa = Math.max(rMaxCa, caCenter.distanceTo(new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2])));
  const caVec = (i: number): THREE.Vector3 => {
    const r = residues[i];
    return new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]);
  };

  // ------------------------------------------------------------------------- solvent sample (lazy, cached)
  const N_WATER = 320;
  let waterBase: Float32Array | null = null;
  let waterPhase: Float32Array | null = null;
  let waterFreq: Float32Array | null = null;
  let waterN = 0;

  const ensureWaterSample = (): void => {
    if (waterBase) return;
    const nW = Math.floor(waterOw.length / 3);
    const R2 = 26 * 26;
    const CORE2 = 5.2 * 5.2;
    const cand: number[] = [];
    for (let i = 0; i < nW; i++) {
      const wx = waterOw[i * 3];
      const wy = waterOw[i * 3 + 1];
      const wz = waterOw[i * 3 + 2];
      const cx = wx - caCenter.x;
      const cy = wy - caCenter.y;
      const cz = wz - caCenter.z;
      if (cx * cx + cy * cy + cz * cz > R2) continue;
      let core = false;
      for (const r of residues) {
        const dx = wx - r.ca[0];
        const dy = wy - r.ca[1];
        const dz = wz - r.ca[2];
        if (dx * dx + dy * dy + dz * dz < CORE2) {
          core = true;
          break;
        }
      }
      if (!core) cand.push(i);
    }
    waterN = Math.min(N_WATER, cand.length);
    waterBase = new Float32Array(waterN * 3);
    waterPhase = new Float32Array(waterN * 3);
    waterFreq = new Float32Array(waterN * 3);
    const stride = cand.length / Math.max(1, waterN);
    const rng = mulberry32(606);
    for (let k = 0; k < waterN; k++) {
      const idx = cand[Math.min(cand.length - 1, Math.floor(k * stride))];
      waterBase[k * 3] = waterOw[idx * 3];
      waterBase[k * 3 + 1] = waterOw[idx * 3 + 1];
      waterBase[k * 3 + 2] = waterOw[idx * 3 + 2];
      for (let c = 0; c < 3; c++) {
        waterPhase[k * 3 + c] = rng() * Math.PI * 2;
        waterFreq[k * 3 + c] = 5.5 + rng() * 4.5;
      }
    }
  };

  // ------------------------------------------------------------------------- shared thermal state
  let overlay: THREE.Group | null = null;
  let waterMesh: THREE.InstancedMesh | null = null;
  let waterMat: THREE.MeshStandardMaterial | null = null;
  let heat = 0;
  let heatTarget = 0;
  let tempK = 300;
  let thermalClock = 0;
  const tmpColor = new THREE.Color();
  const m4 = new THREE.Matrix4();

  // box scaling (NPT): x' = corner + s (x − corner)
  let boxScale = 1;
  const boxCorner = new THREE.Vector3();
  let boxActive = false;

  // Beat 1: POSRES rings
  let posresGroup: THREE.Group | null = null;
  let posresRingMat: THREE.MeshBasicMaterial | null = null;
  let posresSpringMat: THREE.MeshBasicMaterial | null = null;
  let tempMetric: MetricHandle | null = null;
  let metricTimer = 0;

  // Beat 2: NVT
  let thermostat: 'vrescale' | 'berendsen' = 'vrescale';
  let distPlot: DistPlotHandle | null = null;
  let tsPlot: TimeSeriesHandle | null = null;
  let nvtSeriesY: number[] = [];
  let nvtCursor = 0;
  let tInstMetric: MetricHandle | null = null;
  let tRefMetric: MetricHandle | null = null;
  let sigmaMetric: MetricHandle | null = null;

  // Beat 3: NPT
  let boxGroup: THREE.Group | null = null;
  let springMesh: THREE.InstancedMesh | null = null;
  let springMat: THREE.MeshBasicMaterial | null = null;
  let anchorMesh: THREE.InstancedMesh | null = null;
  let anchorMat: THREE.MeshStandardMaterial | null = null;
  let springIdx: number[] = [];
  let refcoordCom = true;
  let densPlot: TimeSeriesHandle | null = null;
  let densSeriesY: number[] = [];
  let densCursor = 0;
  let pressMetric: MetricHandle | null = null;
  let densMetric: MetricHandle | null = null;
  const pressRng = mulberry32(1013);

  let rightCard: HTMLDivElement | null = null;

  // ------------------------------------------------------------------------- cleanup
  const clearBeat = (ctx: AppContext): void => {
    if (overlay) disposeDeep(overlay);
    overlay = null;
    waterMesh = null;
    waterMat = null;
    posresGroup = null;
    posresRingMat = null;
    posresSpringMat = null;
    boxGroup = null;
    springMesh = null;
    springMat = null;
    anchorMesh = null;
    anchorMat = null;
    boxActive = false;
    boxScale = 1;
    distPlot?.dispose();
    distPlot = null;
    tsPlot?.dispose();
    tsPlot = null;
    densPlot?.dispose();
    densPlot = null;
    if (rightCard) {
      rightCard.remove();
      rightCard = null;
    }
    tempMetric = null;
    tInstMetric = null;
    tRefMetric = null;
    sigmaMetric = null;
    pressMetric = null;
    densMetric = null;
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
    rig.viewer.root.position.set(0, 0, 0);
  };

  const setProteinLook = (opts: { showPanel: boolean; showSeq: boolean }): void => {
    rig.setStandard3htb(true, opts);
    rig.viewer.root.position.set(0, 0, 0);
    rig.viewer.root.scale.setScalar(1);
    rig.viewer.setSurfaceVisible(false);
    rig.viewer.setCartoonVisible(true);
    rig.viewer.setPocketVisible(false);
    rig.viewer.setInteractionsVisible(true, false);
    rig.panel.syncToolbar(rig.viewer.getVisibilityState());
  };

  // ------------------------------------------------------------------------- builders
  const buildWaters = (parent: THREE.Group): void => {
    ensureWaterSample();
    waterMat = new THREE.MeshStandardMaterial({
      color: C_ICE.clone(),
      emissive: C_ICE.clone(),
      emissiveIntensity: 0.32,
      roughness: 0.28,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
    });
    waterMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.62, 12, 9), waterMat, Math.max(1, waterN));
    waterMesh.count = waterN;
    waterMesh.frustumCulled = false;
    parent.add(waterMesh);
    updateWaters();
  };

  const updateWaters = (): void => {
    if (!waterMesh || !waterBase || !waterPhase || !waterFreq || !waterMat) return;
    const tf = Math.sqrt(Math.max(tempK, 1) / 300);
    const amp = 1.25 * heat * tf;
    const drift = 0.55 * heat * tf;
    const tc = thermalClock;
    for (let i = 0; i < waterN; i++) {
      const o = i * 3;
      let x = waterBase[o] + amp * Math.sin(tc * waterFreq[o] + waterPhase[o]) + drift * Math.sin(tc * 0.9 + waterPhase[o + 1]);
      let y = waterBase[o + 1] + amp * Math.sin(tc * waterFreq[o + 1] + waterPhase[o + 1]) + drift * Math.sin(tc * 0.7 + waterPhase[o + 2]);
      let z = waterBase[o + 2] + amp * Math.sin(tc * waterFreq[o + 2] + waterPhase[o + 2]) + drift * Math.sin(tc * 1.1 + waterPhase[o]);
      if (boxActive) {
        x = boxCorner.x + boxScale * (x - boxCorner.x);
        y = boxCorner.y + boxScale * (y - boxCorner.y);
        z = boxCorner.z + boxScale * (z - boxCorner.z);
      }
      m4.makeTranslation(x, y, z);
      waterMesh.setMatrixAt(i, m4);
    }
    waterMesh.instanceMatrix.needsUpdate = true;

    tmpColor.copy(C_WATER);
    if (tempK > 300) tmpColor.lerp(C_HOT, Math.min(1, (tempK - 300) / 50) * 0.8);
    else tmpColor.lerp(C_COLD, Math.min(1, (300 - tempK) / 50) * 0.6);
    waterMat.color.copy(C_ICE).lerp(tmpColor, heat);
    waterMat.emissive.copy(waterMat.color);
  };

  const buildPosres = (parent: THREE.Group): void => {
    posresGroup = new THREE.Group();
    posresGroup.name = 'posres-anchors';
    posresRingMat = new THREE.MeshBasicMaterial({
      color: 0x5fe3ff,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      toneMapped: false,
    });
    posresSpringMat = new THREE.MeshBasicMaterial({
      color: 0x8ef6ff,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      toneMapped: false,
    });
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x5fe3ff,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const ringGeo = new THREE.TorusGeometry(1.25, 0.09, 8, 36);
    const pinGeo = new THREE.OctahedronGeometry(0.55);
    const n = residues.length;
    const N_POS = 24;
    for (let k = 0; k < N_POS; k++) {
      const idx = Math.round((k * (n - 1)) / (N_POS - 1));
      const ca = caVec(idx);
      const radial = ca.clone().sub(caCenter);
      if (radial.lengthSq() < 1e-6) radial.copy(Y_AXIS);
      radial.normalize();

      const ring = new THREE.Mesh(ringGeo, posresRingMat);
      ring.position.copy(ca);
      ring.quaternion.setFromUnitVectors(Z_AXIS, radial);
      posresGroup.add(ring);

      const len = 3.6;
      const anchor = ca.clone().addScaledVector(radial, len);
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.copy(anchor);
      posresGroup.add(pin);

      const u = new THREE.Vector3().crossVectors(radial, Math.abs(radial.y) < 0.9 ? Y_AXIS : X_AXIS).normalize();
      const w = new THREE.Vector3().crossVectors(radial, u);
      const pts: THREE.Vector3[] = [];
      const SEG = 56;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const th = t * Math.PI * 2 * 4.5;
        const envelope = Math.sin(Math.PI * t) ** 0.35;
        pts.push(
          ca
            .clone()
            .addScaledVector(radial, len * t)
            .addScaledVector(u, Math.cos(th) * 0.34 * envelope)
            .addScaledVector(w, Math.sin(th) * 0.34 * envelope),
        );
      }
      const coil = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.055, 5, false),
        posresSpringMat,
      );
      posresGroup.add(coil);
    }
    parent.add(posresGroup);
  };

  // ------------------------------------------------------------------------- NVT synthetic data
  const T_STEP = 0.2;
  const T_X: number[] = Array.from({ length: Math.round(100 / T_STEP) + 1 }, (_, i) => +(i * T_STEP).toFixed(2));

  const buildNvtSeries = (): TimeSeries[] => {
    const rng = mulberry32(thermostat === 'vrescale' ? 300 : 301);
    const sigma = thermostat === 'vrescale' ? SIGMA_VRESCALE : SIGMA_BERENDSEN;
    const rho = thermostat === 'vrescale' ? 0.55 : 0.9;
    const y: number[] = [];
    let noise = 0;
    for (const t of T_X) {
      noise = rho * noise + Math.sqrt(1 - rho * rho) * sigma * gaussian(rng);
      y.push(tempK - 7 * Math.exp(-t / 0.6) + noise);
    }
    nvtSeriesY = y;
    return [
      {
        name: thermostat === 'vrescale' ? 'v-rescale · T(t)' : 'Berendsen · T(t)',
        color: thermostat === 'vrescale' ? '#5fe3ff' : '#ec4647',
        x: T_X,
        y,
        fillAlpha: 0.12,
      },
    ];
  };

  const buildDistCurves = (): { curves: DistCurve[]; vLine: { x: number; label: string; color: string } } => {
    const xs: number[] = [];
    for (let i = 0; i <= 160; i++) xs.push(tempK - 14 + (28 * i) / 160);
    const canon: DistCurve = {
      name: 'canonico (σ = 2,93 K)',
      color: '#5fe3ff',
      x: xs,
      y: xs.map((x) => gaussPdf(x, tempK, SIGMA_VRESCALE)),
      fillAlpha: thermostat === 'vrescale' ? 0.22 : 0,
      dashed: thermostat !== 'vrescale',
    };
    const curves: DistCurve[] = [canon];
    if (thermostat === 'berendsen') {
      curves.push({
        name: 'Berendsen (σ ≈ 0,9 K)',
        color: '#ec4647',
        x: xs,
        y: xs.map((x) => gaussPdf(x, tempK, SIGMA_BERENDSEN)),
        fillAlpha: 0.24,
      });
    }
    return { curves, vLine: { x: tempK, label: `ref-t = ${tempK} K`, color: '#f2a600' } };
  };

  const refreshNvt = (): void => {
    const d = buildDistCurves();
    distPlot?.updateCurves(d.curves, d.vLine);
    tsPlot?.setSeries(buildNvtSeries());
    tRefMetric?.set(tempK, 0);
    sigmaMetric?.set(thermostat === 'vrescale' ? SIGMA_VRESCALE : SIGMA_BERENDSEN, 2);
  };

  // ------------------------------------------------------------------------- NPT synthetic data
  const D_X: number[] = Array.from({ length: 201 }, (_, i) => i * 0.5);
  const buildDensitySeries = (): TimeSeries[] => {
    const rng = mulberry32(1019);
    let noise = 0;
    const y: number[] = [];
    for (const t of D_X) {
      noise = 0.7 * noise + Math.sqrt(1 - 0.49) * RHO_SIGMA * gaussian(rng);
      y.push(RHO_FINAL - (RHO_FINAL - 990) * Math.exp(-t / 5.5) + noise * Math.min(1, 0.35 + t / 8));
    }
    densSeriesY = y;
    return [{ name: 'densità ρ(t)', color: '#3ddc97', x: D_X, y, fillAlpha: 0.1 }];
  };

  const buildNptScene = (parent: THREE.Group): void => {
    const L0 = 2 * (rMaxCa + 6);
    boxCorner.copy(caCenter).addScalar(-L0 / 2);
    boxActive = true;
    boxScale = 1;

    boxGroup = new THREE.Group();
    boxGroup.name = 'npt-box';
    boxGroup.position.copy(boxCorner);
    const boxGeo = new THREE.BoxGeometry(L0, L0, L0);
    boxGeo.translate(L0 / 2, L0 / 2, L0 / 2);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: 0.85, toneMapped: false }),
    );
    const faces = new THREE.Mesh(
      boxGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.045,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const cornerMark = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xf2a600, toneMapped: false }),
    );
    boxGroup.add(faces, edges, cornerMark);
    parent.add(boxGroup);

    // POSRES reference springs (18 Cα)
    const n = residues.length;
    const N_SPR = 18;
    springIdx = [];
    for (let k = 0; k < N_SPR; k++) springIdx.push(Math.min(n - 1, Math.round((k * (n - 1)) / (N_SPR - 1))));
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false);
    cyl.translate(0, 0.5, 0);
    springMat = new THREE.MeshBasicMaterial({ color: C_CALM.clone(), toneMapped: false });
    springMesh = new THREE.InstancedMesh(cyl, springMat, N_SPR);
    springMesh.frustumCulled = false;
    anchorMat = new THREE.MeshStandardMaterial({
      color: C_CALM.clone(),
      emissive: C_CALM.clone(),
      emissiveIntensity: 0.7,
      roughness: 0.3,
    });
    anchorMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62), anchorMat, N_SPR);
    anchorMesh.frustumCulled = false;
    parent.add(springMesh, anchorMesh);
  };

  const qTmp = new THREE.Quaternion();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const vDisp = new THREE.Vector3();
  const qIdent = new THREE.Quaternion();

  const updateNpt = (elapsed: number): void => {
    if (!boxGroup || !springMesh || !anchorMesh || !springMat || !anchorMat) return;
    // c-rescale breathing: box oscillates by ~6 % around its reference size
    boxScale = 1 - 0.045 * (1 - Math.cos((elapsed * Math.PI * 2) / 6.5)) - 0.004 * Math.sin(elapsed * 3.1);
    boxGroup.scale.setScalar(boxScale);
    // protein COM follows the scaling about the box origin (corner)
    vDisp.copy(caCenter).sub(boxCorner).multiplyScalar(boxScale - 1);
    rig.viewer.root.position.copy(vDisp);

    let maxStretch = 0;
    springIdx.forEach((ri, k) => {
      const r = residues[ri];
      // current (restrained) atom position, with small thermal wobble
      vA.set(r.ca[0], r.ca[1], r.ca[2]).add(vDisp);
      vA.x += 0.35 * Math.sin(elapsed * 4.1 + k * 1.7);
      vA.y += 0.35 * Math.sin(elapsed * 3.7 + k * 2.3);
      vA.z += 0.35 * Math.sin(elapsed * 4.5 + k * 0.9);
      // reference anchor: scaled with COM (com) or frozen in place (omitted)
      vB.set(r.ca[0], r.ca[1], r.ca[2]);
      if (refcoordCom) vB.add(vDisp);
      vDir.subVectors(vA, vB);
      const len = vDir.length();
      maxStretch = Math.max(maxStretch, len);
      if (len > 1e-4) qTmp.setFromUnitVectors(Y_AXIS, vDir.divideScalar(len));
      else qTmp.identity();
      const radius = refcoordCom ? 0.2 : 0.16 + Math.min(0.1, len * 0.02);
      m4.compose(vB, qTmp, vScale.set(radius, Math.max(len, 0.01), radius));
      springMesh!.setMatrixAt(k, m4);
      m4.compose(vB, qIdent, vScale.setScalar(1));
      anchorMesh!.setMatrixAt(k, m4);
    });
    springMesh.instanceMatrix.needsUpdate = true;
    anchorMesh.instanceMatrix.needsUpdate = true;
    const stress = Math.min(1, Math.max(0, (maxStretch - 0.8) / 2.6));
    springMat.color.copy(C_CALM).lerp(C_STRESS, stress);
    anchorMat.color.copy(springMat.color);
    anchorMat.emissive.copy(springMat.color);
  };

  // ------------------------------------------------------------------------- chapter
  return {
    id: '06',
    shortLabel: '06',
    title: 'Equilibratura',
    stationName: 'Camera Termo-Barica',
    mood: 'thermal',
    unmount: (ctx) => {
      clearBeat(ctx);
      ctx.setPlayPauseHandler(null);
      rig.viewer.root.position.set(0, 0, 0);
      rig.viewer.root.scale.setScalar(1);
      rig.viewer.setSurfaceVisible(true);
      rig.viewer.setCartoonVisible(true);
      rig.viewer.setPocketVisible(false);
      rig.viewer.setInteractionsVisible(true, false);
      rig.setStandard3htb(true);
    },
    update: (dt, elapsed) => {
      heat += (heatTarget - heat) * Math.min(1, dt * 1.4);
      if (Math.abs(heat - heatTarget) < 0.002) heat = heatTarget;
      const tf = Math.sqrt(Math.max(tempK, 1) / 300);
      thermalClock += dt * (0.2 + 0.8 * heat) * tf;

      updateNpt(elapsed);
      updateWaters();

      if (posresRingMat && posresSpringMat) {
        const p = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
        posresRingMat.opacity = 0.5 + 0.35 * p;
        posresSpringMat.opacity = 0.55 + 0.3 * (1 - p);
      }

      metricTimer += dt;
      const tick = metricTimer > 0.22;
      if (tick) metricTimer = 0;

      if (tempMetric && tick) tempMetric.set(heat * tempK, 0);

      if (tsPlot && nvtSeriesY.length > 0) {
        nvtCursor = (nvtCursor + dt * 9) % 100;
        tsPlot.setCursorX(nvtCursor);
        if (tick) {
          const i = Math.min(nvtSeriesY.length - 1, Math.round(nvtCursor / T_STEP));
          tInstMetric?.set(nvtSeriesY[i], 1);
        }
      }

      if (densPlot && densSeriesY.length > 0) {
        densCursor = (densCursor + dt * 8) % 100;
        densPlot.setCursorX(densCursor);
        if (tick) {
          const i = Math.min(densSeriesY.length - 1, Math.round(densCursor / 0.5));
          densMetric?.set(densSeriesY[i], 1);
          pressMetric?.set(1 + 155 * gaussian(pressRng), 0);
        }
      }
    },
    beats: [
      // ======================================================================= Beat 1
      {
        id: 'index-posres',
        title: 'Indice Protein_JZ4 e vincoli di posizione',
        subtitle: 'Dal sistema congelato a 0 K al solvente in moto termico, con il soluto ancorato',
        bodyHtml:
          '<p>Dopo la minimizzazione il sistema è a <strong>0 K</strong>. Con <code>-DPOSRES -DPOSRES_LIG</code> ' +
          '(<code>1000 kJ mol⁻¹ nm⁻²</code>, anelli ciano) il soluto resta ancorato mentre il solvente si riscalda.</p>' +
          '<p>Il termostato accoppia <strong>due gruppi</strong> (<code>Protein_JZ4</code> e <code>Water_and_ions</code>): ' +
          'mai un termostato separato sui soli 22 atomi del ligando (fluttuazioni <em>∝ 1/√N</em>).</p>',
        presenterNote:
          'Accendere il riscaldamento: le acque si "scongelano" e iniziano ad agitarsi, mentre proteina e JZ4 restano ancorate ' +
          'dalle molle POSRES. Ricordare che in make_ndx il gruppo 1 è Protein, il 13 è JZ4 e il nuovo gruppo è il 21.',
        bombinaCmd: 'gmx make_ndx -f solv_ions.gro -o index.ndx\n# digita: 1 | 13 -> name 21 Protein_JZ4 -> q',
        camera: pose([34, 18, 62], [0, 0, 0], 46),
        onEnter: (ctx) => {
          clearBeat(ctx);
          setProteinLook({ showPanel: true, showSeq: true });
          tempK = 300;
          heat = 0;
          heatTarget = 0;

          overlay = new THREE.Group();
          overlay.name = 'ch06-posres';
          buildPosres(overlay);
          buildWaters(overlay);
          ctx.space.stageGroup.add(overlay);

          mountFormula(
            ctx.hud.mathSlot,
            'V_{\\text{posres}} = \\tfrac{1}{2}\\,k\\,\\lvert \\mathbf{r}_i - \\mathbf{r}_i^{\\,\\text{rif}} \\rvert^2,\\quad k = 1000\\ \\text{kJ mol}^{-1}\\text{nm}^{-2}',
            { reveal: true, accent: '#5fe3ff', caption: 'Molla armonica verso le coordinate di riferimento fornite con -r.' },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          tempMetric = createMetricCounter(strip, 'T solvente', 'K', '#f47230');
          tempMetric.set(0, 0);
          createMetricCounter(strip, 'Ancore mostrate', 'Cα', '#5fe3ff').set(24, 0);

          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Riscalda solvente (0 → 300 K)',
            false,
            (on) => {
              heatTarget = on ? 1 : 0;
              if (on) ctx.audio.playChordSuccess();
              else ctx.audio.playClick();
            },
            'accent',
          );
          createToggleBtn(row, 'Mostra molle POSRES (1000 kJ mol⁻¹ nm⁻²)', true, (on) => {
            if (posresGroup) posresGroup.visible = on;
            ctx.audio.playClick();
          });
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>index.ndx:</strong> <code>1 | 13</code> unisce <code>Protein</code> e <code>JZ4</code> nel nuovo gruppo ' +
              '21 <code>Protein_JZ4</code> → <code>tc-grps = Protein_JZ4 Water_and_ions</code>. Mai un termostato separato ' +
              'per un ligando da 22 atomi!',
            'info',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 2
      {
        id: 'nvt',
        title: 'Termostato NVT a 300 K: v-rescale contro Berendsen',
        subtitle: 'N, V, T costanti · 100 ps · tau-t = 0,1 ps',
        bodyHtml:
          '<p>A volume fisso (<strong>NVT</strong>), <code>v-rescale</code> (Bussi 2007) porta il sistema a <strong>300 K</strong> ' +
          'con fluttuazioni canoniche attese (<strong>±2,93 K</strong>), mentre <em>Berendsen</em> (deprecato) le sopprime.</p>',
        presenterNote:
          'Trascinare la temperatura: il picco si sposta e le acque accelerano o rallentano. Poi attivare Berendsen: ' +
          'la media resta giusta, ma la larghezza è sbagliata → campionamento non canonico.',
        bombinaCmd:
          'gmx grompp -f ../mdp/nvt.mdp -c em.gro -r em.gro -p topol.top -n index.ndx -o nvt.tpr\ngmx mdrun -deffnm nvt -nt 2',
        camera: pose([-42, 20, 56], [0, 0, 0], 46),
        onEnter: (ctx) => {
          clearBeat(ctx);
          setProteinLook({ showPanel: false, showSeq: false });
          thermostat = 'vrescale';
          tempK = 300;
          heat = 1;
          heatTarget = 1;
          nvtCursor = 0;

          overlay = new THREE.Group();
          overlay.name = 'ch06-nvt';
          buildWaters(overlay);
          ctx.space.stageGroup.add(overlay);

          // mathSlot: metrics + temperature distribution
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          tRefMetric = createMetricCounter(strip, 'ref-t', 'K', '#f2a600');
          tInstMetric = createMetricCounter(strip, 'T istantanea', 'K', '#5fe3ff');
          sigmaMetric = createMetricCounter(strip, 'σ_T', 'K', '#3ddc97');
          const d = buildDistCurves();
          distPlot = createDistributionPlot(ctx.hud.mathSlot, {
            title: 'Distribuzione di T istantanea',
            xLabel: 'T (K)',
            yLabel: 'P(T)',
            curves: d.curves,
            vLine: d.vLine,
            height: 165,
          });

          // rightSlot: live 100 ps T(t)
          const card = mountGlassCard(ctx.hud.rightSlot, 'NVT · temperature.xvg', '100 ps · 300 K');
          rightCard = card.card;
          tsPlot = createTimeSeriesPlot(card.body, {
            xLabel: 'tempo (ps)',
            yLabel: 'T (K)',
            series: buildNvtSeries(),
            hLine: { y: 300, label: '300 K', color: '#f2a600' },
            height: 175,
          });
          const cap = document.createElement('p');
          cap.className = 'plot-card-cap';
          cap.innerHTML = '<code>gmx energy</code> → Temperature: media <strong>300,02 K</strong>, RMSD <strong>2,93 K</strong>.';
          card.body.append(cap);
          refreshNvt();

          // controls
          const info = createCallout(
            ctx.hud.controlsSlot,
            '<strong>v-rescale:</strong> fluttuazioni canoniche di ±3 K attorno a 300 K — fisicamente corrette.',
            'ok',
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          const vr = createToggleBtn(
            row,
            'v-rescale (Bussi 2007 · canonico)',
            true,
            () => {
              thermostat = 'vrescale';
              vr.setActive(true);
              be.setActive(false);
              info.className = 'ctrl-callout tone-ok';
              info.innerHTML =
                '<strong>v-rescale:</strong> fluttuazioni canoniche di ±3 K attorno a 300 K — fisicamente corrette.';
              ctx.audio.playChordSuccess();
              refreshNvt();
            },
            'accent',
          );
          const be = createToggleBtn(
            row,
            'Berendsen (deprecato · troppo stretto)',
            false,
            () => {
              thermostat = 'berendsen';
              vr.setActive(false);
              be.setActive(true);
              info.className = 'ctrl-callout tone-warn';
              info.innerHTML =
                '<strong>Berendsen:</strong> la media è giusta, ma le fluttuazioni (σ ≈ 0,9 K) sono soppresse artificialmente: ' +
                'la distribuzione non è canonica e le proprietà che dipendono dalle fluttuazioni risultano errate.';
              ctx.audio.playWarning();
              refreshNvt();
            },
            'danger',
          );
          createSlider(
            ctx.hud.controlsSlot,
            'Temperatura di riferimento (ref-t)',
            250,
            350,
            1,
            300,
            (v) => `${v} K`,
            (v) => {
              tempK = v;
              refreshNvt();
            },
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 3
      {
        id: 'npt',
        title: 'Barostato NPT a 1 bar, densità e refcoord-scaling = com',
        subtitle: 'c-rescale · tau-p = 1,0 ps · compressibility = 4,5·10⁻⁵ bar⁻¹',
        bodyHtml:
          '<p>In <strong>NPT</strong>, il barostato <em>c-rescale</em> ridimensiona di continuo la scatola per portare la pressione a ' +
          '<strong>1 bar</strong> (fluttuazioni istantanee ±155 bar) e la densità a <strong>1019,3 kg/m³</strong>.</p>' +
          '<p><strong>Perché serve <code>refcoord-scaling = com</code>?</strong> Con i vincoli <code>POSRES</code>, ogni atomo pesante ' +
          'è legato da una molla a una coordinata di riferimento (<code>-r nvt.gro</code>). Quando il barostato comprime o espande la ' +
          'scatola, sposta anche la proteina: se le ancore restassero ferme nello spazio (<code>no</code>, default), le molle si ' +
          'allungherebbero artificialmente generando <strong>tensioni spurie</strong>. L\'opzione <code>com</code> trasla rigidamente le ' +
          'ancore insieme al <strong>centro di massa (COM)</strong> della proteina, evitando forze fittizie senza deformarne la ' +
          'struttura interna.</p>',
        presenterNote:
          'Mostrare prima com (molle corte, verdi), poi omettere l\'opzione: la scatola respira, la proteina si sposta con ' +
          'il riscalamento ma le ancore restano ferme → molle rosse e tese. Spigolo arancione = origine del riscalamento.',
        bombinaCmd:
          'gmx grompp -f ../mdp/npt.mdp -c nvt.gro -r nvt.gro -t nvt.cpt -p topol.top -n index.ndx -o npt.tpr\ngmx mdrun -deffnm npt -nt 2',
        camera: pose([62, 40, 96], [0, 0, 0], 46),
        onEnter: (ctx) => {
          clearBeat(ctx);
          setProteinLook({ showPanel: false, showSeq: false });
          tempK = 300;
          heat = 1;
          heatTarget = 1;
          refcoordCom = true;
          densCursor = 0;

          overlay = new THREE.Group();
          overlay.name = 'ch06-npt';
          buildNptScene(overlay);
          buildWaters(overlay);
          ctx.space.stageGroup.add(overlay);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          createMetricCounter(strip, 'Pressione media', 'bar', '#f2a600').set(1, 0);
          pressMetric = createMetricCounter(strip, 'P istantanea (±155)', 'bar', '#f47230');
          densMetric = createMetricCounter(strip, 'Densità', 'kg/m³', '#3ddc97');
          densMetric.set(RHO_FINAL, 1);
          createMetricCounter(strip, 'Acqua pura', 'kg/m³', '#5fe3ff').set(RHO_WATER, 0);

          const card = mountGlassCard(ctx.hud.rightSlot, 'NPT · densità', '100 ps · 1 bar');
          rightCard = card.card;
          densPlot = createTimeSeriesPlot(card.body, {
            xLabel: 'tempo (ps)',
            yLabel: 'ρ (kg/m³)',
            series: buildDensitySeries(),
            hLine: { y: RHO_WATER, label: 'acqua pura 997 kg/m³', color: '#5fe3ff' },
            height: 175,
          });
          const cap = document.createElement('p');
          cap.className = 'plot-card-cap';
          cap.innerHTML = 'Density: <strong>1019,3 ± 3,6 kg/m³</strong> · Pressure: media compatibile con 1 bar, RMSD 155 bar.';
          card.body.append(cap);

          const COM_HTML =
            '<strong>✓ <code>refcoord-scaling = com</code> (corretto):</strong> mentre la scatola respira, il barostato riscala il ' +
            '<strong>centro di massa (COM)</strong> della proteina e trascina in blocco le ancore POSRES (ottàedri verdi). Le molle ' +
            'restano corte e rilassate e la geometria interna della proteina non viene stirata.';
          const OMIT_HTML =
            '<strong>⚠ <code>refcoord-scaling = no</code> (omesso — trappola!):</strong> la scatola si ridimensiona attorno allo ' +
            'spigolo arancione trascinando con sé la proteina, ma le ancore POSRES restano bloccate alle coordinate fisse di ' +
            '<code>-r nvt.gro</code>. Le molle si tendono diventando <strong>rosse</strong> e introducono forze artificiali su ' +
            'pressione e struttura!';
          const info = createCallout(ctx.hud.controlsSlot, COM_HTML, 'ok');
          const row = createBtnRow(ctx.hud.controlsSlot);
          const comBtn = createToggleBtn(
            row,
            'refcoord-scaling = com (corretto)',
            true,
            () => {
              refcoordCom = true;
              comBtn.setActive(true);
              omitBtn.setActive(false);
              info.className = 'ctrl-callout tone-ok';
              info.innerHTML = COM_HTML;
              ctx.audio.playChordSuccess();
            },
            'accent',
          );
          const omitBtn = createToggleBtn(
            row,
            'Ometti refcoord-scaling (trappola!)',
            false,
            () => {
              refcoordCom = false;
              comBtn.setActive(false);
              omitBtn.setActive(true);
              info.className = 'ctrl-callout tone-warn';
              info.innerHTML = OMIT_HTML;
              ctx.audio.playWarning();
            },
            'danger',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
