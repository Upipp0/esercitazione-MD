/**
 * Reusable GPU molecular primitives: instanced sticks, parallel-transport cartoon
 * ribbon, Fresnel molecular surface and 3D measurement annotations.
 */
import * as THREE from 'three';
import { decodeSurface } from '../data/decode';
import type { SurfaceEntry } from '../data/types';

export const ELEM_COLOR: Record<string, number> = {
  C: 0xc4c9d4, O: 0xec4647, N: 0x3b82f6, S: 0xf2a600, P: 0xf47230, H: 0xf1f5f9, NA: 0x6a4ce2, CL: 0x00b894,
};
export const ELEM_RADIUS: Record<string, number> = {
  C: 0.34, N: 0.33, O: 0.32, S: 0.40, P: 0.40, H: 0.22, NA: 0.65, CL: 0.72,
};

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const elemKey = (e: string): string => e.trim().toUpperCase();
export const elemColor = (e: string): number => ELEM_COLOR[elemKey(e)] ?? 0xff66cc;
const elemRadius = (e: string): number => ELEM_RADIUS[elemKey(e)] ?? 0.36;

/** Dispose every geometry/material below `obj` (safe on shared resources). */
export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    const m = o.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}

// ============================================================================ cartoon ribbon
const SUBDIV = 5;
const RADIAL = 8;
const RIBBON_W = 1.15;
const RIBBON_H = 0.24;
const TUBE_R = 0.3;
const SEL_COLOR = new THREE.Color(0x22d3ee);
const HOVER_COLOR = new THREE.Color(0xffffff);

