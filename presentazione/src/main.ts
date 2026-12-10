/**
 * M0 verification canvas: decodes all 8 baked datasets and renders 3HTB
 * (Cα tube, JZ4, mutated residues, Connolly surface) plus a KaTeX HUD.
 */
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import katex from 'katex';

import htb3Raw from './data/3htb_crystal.json';
import jz4Raw from './data/jz4_full.json';
import emRaw from './data/em_clash.json';
import analysisRaw from './data/analysis_5ns.json';
import mjlRaw from './data/mjl_closed_open.json';
import { BOX_INFO, CL_IONS_B64, NA_IONS_B64, WATER_OW_B64 } from './data/box_dodeca_b64';
import { TRAJ_5NS_B64, TRAJ_META } from './data/traj_5ns_b64';
import { SURFACES } from './data/surfaces_b64';
import { decodeInt16Base64, decodeSurface, decodeTrajFrame } from './data/decode';
import type {
  Analysis5nsData,
  BoxInfo,
  EmClashData,
  Htb3CrystalData,
  Jz4FullData,
  MjlClosedOpenData,
  SurfacesBundle,
  TrajMeta,
} from './data/types';

// ----------------------------------------------------------------------------- data
const htb3 = htb3Raw as unknown as Htb3CrystalData;
const jz4 = jz4Raw as unknown as Jz4FullData;
const em = emRaw as unknown as EmClashData;
const analysis = analysisRaw as unknown as Analysis5nsData;
const mjl = mjlRaw as unknown as MjlClosedOpenData;
const box = BOX_INFO as unknown as BoxInfo;
const traj = TRAJ_META as unknown as TrajMeta;
const surfaces = SURFACES as unknown as SurfacesBundle;

const COLORS = {
  background: '#050814',
  backbone: '#c4c9d4',
  jz4: '#f47230',
  mutated: '#257de0',
  surface: '#7fb2ff',
} as const;

interface Check {
  label: string;
  ok: boolean;
}

const checks: Check[] = [];
const check = (label: string, ok: boolean): void => {
  checks.push({ label, ok });
};

const water = decodeInt16Base64(WATER_OW_B64, box.scale);
const na = decodeInt16Base64(NA_IONS_B64, box.scale);
const cl = decodeInt16Base64(CL_IONS_B64, box.scale);
check('box', water.length === box.waterCount * 3 && na.length === box.naCount * 3 && cl.length === box.clCount * 3);

const trajCoords = decodeInt16Base64(TRAJ_5NS_B64, traj.scale);
check('traj', trajCoords.length === traj.nFrames * traj.nAtoms * 3 && traj.timesNs.length === traj.nFrames);
const lastFrame = decodeTrajFrame(trajCoords, traj.nFrames - 1, traj.nAtoms);
check('traj frame', lastFrame.length === traj.nAtoms * 3);

const surfaceKeys = Object.keys(surfaces) as (keyof SurfacesBundle)[];
const decodedSurfaces = new Map<keyof SurfacesBundle, ReturnType<typeof decodeSurface>>();
for (const key of surfaceKeys) {
  try {
    decodedSurfaces.set(key, decodeSurface(surfaces[key]));
    check(`surface ${key}`, true);
  } catch {
    check(`surface ${key}`, false);
  }
}

check('3htb', htb3.residues.length === htb3.meta.nResidues && htb3.atoms.coords.length === htb3.meta.nAtoms * 3);
check('jz4', jz4.atoms.length > 0 && jz4.topolSections.length === 8);
check('em', em.watersPre.length === em.waterResIds.length * 9 && em.watersPost.length === em.watersPre.length);
check('analysis', analysis.rmsf.y.length === analysis.rmsf.resId.length && analysis.rmsdBackbone.t.length > 0);
check('mjl', mjl.residues.length > 0 && mjl.sequences.mature.length === mjl.sequences.matureLen);

// ----------------------------------------------------------------------------- scene
const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);
scene.fog = new THREE.FogExp2(COLORS.background, 0.006);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 8, 95);

scene.add(new THREE.HemisphereLight('#bcd4ff', '#1a1030', 1.1));
const key = new THREE.DirectionalLight('#ffffff', 2.2);
key.position.set(40, 60, 80);
scene.add(key);
const rim = new THREE.DirectionalLight('#6fa8ff', 1.0);
rim.position.set(-60, -20, -50);
scene.add(rim);

const molecule = new THREE.Group();
scene.add(molecule);

// Cα backbone tube
const caPoints = htb3.residues.map((r) => new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]));
const caCurve = new THREE.CatmullRomCurve3(caPoints, false, 'centripetal');
molecule.add(
  new THREE.Mesh(
    new THREE.TubeGeometry(caCurve, caPoints.length * 6, 0.32, 8, false),
    new THREE.MeshStandardMaterial({ color: COLORS.backbone, roughness: 0.45, metalness: 0.05 }),
  ),
);

