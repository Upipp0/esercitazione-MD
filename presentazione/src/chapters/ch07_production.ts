/**
 * Chapter 07 — Console Integratore (Produzione e prestazioni):
 *   Beat 1: free production md.mdp (no POSRES) — nsteps, compressed-x-grps, md.log CPU breakdown
 *   Beat 2: 3B1B Leap-Frog lab — vibrating X–H bond, Δt slider, LINCS h-bonds, HMR ×3, live stability plot
 *   Beat 3: Live Verlet neighbour-list simulator (r_taglio, r_lista, nstlist rebuild pulses)
 *   Beat 4: Bombina thread-scaling benchmark, -ntomp trap, CTA → lightspeed warp 07 → 08
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { disposeObject } from '../mol/primitives';
import { createMetricCounter, mountFormula } from '../math3b1b/MathOverlay';
import { createLeapFrogPlot } from '../math3b1b/PlotCanvas';
import type { LeapFrogPlotHandle } from '../math3b1b/PlotCanvas';
import { createActionBtn, createBtnRow, createCallout, createSlider, createToggleBtn, pose } from './shared';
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

const X_AXIS = new THREE.Vector3(1, 0, 0);

// Leap-frog lab
const DT_MAX_FREE = 1.0;
const DT_MAX_HBONDS = 2.4;
const DT_MAX_HMR = 4.4;
const BOND_L0 = 6.0;
const HEAVY_POS = new THREE.Vector3(-3.2, 0, 0);
const CRIMSON = 0xec4647;

// Verlet lab
const N_PART = 42;
const R_CUT = 9.0;
const BOUND_XZ = 20;
const BOUND_Y = 7;
const STEP_RATE = 20;
const STEP_SPEED = 0.085;
const rListFor = (nst: number): number => 10.8 + ((nst - 10) / 70) * (16.5 - 10.8);

// Bombina benchmark (guida/07)
const BENCH: { nt: number; nsday: number; nsLabel: string; time: string; eff: string; note?: string }[] = [
  { nt: 2, nsday: 22.6, nsLabel: '22,6', time: '16 min', eff: '100%' },
  { nt: 4, nsday: 43.4, nsLabel: '43,4', time: '8 min', eff: '96%' },
  { nt: 8, nsday: 74.9, nsLabel: '74,9', time: '5 min', eff: '83%' },
  { nt: 16, nsday: 123.4, nsLabel: '123,4', time: '3 min', eff: '68%' },
  { nt: 32, nsday: 134.0, nsLabel: '134,0', time: '2,7 min', eff: '37%', note: 'solo +9% con hyper-threading!' },
];

export function createChapter07(rig: SharedRig): ChapterDef {
  let overlay: THREE.Group | null = null;
  let rightCard: HTMLDivElement | null = null;

  // Beat 1
  let breathing = false;

  // Beat 2: leap-frog lab
  let leapPlot: LeapFrogPlotHandle | null = null;
  let heavyMesh: THREE.Mesh | null = null;
  let hMesh: THREE.Mesh | null = null;
  let haloMesh: THREE.Mesh | null = null;
  let coilMesh: THREE.Mesh | null = null;
  let rodMesh: THREE.Mesh | null = null;
  let hMat: THREE.MeshStandardMaterial | null = null;
  let coilMat: THREE.MeshStandardMaterial | null = null;
  let rodMat: THREE.MeshStandardMaterial | null = null;
  let haloMat: THREE.MeshBasicMaterial | null = null;
  let dtFs = 2.0;
  let hbonds = true;
  let hmr = false;
  let wasUnstable = false;
  let animPhase = 0;
  let oscClock = 0;
  let blowAmp = 0.15;
  let bondPaused = false;
  let frozenJitter = 0;
  let frozenNoise = 0;
  let lincsBtnEl: HTMLButtonElement | null = null;
  let hmrBtnEl: HTMLButtonElement | null = null;
  let statusStrip: HTMLDivElement | null = null;
  let haloScale = 1;
  let heavyScale = 1;
  let labCallout: HTMLDivElement | null = null;
  let dtMetric: MetricHandle | null = null;
  let dtMaxMetric: MetricHandle | null = null;
  let ratioMetric: MetricHandle | null = null;
  const labRng = mulberry32(707);

  // Beat 3: Verlet lab
  let vPos: Float32Array | null = null;
  let vVel: Float32Array | null = null;
  let vInList: Uint8Array | null = null;
  let vInsideAtRebuild: Uint8Array | null = null;
  let vCrossed: Uint8Array | null = null;
  let partMesh: THREE.InstancedMesh | null = null;
  let listRing: THREE.Mesh | null = null;
  let listSphere: THREE.Mesh | null = null;
  let pulseRing: THREE.Mesh | null = null;
  let pulseMat: THREE.MeshBasicMaterial | null = null;
  let vecLines: THREE.LineSegments | null = null;
  let nstlist = 20;
  let rList = rListFor(20);
  let rListShown = rList;
  let vStep = 0;
  let stepAcc = 0;
  let pulseT = 1;
  let vPaused = false;
  let bufMetric: MetricHandle | null = null;
  let listMetric: MetricHandle | null = null;
  let stepMetric: MetricHandle | null = null;
  let stepUnitEl: HTMLElement | null = null;
  let metricTimer = 0;
  const verletRng = mulberry32(4242);

  // Beat 4
  let showcase = false;

  const resetViewerTransform = (): void => {
    rig.viewer.root.position.set(0, 0, 0);
    rig.viewer.root.scale.setScalar(1);
    rig.viewer.root.rotation.set(0, 0, 0);
  };

  const clearBeat = (ctx: AppContext): void => {
    if (overlay) disposeDeep(overlay);
    overlay = null;
    bondPaused = false;
    lincsBtnEl = null;
    hmrBtnEl = null;
    statusStrip = null;
    breathing = false;
    showcase = false;
    leapPlot?.dispose();
    leapPlot = null;
    heavyMesh = null;
    hMesh = null;
    haloMesh = null;
    coilMesh = null;
    rodMesh = null;
    hMat = null;
    coilMat = null;
    rodMat = null;
    haloMat = null;
    labCallout = null;
    dtMetric = null;
    dtMaxMetric = null;
    ratioMetric = null;
    partMesh = null;
    listRing = null;
    listSphere = null;
    pulseRing = null;
    pulseMat = null;
    vecLines = null;
    vPos = null;
    vVel = null;
    vInList = null;
    vInsideAtRebuild = null;
    vCrossed = null;
    bufMetric = null;
    listMetric = null;
    stepMetric = null;
    stepUnitEl = null;
    if (rightCard) {
      rightCard.remove();
      rightCard = null;
    }
    ctx.setPlayPauseHandler(null);
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
    resetViewerTransform();
  };

  const proteinLook = (opts: { showPanel: boolean; showSeq: boolean }, pocket: boolean): void => {
    rig.setStandard3htb(true, opts);
    resetViewerTransform();
    rig.viewer.setSurfaceVisible(false);
    rig.viewer.setCartoonVisible(true);
    rig.viewer.setPocketVisible(pocket);
    rig.viewer.setInteractionsVisible(true, false);
    rig.panel.syncToolbar(rig.viewer.getVisibilityState());
  };

  // ------------------------------------------------------------------------- leap-frog lab
  const dtMaxNow = (): number => (!hbonds ? DT_MAX_FREE : hmr ? DT_MAX_HMR : DT_MAX_HBONDS);

  const buildBondLab = (parent: THREE.Group): void => {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 8.2, 0.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x111a2e, emissive: 0x0b2a4a, emissiveIntensity: 0.5, roughness: 0.55, metalness: 0.4 }),
    );
    pedestal.position.set(0, -4.2, 0);
    const pedRing = new THREE.Mesh(
      new THREE.TorusGeometry(7.9, 0.08, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x5fe3ff, toneMapped: false }),
    );
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.set(0, -3.92, 0);
    parent.add(pedestal, pedRing);

    heavyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 32, 24),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x1e293b, emissiveIntensity: 0.4, roughness: 0.35, metalness: 0.1 }),
    );
    heavyMesh.position.copy(HEAVY_POS);

    hMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0x5fe3ff, emissiveIntensity: 0.15, roughness: 0.3 });
    hMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 20), hMat);

    haloMat = new THREE.MeshBasicMaterial({
      color: 0x5fe3ff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    haloMesh = new THREE.Mesh(new THREE.SphereGeometry(1.35, 28, 20), haloMat);

    // spring coil along +X of unit length (scaled to bond length)
    const pts: THREE.Vector3[] = [];
    const SEG = 220;
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      const th = t * Math.PI * 2 * 7;
      const env = Math.min(1, Math.min(t, 1 - t) * 10);
      pts.push(new THREE.Vector3(t, Math.cos(th) * 0.42 * env, Math.sin(th) * 0.42 * env));
    }
    coilMat = new THREE.MeshStandardMaterial({ color: 0x5fe3ff, emissive: 0x5fe3ff, emissiveIntensity: 0.45, roughness: 0.3 });
    coilMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.075, 6, false), coilMat);

    const rodGeo = new THREE.CylinderGeometry(0.24, 0.24, 1, 16);
    rodGeo.rotateZ(-Math.PI / 2);
    rodGeo.translate(0.5, 0, 0);
    rodMat = new THREE.MeshStandardMaterial({ color: 0x3ddc97, emissive: 0x3ddc97, emissiveIntensity: 0.5, roughness: 0.3 });
    rodMesh = new THREE.Mesh(rodGeo, rodMat);

    // ghost equilibrium marker
    const ghost = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.12, toneMapped: false }),
    );
    ghost.position.set(HEAVY_POS.x + BOND_L0, 0, 0);

    parent.add(heavyMesh, coilMesh, rodMesh, hMesh, haloMesh, ghost);
  };

  const qBond = new THREE.Quaternion();
  const vBond = new THREE.Vector3();

  const updateBondLab = (dt: number, elapsed: number): void => {
    if (!hMesh || !heavyMesh || !haloMesh || !coilMesh || !rodMesh || !hMat || !coilMat || !rodMat || !haloMat) return;
    const dtMax = dtMaxNow();
    const ratio = dtFs / dtMax;
    const unstable = ratio >= 1;
    // Space pauses the motion; toggles / Δt still update the 3D lab and the plot immediately
    if (!bondPaused) {
      animPhase = (animPhase + dt * 0.55) % 1;
      oscClock += dt;
    }
    leapPlot?.setState(ratio, animPhase);

    // HMR mass transfer visual (only effective with h-bonds)
    const hmrOn = hmr && hbonds;
    haloScale += ((hmrOn ? 1.75 : 1) - haloScale) * Math.min(1, dt * 4);
    heavyScale += ((hmrOn ? 0.88 : 1) - heavyScale) * Math.min(1, dt * 4);
    heavyMesh.scale.setScalar(heavyScale);

    let len = BOND_L0;
    let angle = 0;
    if (!unstable) {
      blowAmp = 0.15;
      if (!hbonds) {
        len = BOND_L0 + 0.5 * Math.sin((oscClock * Math.PI * 2) / 0.85);
      } else {
        const period = hmrOn ? 1.6 * Math.sqrt(3) : 1.6;
        angle = 0.26 * Math.sin((oscClock * Math.PI * 2) / period);
      }
    } else {
      if (!bondPaused) {
        const growth = 1.1 + 2.2 * (ratio - 1);
        blowAmp *= Math.exp(dt * growth);
        if (blowAmp > 3.4) blowAmp = 0.15;
        frozenJitter = (labRng() - 0.5) * blowAmp * 0.5;
        frozenNoise = (labRng() - 0.5) * 0.08 * blowAmp;
      }
      len = Math.max(2.2, BOND_L0 + blowAmp * Math.sin(oscClock * 11.3) + frozenJitter);
      angle = (hbonds ? 0.26 : 0.1) * (1 + blowAmp) * Math.sin(oscClock * 7.1) + frozenNoise;
    }

    vBond.set(Math.cos(angle), Math.sin(angle), 0);
    hMesh.position.copy(HEAVY_POS).addScaledVector(vBond, len);
    haloMesh.position.copy(hMesh.position);
    haloMesh.scale.setScalar(haloScale);
    qBond.setFromUnitVectors(X_AXIS, vBond);

    const startOff = 1.7 * heavyScale * 0.85;
    const visLen = Math.max(0.3, len - startOff - 0.8);
    for (const m of [coilMesh, rodMesh]) {
      m.position.copy(HEAVY_POS).addScaledVector(vBond, startOff);
      m.quaternion.copy(qBond);
      m.scale.set(visLen, 1, 1);
    }
    // LINCS: X–H bond length constrained → rigid rod instead of a spring
    coilMesh.visible = !hbonds;
    rodMesh.visible = hbonds;

    if (unstable) {
      const flash = 0.5 + 0.5 * Math.sin((bondPaused ? oscClock : elapsed) * 18);
      hMat.emissive.setHex(CRIMSON);
      hMat.emissiveIntensity = 0.5 + 0.9 * flash;
      coilMat.color.setHex(CRIMSON);
      coilMat.emissive.setHex(CRIMSON);
      coilMat.emissiveIntensity = 0.4 + 0.8 * flash;
      rodMat.color.setHex(CRIMSON);
      rodMat.emissive.setHex(CRIMSON);
      rodMat.emissiveIntensity = 0.4 + 0.8 * flash;
      haloMat.color.setHex(CRIMSON);
    } else {
      hMat.emissive.setHex(0x5fe3ff);
      hMat.emissiveIntensity = hmrOn ? 0.45 : 0.15;
      coilMat.color.setHex(0x5fe3ff);
      coilMat.emissive.setHex(0x5fe3ff);
      coilMat.emissiveIntensity = 0.45;
      rodMat.color.setHex(0x3ddc97);
      rodMat.emissive.setHex(0x3ddc97);
      rodMat.emissiveIntensity = 0.5;
      haloMat.color.setHex(0x5fe3ff);
    }
    haloMat.opacity = hmrOn ? 0.3 : 0.18;
  };

  /** Explicit ON / OFF LED badges on the LINCS & HMR toggles + highlighted 3D-legend chips. */
  const syncSwitchVisuals = (): void => {
    if (lincsBtnEl) {
      lincsBtnEl.innerHTML = hbonds
        ? '<span class="state-dot on"></span> LINCS (h-bonds): <strong>ATTIVO</strong>'
        : '<span class="state-dot off"></span> LINCS (h-bonds): <strong>OFF</strong>';
    }
    if (hmrBtnEl) {
      hmrBtnEl.classList.toggle('state-warn', hmr && !hbonds);
      hmrBtnEl.innerHTML = !hmr
        ? '<span class="state-dot off"></span> HMR (massa H ×3): <strong>OFF</strong>'
        : hbonds
          ? '<span class="state-dot on"></span> HMR (massa H ×3): <strong>ATTIVO</strong>'
          : '<span class="state-dot warn"></span> HMR (massa H ×3): <strong>INATTIVO (serve LINCS)</strong>';
    }
    if (statusStrip) {
      const hmrOn = hmr && hbonds;
      statusStrip.querySelectorAll<HTMLElement>('[data-state]').forEach((chip) => {
        const st = chip.dataset.state;
        const on = st === 'rod' ? hbonds : st === 'spring' ? !hbonds : st === 'hmr' ? hmrOn : !hmrOn;
        chip.classList.toggle('on', on);
      });
    }
  };

  const syncLabUi = (ctx: AppContext): void => {
    syncSwitchVisuals();
    const dtMax = dtMaxNow();
    const ratio = dtFs / dtMax;
    const unstable = ratio >= 1;
    dtMetric?.set(dtFs, 1);
    dtMaxMetric?.set(dtMax, 1);
    ratioMetric?.set(ratio, 2);
    if (unstable && !wasUnstable) ctx.audio.playWarning();
    wasUnstable = unstable;
    if (!labCallout) return;
    const dtStr = dtFs.toFixed(1).replace('.', ',');
    const maxStr = dtMax.toFixed(1).replace('.', ',');
    if (unstable) {
      labCallout.className = 'ctrl-callout tone-warn';
      labCallout.innerHTML =
        `<strong>INSTABILE:</strong> Δt = ${dtStr} fs supera Δt<sub>max</sub> = ${maxStr} fs. L'energia totale cresce ` +
        'esponenzialmente e in pochi passi la simulazione esplode (avvisi LINCS, atomi che “volano via”).' +
        (!hbonds ? ' Prova ad attivare <code>constraints = h-bonds</code>.' : !hmr ? ' Prova ad attivare HMR.' : '');
    } else if (hmr && hbonds && dtFs >= 3.5) {
      labCallout.className = 'ctrl-callout tone-ok';
      labCallout.innerHTML =
        `<strong>HMR stabile a ${dtStr} fs:</strong> ~1,9× più veloce a parità di thread. Equilibrio e campionamento ` +
        'conformazionale invariati, ma <em>non usare HMR per spettri vibrazionali o cinetica fine degli idrogeni</em>.';
    } else if (hmr && !hbonds) {
      labCallout.className = 'ctrl-callout tone-info';
      labCallout.innerHTML =
        '<strong>HMR senza vincoli non basta:</strong> la ripartizione della massa ha senso solo con ' +
        '<code>constraints = h-bonds</code>, che congela lo stiramento X–H.';
    } else if (hbonds) {
      labCallout.className = 'ctrl-callout tone-ok';
      labCallout.innerHTML =
        `<strong>LINCS attivo:</strong> lo stiramento X–H è congelato (asta verde rigida); restano le piegature. ` +
        `Δt = ${dtStr} fs è stabile — lo standard è 2 fs (125 000 passi per 250 ps).`;
    } else {
      labCallout.className = 'ctrl-callout tone-info';
      labCallout.innerHTML =
        '<strong>Nessun vincolo:</strong> lo stiramento X–H (periodo ~10 fs) è il moto più veloce del sistema e limita ' +
        `Δt a circa ${maxStr} fs.`;
    }
  };

  // ------------------------------------------------------------------------- Verlet lab
  const buildVerletLab = (parent: THREE.Group): void => {
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 28, 20),
      new THREE.MeshStandardMaterial({ color: 0xf47230, emissive: 0xf47230, emissiveIntensity: 0.85, roughness: 0.3 }),
    );
    const cutRing = new THREE.Mesh(
      new THREE.TorusGeometry(R_CUT, 0.12, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0x5fe3ff, toneMapped: false }),
    );
    cutRing.rotation.x = Math.PI / 2;
    const cutSphere = new THREE.Mesh(
      new THREE.SphereGeometry(R_CUT, 40, 28),
      new THREE.MeshBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: 0.07, depthWrite: false, toneMapped: false }),
    );
    listRing = new THREE.Mesh(
      new THREE.TorusGeometry(rList, 0.12, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0x3ddc97, toneMapped: false }),
    );
    listRing.rotation.x = Math.PI / 2;
    listSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 28),
      new THREE.MeshBasicMaterial({ color: 0x3ddc97, transparent: true, opacity: 0.045, depthWrite: false, toneMapped: false }),
    );
    listSphere.scale.setScalar(rList);
    pulseMat = new THREE.MeshBasicMaterial({
      color: 0x5fe3ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 128), pulseMat);
    pulseRing.rotation.x = -Math.PI / 2;
    const grid = new THREE.Mesh(
      new THREE.CircleGeometry(BOUND_XZ * 1.05, 64),
      new THREE.MeshBasicMaterial({ color: 0x0b1a33, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    );
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -BOUND_Y - 0.2;

    partMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.62, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x222222, emissiveIntensity: 0.6, roughness: 0.35 }),
      N_PART,
    );
    partMesh.frustumCulled = false;

    const vecGeo = new THREE.BufferGeometry();
    vecGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_PART * 2 * 3), 3));
    vecGeo.setDrawRange(0, 0);
    vecLines = new THREE.LineSegments(
      vecGeo,
      new THREE.LineDashedMaterial({ color: 0xf47230, dashSize: 0.7, gapSize: 0.45, toneMapped: false }),
    );
    vecLines.frustumCulled = false;

    parent.add(grid, cutSphere, listSphere, cutRing, listRing, pulseRing, center, partMesh, vecLines);

    // particles: uniform in the slab, outside the central atom
    vPos = new Float32Array(N_PART * 3);
    vVel = new Float32Array(N_PART * 3);
    vInList = new Uint8Array(N_PART);
    vInsideAtRebuild = new Uint8Array(N_PART);
    vCrossed = new Uint8Array(N_PART);
    for (let i = 0; i < N_PART; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      do {
        x = (verletRng() * 2 - 1) * BOUND_XZ;
        y = (verletRng() * 2 - 1) * BOUND_Y;
        z = (verletRng() * 2 - 1) * BOUND_XZ;
      } while (Math.hypot(x, y, z) < 3.2);
      vPos[i * 3] = x;
      vPos[i * 3 + 1] = y;
      vPos[i * 3 + 2] = z;
      const th = verletRng() * Math.PI * 2;
      vVel[i * 3] = Math.cos(th) * STEP_SPEED;
      vVel[i * 3 + 1] = (verletRng() - 0.5) * STEP_SPEED * 0.6;
      vVel[i * 3 + 2] = Math.sin(th) * STEP_SPEED;
    }
    vStep = 0;
    stepAcc = 0;
    rebuildList();
    paintParticles(0);
  };

  const rebuildList = (): void => {
    if (!vPos || !vInList || !vInsideAtRebuild || !vCrossed) return;
    for (let i = 0; i < N_PART; i++) {
      const r = Math.hypot(vPos[i * 3], vPos[i * 3 + 1], vPos[i * 3 + 2]);
      vInList[i] = r <= rList ? 1 : 0;
      vInsideAtRebuild[i] = r <= R_CUT ? 1 : 0;
      vCrossed[i] = 0;
    }
    pulseT = 0;
  };

  const mdStep = (): void => {
    if (!vPos || !vVel || !vInList || !vInsideAtRebuild || !vCrossed) return;
    for (let i = 0; i < N_PART; i++) {
      const o = i * 3;
      // random-walk direction at constant speed (≤ Δr / nstlist → no pair is ever missed)
      let vx = vVel[o] + (verletRng() - 0.5) * 0.05;
      let vy = vVel[o + 1] + (verletRng() - 0.5) * 0.03;
      let vz = vVel[o + 2] + (verletRng() - 0.5) * 0.05;
      const n = Math.hypot(vx, vy, vz) || 1;
      vx = (vx / n) * STEP_SPEED;
      vy = (vy / n) * STEP_SPEED;
      vz = (vz / n) * STEP_SPEED;
      let x = vPos[o] + vx;
      let y = vPos[o + 1] + vy;
      let z = vPos[o + 2] + vz;
      if (Math.abs(x) > BOUND_XZ) {
        vx = -vx;
        x = Math.sign(x) * BOUND_XZ;
      }
      if (Math.abs(y) > BOUND_Y) {
        vy = -vy;
        y = Math.sign(y) * BOUND_Y;
      }
      if (Math.abs(z) > BOUND_XZ) {
        vz = -vz;
        z = Math.sign(z) * BOUND_XZ;
      }
      const r = Math.hypot(x, y, z);
      if (r < 2.6 && r > 1e-6) {
        // soft bounce off the central atom
        const dot = (vx * x + vy * y + vz * z) / r;
        if (dot < 0) {
          vx -= (2 * dot * x) / r;
          vy -= (2 * dot * y) / r;
          vz -= (2 * dot * z) / r;
        }
      }
      vPos[o] = x;
      vPos[o + 1] = y;
      vPos[o + 2] = z;
      vVel[o] = vx;
      vVel[o + 1] = vy;
      vVel[o + 2] = vz;
      if (vInList[i] && !vInsideAtRebuild[i] && r <= R_CUT) vCrossed[i] = 1;
    }
    vStep++;
    if (vStep >= nstlist) {
      vStep = 0;
      rebuildList();
    }
  };

  const cTmp = new THREE.Color();
  const C_CUT = new THREE.Color(0x5fe3ff);
  const C_BUF = new THREE.Color(0xf2c14e);
  const C_OUT = new THREE.Color(0x475569);
  const C_FLASH_A = new THREE.Color(0x3ddc97);
  const C_FLASH_B = new THREE.Color(0xf47230);
  const m4 = new THREE.Matrix4();
  const qI = new THREE.Quaternion();
  const vP = new THREE.Vector3();
  const vS = new THREE.Vector3();

  const paintParticles = (elapsed: number): void => {
    if (!partMesh || !vPos || !vInList || !vCrossed || !vecLines) return;
    const posAttr = vecLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    let nVec = 0;
    const flash = 0.5 + 0.5 * Math.sin(elapsed * 14);
    for (let i = 0; i < N_PART; i++) {
      const o = i * 3;
      const r = Math.hypot(vPos[o], vPos[o + 1], vPos[o + 2]);
      let s = 1;
      if (vCrossed[i]) {
        cTmp.copy(C_FLASH_A).lerp(C_FLASH_B, flash);
        s = 1.35;
        posAttr.setXYZ(nVec * 2, vPos[o], vPos[o + 1], vPos[o + 2]);
        posAttr.setXYZ(nVec * 2 + 1, 0, 0, 0);
        nVec++;
      } else if (vInList[i] && r <= R_CUT) cTmp.copy(C_CUT);
      else if (vInList[i]) cTmp.copy(C_BUF);
      else {
        cTmp.copy(C_OUT);
        s = 0.85;
      }
      partMesh.setColorAt(i, cTmp);
      m4.compose(vP.set(vPos[o], vPos[o + 1], vPos[o + 2]), qI, vS.setScalar(s));
      partMesh.setMatrixAt(i, m4);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
    posAttr.needsUpdate = true;
    vecLines.geometry.setDrawRange(0, nVec * 2);
    vecLines.computeLineDistances();
  };

  const countInList = (): number => {
    if (!vInList) return 0;
    let c = 0;
    for (let i = 0; i < N_PART; i++) c += vInList[i];
    return c;
  };

  const updateVerlet = (dt: number, elapsed: number): void => {
    if (!partMesh || !listRing || !listSphere || !pulseRing || !pulseMat) return;
    if (!vPaused) {
      stepAcc += dt * STEP_RATE;
      let guard = 0;
      while (stepAcc >= 1 && guard < 8) {
        stepAcc -= 1;
        guard++;
        mdStep();
      }
      if (guard >= 8) stepAcc = 0;
    }
    // smooth r_lista growth
    if (Math.abs(rListShown - rList) > 0.01) {
      rListShown += (rList - rListShown) * Math.min(1, dt * 6);
      if (Math.abs(rListShown - rList) <= 0.01) rListShown = rList;
      listRing.geometry.dispose();
      listRing.geometry = new THREE.TorusGeometry(rListShown, 0.12, 8, 128);
      listSphere.scale.setScalar(rListShown);
    }
    // radar pulse after each rebuild
    pulseT = Math.min(1, pulseT + dt / 0.9);
    const pr = Math.max(0.01, pulseT * rListShown);
    pulseRing.scale.setScalar(pr);
    pulseMat.opacity = pulseT < 1 ? 0.75 * (1 - pulseT) : 0;

    paintParticles(elapsed);

    metricTimer += dt;
    if (metricTimer > 0.12) {
      metricTimer = 0;
      listMetric?.set(countInList(), 0);
      stepMetric?.set(vStep, 0);
    }
  };

  const syncVerletUi = (): void => {
    bufMetric?.set((rList - R_CUT) / R_CUT, 2);
    if (stepUnitEl) stepUnitEl.textContent = `/ ${nstlist}`;
  };

  // ------------------------------------------------------------------------- benchmark card
  const buildBenchCard = (ctx: AppContext): HTMLDivElement => {
    const { card, body } = mountGlassCard(ctx.hud.rightSlot, 'Benchmark Bombina', '33 382 atomi · solo CPU');
    rightCard = card;
    const bars = document.createElement('div');
    bars.className = 'bench-bars';
    const maxNs = 134.0;
    BENCH.forEach((b, i) => {
      const row = document.createElement('div');
      row.className = `bench-row${b.nt === 32 ? ' bench-ht' : ''}`;
      const nt = document.createElement('span');
      nt.className = 'bench-nt';
      nt.textContent = `-nt ${b.nt}`;
      const track = document.createElement('div');
      track.className = 'bench-track';
      const fill = document.createElement('div');
      fill.className = 'bench-fill';
      fill.style.width = `${((b.nsday / maxNs) * 100).toFixed(1)}%`;
      fill.style.animationDelay = `${i * 0.12}s`;
      track.append(fill);
      const val = document.createElement('span');
      val.className = 'bench-val';
      val.textContent = `${b.nsLabel} ns/day`;
      const sub = document.createElement('span');
      sub.className = 'bench-sub';
      sub.textContent = `${b.time} · eff. ${b.eff}${b.note ? ` — ${b.note}` : ''}`;
      row.append(nt, track, val, sub);
      bars.append(row);
    });
    const foot = document.createElement('p');
    foot.className = 'plot-card-cap';
    foot.innerHTML =
      'Tempo per 250 ps con Δt = 2 fs. Lo scaling è sublineare: su una macchina condivisa, molti utenti a ' +
      '<code>-nt 2</code> rendono molto più di un singolo job a 32 thread.';
    body.append(bars, foot);
    return card;
  };

  // ------------------------------------------------------------------------- chapter
  return {
    id: '07',
    shortLabel: '07',
    title: 'Produzione e prestazioni',
    stationName: 'Console Integratore',
    mood: 'warp',
    unmount: (ctx) => {
      clearBeat(ctx);
      ctx.setPlayPauseHandler(null);
      resetViewerTransform();
      rig.viewer.setSurfaceVisible(true);
      rig.viewer.setCartoonVisible(true);
      rig.viewer.setPocketVisible(false);
      rig.viewer.setInteractionsVisible(true, false);
      rig.setStandard3htb(true);
    },
    update: (dt, elapsed) => {
      if (breathing) {
        const s = 1 + 0.008 * Math.sin(elapsed * 1.3);
        rig.viewer.root.scale.setScalar(s);
        rig.viewer.root.position.set(0, 0.35 * Math.sin(elapsed * 0.8), 0);
      }
      if (showcase) {
        rig.viewer.root.rotation.y = Math.sin(elapsed * 0.16) * 0.45;
        rig.viewer.root.position.set(0, 0.5 * Math.sin(elapsed * 0.7), 0);
      }
      if (hMesh) updateBondLab(dt, elapsed);
      updateVerlet(dt, elapsed);
    },
    beats: [
      // ======================================================================= Beat 1
      {
        id: 'produzione',
        title: 'Avvio della produzione libera: md.mdp',
        subtitle: 'Niente più POSRES — proteina e JZ4 si muovono liberi',
        bodyHtml:
          '<p>In <code>md.mdp</code> non c\'è più <code>define = -DPOSRES</code> (e quindi niente <code>-r</code>): da qui ' +
          'la traiettoria descrive la dinamica fisica del complesso. <code>continuation = yes</code> e ' +
          '<code>gen-vel = no</code> proseguono dal checkpoint NPT senza discontinuità.</p>' +
          '<p><code>nsteps = 125000</code> × 2 fs = <strong>250 ps</strong> (durata didattica, ~16 min su 2 thread); la ' +
          'traiettoria <code>reference/</code> usa <strong>2 500 000 passi = 5 ns</strong>.</p>' +
          '<p><code>compressed-x-grps = Protein_JZ4</code> salva solo proteina e ligando: <strong>~1 MB invece di 13 MB</strong> ' +
          '(12× risparmio di disco).</p>',
        presenterNote:
          'Far partire subito mdrun: il calcolo prosegue mentre si spiegano integratore e prestazioni. ' +
          '250 ps bastano a verificare la stabilità, non per statistiche: per quelle useremo i 5 ns di reference/.',
        bombinaCmd:
          'gmx grompp -f ../mdp/md.mdp -c npt.gro -t npt.cpt -p topol.top -n index.ndx -o md.tpr\ngmx mdrun -deffnm md -nt 2',
        camera: pose([-38, 16, 58], [0, 0, 0], 46),
        onEnter: (ctx) => {
          clearBeat(ctx);
          proteinLook({ showPanel: true, showSeq: true }, true);
          breathing = true;

          mountFormula(
            ctx.hud.mathSlot,
            't_{\\text{sim}} = n_{\\text{steps}}\\cdot\\Delta t = 125\\,000 \\times 2\\ \\text{fs} = 250\\ \\text{ps}',
            { reveal: true, accent: '#5fe3ff', caption: 'nstxout-compressed = 1000 → 1 fotogramma ogni 2 ps (125 fotogrammi).' },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          const stepsM = createMetricCounter(strip, 'nsteps', '', '#5fe3ff');
          const durM = createMetricCounter(strip, 'Durata', 'ps', '#3ddc97');
          createMetricCounter(strip, 'Risparmio disco xtc', '× (1 vs 13 MB)', '#f2a600').set(12, 0);
          const setRun = (ref: boolean): void => {
            stepsM.set(ref ? 2500000 : 125000, 0);
            durM.set(ref ? 5000 : 250, 0);
          };
          setRun(false);

          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(row, 'Confronta con reference/ (5 ns · 2 500 000 passi)', false, (on) => {
            setRun(on);
            ctx.audio.playClick();
          });
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>Dove va il tempo (md.log):</strong> forze a corto raggio <strong>56,2%</strong> + griglia PME ' +
              '<strong>29,2%</strong> = <strong>85,4%</strong> del calcolo totale. Tutto il resto è trascurabile: è lì che ' +
              'conviene ottimizzare.',
            'info',
          );
          createCallout(
            ctx.hud.controlsSlot,
            '<strong>compressed-x-grps = Protein_JZ4:</strong> ~1 MB invece di 13 MB — si scarta il 92% di atomi d\'acqua ' +
              'non necessari alle analisi della pagina 08.',
            'ok',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 2
      {
        id: 'leapfrog',
        title: 'Laboratorio Leap-Frog: Δt, LINCS e HMR',
        subtitle: 'Il passo temporale è limitato dalla vibrazione più veloce del sistema',
        bodyHtml:
          '<p>L\'integratore <em>leap-frog</em> aggiorna <em>x</em> e <em>v</em> «a cavallina». Lo stiramento <code>X–H</code> ' +
          'limita Δt: congelarlo con <strong>LINCS</strong> consente <strong>2 fs</strong>, e <strong>HMR (3×)</strong> porta a <strong>4 fs</strong>.</p>',
        presenterNote:
          'Sequenza: (1) 2 fs con h-bonds stabile; (2) 2,5 fs → esplode; (3) spegnere h-bonds a 2 fs → esplode; ' +
          '(4) h-bonds + HMR a 4 fs → stabile, ~1,9× più veloce. Ricordare il limite di HMR sulla cinetica degli idrogeni.',
        bombinaCmd: "sed -e 's/^dt .*/dt = 0.004/' -e '/^dt/a mass-repartition-factor = 3' ../mdp/md.mdp > md_hmr.mdp",
        camera: pose([2, 6, 21], [0, 0, 0], 42),
        onEnter: (ctx) => {
          clearBeat(ctx);
          rig.setStandard3htb(false);
          dtFs = 2.0;
          hbonds = true;
          hmr = false;
          wasUnstable = false;
          blowAmp = 0.15;
          haloScale = 1;
          heavyScale = 1;
          oscClock = 0;
          bondPaused = false;

          overlay = new THREE.Group();
          overlay.name = 'ch07-leapfrog';
          buildBondLab(overlay);
          ctx.space.stageGroup.add(overlay);

          mountFormula(
            ctx.hud.mathSlot,
            '\\begin{aligned} v(t + \\tfrac{\\Delta t}{2}) &= v(t - \\tfrac{\\Delta t}{2}) + a(t)\\,\\Delta t \\\\ ' +
              'x(t+\\Delta t) &= x(t) + v(t+\\tfrac{\\Delta t}{2})\\,\\Delta t \\end{aligned}',
            { reveal: true, accent: '#f47230', caption: 'Posizioni e velocità sfalsate di mezzo passo (leap-frog).' },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          dtMetric = createMetricCounter(strip, 'Δt', 'fs', '#5fe3ff');
          dtMaxMetric = createMetricCounter(strip, 'Δt max', 'fs', '#3ddc97');
          ratioMetric = createMetricCounter(strip, 'Δt / Δt max', '', '#f47230');

          const card = mountGlassCard(ctx.hud.rightSlot, 'Stabilità leap-frog', 'oscillatore armonico');
          rightCard = card.card;
          leapPlot = createLeapFrogPlot(card.body, { height: 260 });

          // compact legend: the 3D counterpart of both switches (active state highlighted)
          statusStrip = document.createElement('div');
          statusStrip.className = 'lab-status-strip';
          statusStrip.innerHTML =
            '<div class="lab-status-row"><span class="lab-status-key">Legame X–H:</span>' +
            '<span class="lab-chip chip-rod" data-state="rod">Asta rigida verde (LINCS)</span><span class="lab-vs">vs</span>' +
            '<span class="lab-chip chip-spring" data-state="spring">Molla ciano elastica (libero)</span></div>' +
            '<div class="lab-status-row"><span class="lab-status-key">Massa H:</span>' +
            '<span class="lab-chip chip-hmr" data-state="hmr">3× · alone ciano espanso (HMR)</span><span class="lab-vs">vs</span>' +
            '<span class="lab-chip chip-std" data-state="std">1× · standard</span></div>';
          ctx.hud.controlsSlot.append(statusStrip);

          createSlider(
            ctx.hud.controlsSlot,
            'Passo temporale Δt',
            0.4,
            4.5,
            0.1,
            dtFs,
            (v) => `${v.toFixed(1).replace('.', ',')} fs`,
            (v) => {
              dtFs = v;
              syncLabUi(ctx);
            },
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          lincsBtnEl = createToggleBtn(
            row,
            'constraints = h-bonds (LINCS)',
            true,
            (on) => {
              hbonds = on;
              ctx.audio.playClick();
              syncLabUi(ctx);
            },
            'accent',
          ).btn;
          lincsBtnEl.title = 'constraints = h-bonds (LINCS)';
          hmrBtnEl = createToggleBtn(
            row,
            'HMR (mass-repartition-factor = 3)',
            false,
            (on) => {
              hmr = on;
              ctx.audio.playClick();
              syncLabUi(ctx);
            },
            'accent',
          ).btn;
          hmrBtnEl.title = 'HMR (mass-repartition-factor = 3)';

          const pauseRow = createBtnRow(ctx.hud.controlsSlot);
          const pauseBtn = createActionBtn(pauseRow, '❚❚ Pausa moto (Spazio)', () => toggleBondPause());
          pauseBtn.setAttribute('aria-pressed', 'false');
          const toggleBondPause = (): void => {
            bondPaused = !bondPaused;
            pauseBtn.textContent = bondPaused ? '▶ Riprendi moto (Spazio)' : '❚❚ Pausa moto (Spazio)';
            pauseBtn.setAttribute('aria-pressed', String(bondPaused));
            pauseBtn.classList.toggle('active', bondPaused);
            ctx.audio.playClick();
          };
          ctx.setPlayPauseHandler(toggleBondPause);

          labCallout = createCallout(ctx.hud.controlsSlot, '', 'ok');
          syncLabUi(ctx);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 3
      {
        id: 'verlet',
        title: 'Lista dei vicini e margine di Verlet (nstlist)',
        subtitle: 'Ricostruire meno spesso la lista richiede un buffer più largo',
        bodyHtml:
          '<p>GROMACS calcola le forze entro <strong>r<sub>taglio</sub></strong> (ciano) e tiene una lista estesa a ' +
          '<strong>r<sub>lista</sub></strong> (verde) aggiornata ogni <code>nstlist</code> passi: <span style="color:#f2c14e">ambra</span> = buffer, ' +
          'lampeggio = ingresso senza coppie perse.</p>',
        presenterNote:
          'Alzare nstlist: l\'anello verde si allarga e le ricostruzioni (impulso radar) diventano più rare. ' +
          'Spazio = pausa/riprendi per commentare una singola particella che attraversa il buffer.',
        bombinaCmd: 'gmx mdrun -deffnm md -nt 2 -nstlist 40',
        camera: pose([0, 36, 30], [0, 0, 0], 46),
        onEnter: (ctx) => {
          clearBeat(ctx);
          rig.setStandard3htb(false);
          nstlist = 20;
          rList = rListFor(nstlist);
          rListShown = rList;
          vPaused = false;
          pulseT = 1;

          overlay = new THREE.Group();
          overlay.name = 'ch07-verlet';
          buildVerletLab(overlay);
          ctx.space.stageGroup.add(overlay);

          mountFormula(
            ctx.hud.mathSlot,
            'r_{\\text{lista}} = r_{\\text{taglio}} + \\Delta r_{\\text{buffer}}(\\texttt{nstlist})',
            { reveal: true, accent: '#3ddc97', caption: 'Δr scelto da verlet-buffer-tolerance: accuratezza costante.' },
          );
          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          bufMetric = createMetricCounter(strip, 'Buffer Δr', 'nm (didattico)', '#3ddc97');
          listMetric = createMetricCounter(strip, 'Particelle in lista', `/ ${N_PART}`, '#f2c14e');
          stepMetric = createMetricCounter(strip, 'Passo', `/ ${nstlist}`, '#5fe3ff');
          stepUnitEl = stepMetric.element.querySelector<HTMLElement>('.math-metric-unit');
          syncVerletUi();
          listMetric.set(countInList(), 0);
          stepMetric.set(0, 0);

          createSlider(
            ctx.hud.controlsSlot,
            'nstlist (passi tra ricostruzioni)',
            10,
            80,
            5,
            nstlist,
            (v) => `${v} passi`,
            (v) => {
              nstlist = v;
              rList = rListFor(v);
              if (vStep >= nstlist) vStep = 0;
              syncVerletUi();
            },
          );
          const togglePause = (): void => {
            vPaused = !vPaused;
            pauseBtn.textContent = vPaused ? 'Riprendi (Spazio)' : 'Pausa (Spazio)';
            ctx.audio.playClick();
          };
          const row = createBtnRow(ctx.hud.controlsSlot);
          const pauseBtn = createActionBtn(row, 'Pausa (Spazio)', togglePause);
          createActionBtn(
            row,
            'Ricostruisci ora',
            () => {
              vStep = 0;
              rebuildList();
              ctx.audio.playClick();
            },
            'accent',
          );
          ctx.setPlayPauseHandler(togglePause);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      // ======================================================================= Beat 4
      {
        id: 'bombina-warp',
        title: 'Scaling su Bombina e salto iperspaziale',
        subtitle: 'Misurare prima di ottimizzare — poi 5 ns di produzione',
        bodyHtml:
          '<p>Lo scaling su Bombina è <strong>sublineare</strong>: da 16 a 32 thread (<em>hyper-threading</em>) si guadagna ' +
          'solo il <strong>+9%</strong>. In aula usiamo <code>-nt 2</code> (e <code>-pin on</code>).</p>' +
          '<p>Pronti per il <strong>salto iperspaziale</strong> verso i 5 ns dell\'osservatorio!</p>',
        presenterNote:
          'Attivare la trappola -ntomp 2: senza -nt GROMACS avvia 16 rank × 2 thread = 32 thread e satura Bombina per tutti. ' +
          'Poi il pulsante verde lancia il salto a velocità della luce verso il capitolo 08.',
        bombinaCmd:
          'gmx mdrun -s md.tpr -deffnm bench -nsteps 4000 -resetstep 1000 -nt 4 -noconfout\ngmx mdrun -deffnm md -nt 2 -pin on',
        camera: pose([0, 8, 80], [0, 0, 0], 44),
        onEnter: (ctx) => {
          clearBeat(ctx);
          proteinLook({ showPanel: false, showSeq: false }, true);
          showcase = true;

          const card = buildBenchCard(ctx);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          createMetricCounter(strip, '-nt 2', 'ns/day', '#3ddc97').set(22.6, 1);
          createMetricCounter(strip, '5 ns a -nt 2', 'h', '#5fe3ff').set((5 / 22.6) * 24, 1);
          createMetricCounter(strip, 'Guadagno 16 → 32', '%', '#ec4647').set(9, 0);

          const warn = createCallout(
            ctx.hud.controlsSlot,
            '<code>gmx mdrun -nt 2</code> → 1 rank × 2 thread = <strong>2 thread</strong>: buon vicinato su Bombina.',
            'ok',
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Simula trappola -ntomp 2',
            false,
            (on) => {
              card.classList.toggle('bench-trap', on);
              if (on) {
                warn.className = 'ctrl-callout tone-warn';
                warn.innerHTML =
                  '<strong>Trappola!</strong> <code>gmx mdrun -ntomp 2</code> senza <code>-nt</code> avvia ' +
                  '<strong>16 rank × 2 thread = 32 thread</strong> e satura Bombina per tutti, per guadagnare solo il 9% ' +
                  'rispetto a 16 thread.';
                ctx.audio.playWarning();
              } else {
                warn.className = 'ctrl-callout tone-ok';
                warn.innerHTML =
                  '<code>gmx mdrun -nt 2</code> → 1 rank × 2 thread = <strong>2 thread</strong>: buon vicinato su Bombina.';
                ctx.audio.playClick();
              }
            },
            'danger',
          );
          const ctaRow = createBtnRow(ctx.hud.controlsSlot);
          const cta = createActionBtn(
            ctaRow,
            'Avvia produzione → Salto a velocità della luce (5 ns)',
            () => ctx.next(),
            'accent',
          );
          cta.classList.add('warp-cta');
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