export class CartoonRibbon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** hit.faceIndex → residue index 0..N-1 */
  readonly faceToResIdx: Uint16Array;
  private readonly n: number;
  private readonly nSamples: number;
  private readonly ss: ReadonlyArray<'H' | 'E' | 'C'>;
  private readonly ctrl: THREE.Vector3[];
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly sampleRes: Uint16Array;
  private readonly samples: THREE.Vector3[];
  private baseColors: THREE.Color[];
  private sel: number | null = null;
  private hover: number | null = null;

  constructor(caCoords: Float32Array, ss: ReadonlyArray<'H' | 'E' | 'C'>, baseColors: THREE.Color[]) {
    const n = Math.floor(caCoords.length / 3);
    if (n < 2) throw new Error('CartoonRibbon: at least 2 residues required');
    this.n = n;
    this.ss = ss;
    this.baseColors = baseColors;
    this.nSamples = (n - 1) * SUBDIV + 1;
    this.ctrl = Array.from({ length: n }, () => new THREE.Vector3());
    this.samples = Array.from({ length: this.nSamples }, () => new THREE.Vector3());
    this.curve = new THREE.CatmullRomCurve3(this.ctrl, false, 'centripetal');
    this.sampleRes = new Uint16Array(this.nSamples);
    for (let s = 0; s < this.nSamples; s++) this.sampleRes[s] = Math.min(n - 1, Math.round(s / SUBDIV));

    const nv = this.nSamples * RADIAL;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    const nFaces = (this.nSamples - 1) * RADIAL * 2;
    const index = nv > 65535 ? new Uint32Array(nFaces * 3) : new Uint16Array(nFaces * 3);
    this.faceToResIdx = new Uint16Array(nFaces);
    let f = 0;
    for (let s = 0; s < this.nSamples - 1; s++) {
      const r = Math.min(n - 1, Math.round((s + 0.5) / SUBDIV));
      for (let j = 0; j < RADIAL; j++) {
        const a = s * RADIAL + j;
        const b = s * RADIAL + ((j + 1) % RADIAL);
        index.set([a, b, a + RADIAL], f * 3);
        this.faceToResIdx[f++] = r;
        index.set([b, b + RADIAL, a + RADIAL], f * 3);
        this.faceToResIdx[f++] = r;
      }
    }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12 });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'cartoon';
    this.updateFromCA(caCoords);
    this.applyColors();
  }

  /** Rebuild positions & normals in place (trajectory frames, RMSF putty, lid morph). */
  updateFromCA(caCoords: Float32Array, radiusScale?: Float32Array): void {
    const { n, nSamples, samples } = this;
    for (let i = 0; i < n; i++) this.ctrl[i].set(caCoords[i * 3], caCoords[i * 3 + 1], caCoords[i * 3 + 2]);
    for (let s = 0; s < nSamples; s++) this.curve.getPoint(s / (nSamples - 1), samples[s]);

    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const nor = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const T = new THREE.Vector3();
    const Tprev = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const nn = new THREE.Vector3();
    const dims = (i: number): [number, number] => {
      const k = radiusScale ? radiusScale[i] ?? 1 : 1;
      return this.ss[i] === 'C' ? [TUBE_R * k, TUBE_R * k] : [(RIBBON_W / 2) * k, (RIBBON_H / 2) * k];
    };

    for (let s = 0; s < nSamples; s++) {
      T.subVectors(samples[Math.min(s + 1, nSamples - 1)], samples[Math.max(s - 1, 0)]);
      if (T.lengthSq() < 1e-12) T.copy(s > 0 ? Tprev : Y_AXIS);
      T.normalize();
      if (s === 0) {
        const ax = Math.abs(T.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        N.crossVectors(T, ax).normalize();
      } else {
        q.setFromUnitVectors(Tprev, T);
        N.applyQuaternion(q);
        N.addScaledVector(T, -N.dot(T)).normalize();
      }
      B.crossVectors(T, N);
      Tprev.copy(T);

      const u = s / SUBDIV;
      const i0 = Math.min(n - 1, Math.floor(u));
      const i1 = Math.min(n - 1, i0 + 1);
      const t = u - i0;
      const d0 = dims(i0);
      const d1 = dims(i1);
      const a = d0[0] + (d1[0] - d0[0]) * t;
      const b = d0[1] + (d1[1] - d0[1]) * t;
      for (let j = 0; j < RADIAL; j++) {
        const th = (j / RADIAL) * Math.PI * 2;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        p.copy(samples[s]).addScaledVector(N, c * a).addScaledVector(B, sn * b);
        nn.copy(N).multiplyScalar(c / a).addScaledVector(B, sn / b).normalize();
        const v = s * RADIAL + j;
        pos.setXYZ(v, p.x, p.y, p.z);
        nor.setXYZ(v, nn.x, nn.y, nn.z);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.geometry.computeBoundingBox();
  }

  setBaseColors(colors: THREE.Color[]): void {
    this.baseColors = colors;
    this.applyColors();
  }

  setHighlight(selectedIdx: number | null, hoverIdx: number | null): void {
    this.sel = selectedIdx;
    this.hover = hoverIdx;
    this.applyColors();
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  private applyColors(): void {
    const col = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let s = 0; s < this.nSamples; s++) {
      const r = this.sampleRes[s];
      c.copy(this.baseColors[r] ?? HOVER_COLOR);
      if (r === this.sel) c.lerp(SEL_COLOR, 0.75);
      else if (r === this.hover) c.lerp(HOVER_COLOR, 0.45);
      for (let j = 0; j < RADIAL; j++) col.setXYZ(s * RADIAL + j, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }
}

// ============================================================================ instanced sticks
export interface StickAssembly {
  group: THREE.Group;
  atomMesh: THREE.InstancedMesh;
  bondMesh: THREE.InstancedMesh;
  atomCount: number;
  setAtomColor(i: number, c: THREE.Color): void;
  setAtomScale(i: number, s: number): void;
  updatePositions(coords: Float32Array): void;
  dispose(): void;
}

export function createStickAssembly(
  coords: Float32Array,
  elems: ReadonlyArray<string>,
  bonds: ReadonlyArray<number>,
  opts: { carbonColor?: number; atomScale?: number; bondRadius?: number; emissive?: number } = {},
): StickAssembly {
  const n = Math.min(elems.length, Math.floor(coords.length / 3));
  const bondR = opts.bondRadius ?? 0.14;
  const pairs: number[] = [];
  for (let k = 0; k + 1 < bonds.length; k += 2) {
    const a = bonds[k];
    const b = bonds[k + 1];
    if (a >= 0 && b >= 0 && a < n && b < n && a !== b) pairs.push(a, b);
  }
  const nb = pairs.length / 2;
  const makeMat = (): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.38, metalness: 0.08,
      emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissive === undefined ? 0 : 0.35,
    });
  const atomMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), makeMat(), Math.max(1, n));
  const bondMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), makeMat(), Math.max(1, 2 * nb));
  atomMesh.count = n;
  bondMesh.count = 2 * nb;
  const group = new THREE.Group();
  group.add(bondMesh, atomMesh);

  const radii = Float32Array.from({ length: n }, (_, i) => elemRadius(elems[i]) * (opts.atomScale ?? 1));
  const scales = new Float32Array(n).fill(1);
  const pos = new Float32Array(n * 3);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ident = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  const dir = new THREE.Vector3();

  const colorize = (mesh: THREE.InstancedMesh, k: number, c: THREE.Color): void => mesh.setColorAt(k, c);
  const flagColors = (): void => {
    if (atomMesh.instanceColor) atomMesh.instanceColor.needsUpdate = true;
    if (bondMesh.instanceColor) bondMesh.instanceColor.needsUpdate = true;
  };
  const writeAtom = (i: number): void => {
    m4.compose(v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), ident, sc.setScalar(radii[i] * scales[i]));
    atomMesh.setMatrixAt(i, m4);
  };

  const api: StickAssembly = {
    group, atomMesh, bondMesh, atomCount: n,
    setAtomColor(i, c) {
      if (i < 0 || i >= n) return;
      colorize(atomMesh, i, c);
      for (let k = 0; k < nb; k++) {
        if (pairs[2 * k] === i) colorize(bondMesh, 2 * k, c);
        if (pairs[2 * k + 1] === i) colorize(bondMesh, 2 * k + 1, c);
      }
      flagColors();
    },
    setAtomScale(i, s) {
      if (i < 0 || i >= n) return;
      scales[i] = s;
      writeAtom(i);
      atomMesh.instanceMatrix.needsUpdate = true;
      atomMesh.computeBoundingSphere();
    },
    updatePositions(c) {
      pos.set(c.subarray(0, n * 3));
      for (let i = 0; i < n; i++) writeAtom(i);
      for (let k = 0; k < nb; k++) {
        const a = pairs[2 * k];
        const b = pairs[2 * k + 1];
        pa.set(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]);
        pb.set(pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
        dir.subVectors(pb, pa);
        const len = dir.length();
        q.setFromUnitVectors(Y_AXIS, len > 1e-6 ? dir.divideScalar(len) : Y_AXIS);
        sc.set(bondR, len / 2, bondR);
        m4.compose(v.copy(pa).lerp(pb, 0.25), q, sc);
        bondMesh.setMatrixAt(2 * k, m4);
        m4.compose(v.copy(pa).lerp(pb, 0.75), q, sc);
        bondMesh.setMatrixAt(2 * k + 1, m4);
      }
      atomMesh.instanceMatrix.needsUpdate = true;
      bondMesh.instanceMatrix.needsUpdate = true;
      atomMesh.computeBoundingSphere();
      bondMesh.computeBoundingSphere();
    },
    dispose() {
      disposeObject(group);
    },
  };

  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const isC = elemKey(elems[i]) === 'C' && opts.carbonColor !== undefined;
    c.setHex(isC ? (opts.carbonColor as number) : elemColor(elems[i]));
    colorize(atomMesh, i, c);
    for (let k = 0; k < nb; k++) {
      if (pairs[2 * k] === i) colorize(bondMesh, 2 * k, c);
      if (pairs[2 * k + 1] === i) colorize(bondMesh, 2 * k + 1, c);
    }
  }
  flagColors();
  api.updatePositions(coords);
  return api;
}