function sphereCloud(points: THREE.Vector3[], radii: number[], color: string): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 24, 16),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.08 }),
    points.length,
  );
  const m = new THREE.Matrix4();
  points.forEach((p, i) => {
    const r = radii[i] ?? 0.5;
    m.makeScale(r, r, r).setPosition(p);
    mesh.setMatrixAt(i, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// JZ4 (already expressed in the centred 3HTB frame)
molecule.add(
  sphereCloud(
    jz4.atoms.map((a) => new THREE.Vector3(a.inProt[0], a.inProt[1], a.inProt[2])),
    jz4.atoms.map((a) => (a.elem === 'H' ? 0.32 : 0.62)),
    COLORS.jz4,
  ),
);

// Mutated residues (Ala99, Gln102)
const mutatedIds = new Set(htb3.mutations.map((m) => m.id));
const mutPoints: THREE.Vector3[] = [];
htb3.atoms.resId.forEach((rid, i) => {
  if (!mutatedIds.has(rid)) return;
  const c = htb3.atoms.coords;
  mutPoints.push(new THREE.Vector3(c[3 * i], c[3 * i + 1], c[3 * i + 2]));
});
molecule.add(sphereCloud(mutPoints, mutPoints.map(() => 0.55), COLORS.mutated));

// Translucent Fresnel Connolly surface
const htb3Surface = decodedSurfaces.get('htb3');
if (htb3Surface) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(htb3Surface.positions, 3));
  geo.setIndex(new THREE.BufferAttribute(htb3Surface.indices, 1));
  geo.computeVertexNormals();
  const fresnel = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(COLORS.surface) },
      uPower: { value: 2.2 },
      uBase: { value: 0.06 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uBase;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), uPower);
        float alpha = clamp(uBase + 0.6 * f, 0.0, 0.75);
        gl_FragColor = vec4(uColor * (0.55 + 0.9 * f), alpha);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const surfaceMesh = new THREE.Mesh(geo, fresnel);
  surfaceMesh.renderOrder = 1;
  molecule.add(surfaceMesh);
}

// ----------------------------------------------------------------------------- controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;
controls.minDistance = 20;
controls.maxDistance = 300;

let resumeTimer: number | undefined;
controls.addEventListener('start', () => {
  controls.autoRotate = false;
  window.clearTimeout(resumeTimer);
});
controls.addEventListener('end', () => {
  resumeTimer = window.setTimeout(() => {
    controls.autoRotate = true;
  }, 4000);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

// ----------------------------------------------------------------------------- HUD
const FORCE_FIELD_TEX = String.raw`V(\mathbf{r}) = \sum_{\text{legami}} k_b (r - r_0)^2
+ \sum_{\text{angoli}} k_\theta (\theta - \theta_0)^2
+ \sum_{\text{diedri}} \frac{V_n}{2}\left[1 + \cos(n\phi - \gamma)\right]
+ \sum_{i<j} \left[ 4\varepsilon_{ij}\!\left( \frac{\sigma_{ij}^{12}}{r_{ij}^{12}} - \frac{\sigma_{ij}^{6}}{r_{ij}^{6}} \right)
+ \frac{q_i q_j}{4\pi\varepsilon_0 r_{ij}} \right]`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const hud = el('div', 'hud hud-top-left');
const card = el('div', 'hud-card');
card.append(el('p', 'hud-kicker', 'Missione Bombina-IV · M0'), el('h1', 'hud-title', 'Lisozima T4 L99A/M102Q + JZ4'));

const eq = el('div', 'hud-equation');
katex.render(FORCE_FIELD_TEX, eq, { displayMode: true, throwOnError: false });
card.append(eq);

const legend = el('div', 'hud-legend');
for (const [label, color] of [
  ['scheletro Cα', COLORS.backbone],
  ['JZ4', COLORS.jz4],
  ['Ala99 / Gln102', COLORS.mutated],
  ['superficie di Connolly', COLORS.surface],
] as const) {
  const item = el('span', '', label);
  const swatch = el('span', 'swatch');
  swatch.style.background = color;
  item.prepend(swatch);
  legend.append(item);
}
card.append(legend);

const allOk = checks.every((c) => c.ok);
const summary =
  `3HTB ${htb3.residues.length} res · JZ4 ${jz4.atoms.length} atomi · ` +
  `EM ${em.clashDistPre.toFixed(2)}→${em.distPost.toFixed(2)} Å · Box ${box.waterCount} H2O · ` +
  `Traj ${traj.nFrames} frame · MJL ${mjl.residues.length} res · ${decodedSurfaces.size} superfici`;
const badge = el('div', `badge ${allOk ? 'ok' : 'err'}`, allOk ? summary : `Errore di decodifica: ${checks.filter((c) => !c.ok).map((c) => c.label).join(', ')}`);
badge.title = checks.map((c) => `${c.ok ? '✓' : '✗'} ${c.label}`).join('\n');
card.append(badge, el('p', 'hud-hint', 'Trascina per ruotare · rotella per lo zoom'));

hud.append(card);
app.append(hud);