// ============================================================================ Fresnel surface
const FRESNEL_VS = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FRESNEL_FS = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uPower;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), uPower);
  gl_FragColor = vec4(uColor * (0.45 + 0.9 * f), clamp(uOpacity * (0.2 + 0.8 * f), 0.0, 1.0));
  #include <colorspace_fragment>
}`;

export function createFresnelSurface(entry: SurfaceEntry, colorHex = 0x9cc3ff, opacity = 0.42): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const { positions, indices } = decodeSurface(entry);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) }, uOpacity: { value: opacity }, uPower: { value: 2.4 } },
    vertexShader: FRESNEL_VS,
    fragmentShader: FRESNEL_FS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'surface';
  mesh.renderOrder = 2;
  return mesh;
}

// ============================================================================ annotations
const glowMat = (colorHex: number, opacity = 1): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

function cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.max(len, 1e-4), 12, 1, true), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(Y_AXIS, dir.divideScalar(len));
  return mesh;
}

function translucentMesh(geo: THREE.BufferGeometry, colorHex: number, opacity: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  return new THREE.Mesh(geo, mat);
}

/** Tube arc + translucent sector of signed `angle` (rad) around `axis`, starting at unit `from`. */
function buildArc(center: THREE.Vector3, from: THREE.Vector3, axis: THREE.Vector3, angle: number, radius: number, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  if (Math.abs(angle) < 1e-3) return g;
  const segs = Math.max(8, Math.ceil(Math.abs(angle) / (Math.PI / 48)));
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= segs; k++) pts.push(from.clone().applyAxisAngle(axis, (angle * k) / segs).multiplyScalar(radius).add(center));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs * 2, 0.035, 6, false);
  g.add(new THREE.Mesh(tube, glowMat(colorHex)));
  const fan = new THREE.BufferGeometry().setFromPoints([center, ...pts]);
  const idx: number[] = [];
  for (let k = 1; k <= segs; k++) idx.push(0, k, k + 1);
  fan.setIndex(idx);
  g.add(translucentMesh(fan, colorHex, 0.2));
  return g;
}

export function createDashedLine(p1: THREE.Vector3, p2: THREE.Vector3, colorHex: number, radius = 0.05, dashLen = 0.26, gapLen = 0.16): THREE.Group {
  const group = new THREE.Group();
  group.name = 'dashed-line';
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  group.userData.length = len;
  if (len < 1e-4) return group;
  dir.divideScalar(len);
  const period = dashLen + gapLen;
  const nDash = Math.max(1, Math.floor((len + gapLen) / period));
  const d = Math.min(dashLen, len);
  const offset = Math.max(0, (len - (nDash * period - gapLen)) / 2);
  const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1, 8), glowMat(colorHex), nDash);
  const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Vector3();
  const s = new THREE.Vector3(1, d, 1);
  for (let k = 0; k < nDash; k++) {
    c.copy(p1).addScaledVector(dir, offset + k * period + d / 2);
    inst.setMatrixAt(k, m4.compose(c, q, s));
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);
  return group;
}

export function createAngleArc(p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, colorHex: number): { group: THREE.Group; angleDeg: number } {
  const v1 = new THREE.Vector3().subVectors(p1, p2);
  const v2 = new THREE.Vector3().subVectors(p3, p2);
  const angle = v1.angleTo(v2);
  const axis = new THREE.Vector3().crossVectors(v1, v2);
  if (axis.lengthSq() < 1e-10) axis.crossVectors(v1, Math.abs(v1.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : Y_AXIS);
  axis.normalize();
  const radius = THREE.MathUtils.clamp(0.4 * Math.min(v1.length(), v2.length()), 0.45, 1.2);
  const group = buildArc(p2, v1.clone().normalize(), axis, angle, radius, colorHex);
  group.name = 'angle-arc';
  return { group, angleDeg: THREE.MathUtils.radToDeg(angle) };
}

export function createDihedralVisual(
  p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, p4: THREE.Vector3, colorHex: number,
): { group: THREE.Group; dihedralDeg: number } {
  const b1 = new THREE.Vector3().subVectors(p2, p1);
  const b2 = new THREE.Vector3().subVectors(p3, p2);
  const b3 = new THREE.Vector3().subVectors(p4, p3);
  const n1 = new THREE.Vector3().crossVectors(b1, b2);
  const n2 = new THREE.Vector3().crossVectors(b2, b3);
  const phi = Math.atan2(b2.length() * b1.dot(n2), n1.dot(n2));

  const group = new THREE.Group();
  group.name = 'dihedral';
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hex: number): THREE.Mesh =>
    translucentMesh(new THREE.BufferGeometry().setFromPoints([a, b, c]), hex, 0.28);
  const alt = new THREE.Color(colorHex).offsetHSL(0.12, 0, 0.05).getHex();
  group.add(tri(p1, p2, p3, colorHex), tri(p2, p3, p4, alt));
  group.add(cylinderBetween(p2, p3, 0.07, glowMat(colorHex)));
  const halo = cylinderBetween(p2, p3, 0.2, glowMat(colorHex, 0.25));
  (halo.material as THREE.MeshBasicMaterial).blending = THREE.AdditiveBlending;
  group.add(halo);

  const axis = b2.clone().normalize();
  const u1 = new THREE.Vector3().subVectors(p1, p2);
  const u2 = new THREE.Vector3().subVectors(p4, p3);
  u1.addScaledVector(axis, -u1.dot(axis));
  u2.addScaledVector(axis, -u2.dot(axis));
  if (u1.lengthSq() > 1e-8 && u2.lengthSq() > 1e-8) {
    u1.normalize();
    u2.normalize();
    const sweep = Math.atan2(axis.dot(new THREE.Vector3().crossVectors(u1, u2)), u1.dot(u2));
    const mid = new THREE.Vector3().addVectors(p2, p3).multiplyScalar(0.5);
    group.add(buildArc(mid, u1, axis, sweep, 0.9, colorHex));
  }
  return { group, dihedralDeg: THREE.MathUtils.radToDeg(phi) };
}
