/**
 * Persistent 3D environment of the starship Bombina-IV orbital research lab:
 * procedural GLSL nebula dome, parallax starfield, holographic containment
 * deck, tuned scientific lighting and a reusable lightspeed warp tunnel.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type StationMood =
  | 'bridge'
  | 'scanner'
  | 'topology'
  | 'forge'
  | 'hologram'
  | 'energy'
  | 'thermal'
  | 'warp'
  | 'observatory'
  | 'dome';

const MOOD_ACCENTS: Record<StationMood, string> = {
  bridge: '#4fb3ff',
  scanner: '#00d1c1',
  topology: '#7d8bff',
  forge: '#ff9a4a',
  hologram: '#36e0ff',
  energy: '#ffd166',
  thermal: '#ff6b6b',
  warp: '#b48cff',
  observatory: '#5ee6a8',
  dome: '#9fd8ff',
};

const PALETTE = {
  deep: '#050814',
  teal: '#0b2538',
  violet: '#171234',
  cobalt: '#257de0',
  emerald: '#00b894',
  metal: '#161c28',
  metalDark: '#0b0f18',
  rimCyan: '#5fe3ff',
} as const;

const BASE_FOV = 46;
const WARP_FOV_BOOST = 86 - BASE_FOV;
const CALM_FOV_BOOST = 10;
/** Streak tips never come closer than this to the camera (keeps them off the near plane). */
const WARP_NEAR_CLEAR = 6;
const MOOD_LERP_SEC = 0.8;
const DECK_Y = -24;
const DECK_RADIUS = 28;
const ARCH_RADIUS = 85;
const WARP_STREAKS = 550;
const WARP_DEPTH = 320;

// ----------------------------------------------------------------------------- GLSL
const NOISE_GLSL = /* glsl */ `
  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
          mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
          mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec3(1.7, 9.2, 3.1);
      a *= 0.5;
    }
    return v;
  }
`;

const NEBULA_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uTeal;
  uniform vec3 uViolet;
  uniform vec3 uAccent;
  uniform float uAccentMix;
  uniform float uDim;
  uniform float uWarp;
  varying vec3 vDir;
  ${NOISE_GLSL}
  void main() {
    vec3 d = normalize(vDir);
    vec3 p = d * 2.2 + vec3(0.0, 0.0, uTime * 0.012);
    float warpField = fbm(p * 1.3 + vec3(uTime * 0.008));
    float n1 = fbm(p + warpField * 1.4);
    float n2 = fbm(p * 2.1 - vec3(uTime * 0.01, 0.0, 0.0) + 4.0);
    float band = smoothstep(0.35, 0.95, 1.0 - abs(d.y + 0.15 * sin(d.x * 3.0)));
    vec3 col = uDeep;
    col = mix(col, uTeal, smoothstep(0.42, 0.78, n1) * (0.55 + 0.45 * band));
    col = mix(col, uViolet, smoothstep(0.45, 0.82, n2) * 0.8);
    float wisp = pow(smoothstep(0.5, 0.92, n1 * n2 * 1.9), 2.0);
    col += uAccent * wisp * uAccentMix;
    col += vec3(0.55, 0.8, 1.0) * uWarp * 0.06;
    col *= uDim;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const STAR_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aLayer;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBright;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float ang = uTime * (0.004 + aLayer * 0.003);
    float c = cos(ang);
    float s = sin(ang);
    vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.72 + 0.28 * sin(uTime * (0.6 + aPhase * 1.7) + aPhase * 6.2831853);
    vColor = aColor;
    vAlpha = tw * uBright;
    gl_PointSize = aSize * uPixelRatio * (0.85 + 0.15 * tw);
  }
`;

const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = 1.0 - smoothstep(0.0, 0.5, d);
    float a = pow(core, 2.2) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * (0.6 + 1.2 * pow(core, 6.0)), a);
    #include <colorspace_fragment>
  }
`;

const GRID_VERT = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GRID_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform float uTime;
  uniform float uRadius;
  uniform float uOpacity;
  varying vec2 vP;
  float lineMask(float v) {
    float w = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
    return 1.0 - min(w, 1.0);
  }
  void main() {
    float r = length(vP);
    float fade = 1.0 - smoothstep(uRadius * 0.45, uRadius, r);
    vec2 gp = vP / 2.0;
    float grid = max(lineMask(gp.x), lineMask(gp.y));
    float rings = lineMask(r / 4.0);
    float ang = atan(vP.y, vP.x);
    float spokes = lineMask(ang / (6.2831853 / 24.0)) * smoothstep(3.0, 8.0, r);
    float sweep = pow(max(cos(ang - uTime * 0.6), 0.0), 24.0);
    float pulseR = mod(uTime * 6.0, uRadius);
    float pulse = exp(-abs(r - pulseR) * 0.9) * (1.0 - pulseR / uRadius);
    float intensity = grid * 0.16 + rings * 0.32 + spokes * 0.1 + sweep * 0.28 + pulse * 0.45;
    vec3 col = mix(uColor, uColor2, 0.5 + 0.5 * sin(r * 0.25 - uTime * 0.8));
    float alpha = intensity * fade * uOpacity;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

// ----------------------------------------------------------------------------- helpers
interface WarpState {
  t: number;
  duration: number;
  reverse: boolean;
  /** Reduced-motion variant: slow drift, short streaks, +10° FOV, no camera shake. */
  calm: boolean;
  onProgress?: (p: number) => void;
  resolve: () => void;
}

interface RingEntry {
  material: THREE.MeshBasicMaterial;
  base: THREE.Color;
  accentWeight: number;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

export class SpaceScene {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  /** Chapter content mounts here, centred on the origin. */
  readonly stageGroup: THREE.Group;
  /** Holographic containment deck + viewport arches (toggle for Scene 04's room). */
  readonly deckGroup: THREE.Group;

  private readonly container: HTMLElement;
  private readonly nebulaMat: THREE.ShaderMaterial;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly gridMat: THREE.ShaderMaterial;
  private readonly rings: RingEntry[] = [];
  private readonly spinners: THREE.Object3D[] = [];
  private readonly accentLight: THREE.DirectionalLight;
  private readonly pedestalLight: THREE.PointLight;

  private readonly accent = new THREE.Color(MOOD_ACCENTS.bridge);
  private readonly moodFrom = new THREE.Color(MOOD_ACCENTS.bridge);
  private readonly moodTo = new THREE.Color(MOOD_ACCENTS.bridge);
  private moodT = 1;
  private mood: StationMood = 'bridge';

  private readonly warpMesh: THREE.InstancedMesh;
  private readonly warpMat: THREE.MeshBasicMaterial;
  private readonly warpX: Float32Array;
  private readonly warpY: Float32Array;
  private readonly warpZ: Float32Array;
  private readonly warpW: Float32Array;
  private warp: WarpState | null = null;
  private warpIntensity = 0;
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();

  private baseFov = BASE_FOV;
  private lectureMode = false;
  /** Current / target horizontal hologram shift (CSS px) applied through `camera.setViewOffset`. */
  private viewShiftPx = 0;
  private viewShiftTargetPx = 0;
  private autoRotateEnabled = true;
  private autoRotateTimer: number | undefined;
  private readonly onResize = (): void => this.resize();
  private readonly onControlStart = (): void => {
    this.controls.autoRotate = false;
    window.clearTimeout(this.autoRotateTimer);
  };
  private readonly onControlEnd = (): void => {
    window.clearTimeout(this.autoRotateTimer);
    this.autoRotateTimer = window.setTimeout(() => {
      this.controls.autoRotate = this.autoRotateEnabled;
    }, 5000);
  };

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.deep);
    this.scene.fog = new THREE.FogExp2(PALETTE.deep, 0.0032);

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 2000);
    this.camera.position.set(0, 8, 78);
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.minDistance = 18;
    this.controls.maxDistance = 80;
    this.controls.maxPolarAngle = Math.PI * 0.58;
    this.controls.addEventListener('start', this.onControlStart);
    this.controls.addEventListener('end', this.onControlEnd);

    // --- nebula dome
    this.nebulaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(PALETTE.deep) },
        uTeal: { value: new THREE.Color(PALETTE.teal) },
        uViolet: { value: new THREE.Color(PALETTE.violet) },
        uAccent: { value: this.accent.clone() },
        uAccentMix: { value: 0.22 },
        uDim: { value: 1 },
        uWarp: { value: 0 },
      },
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const nebula = new THREE.Mesh(new THREE.SphereGeometry(420, 64, 32), this.nebulaMat);
    nebula.renderOrder = -10;
    nebula.frustumCulled = false;
    this.scene.add(nebula);

    // --- starfield
    this.starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uBright: { value: 1 },
      },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const stars = new THREE.Points(this.buildStarGeometry(2600), this.starMat);
    stars.renderOrder = -9;
    stars.frustumCulled = false;
    this.scene.add(stars);

    // --- lighting (key / fill / accent rim)
    this.scene.add(new THREE.HemisphereLight('#bcd4ff', '#1a1030', 0.85));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(40, 60, 80);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#9fc4ff', 0.7);
    fill.position.set(-70, 20, 40);
    this.scene.add(fill);
    this.accentLight = new THREE.DirectionalLight(this.accent.clone(), 1.4);
    this.accentLight.position.set(-40, -10, -80);
    this.scene.add(this.accentLight);
    this.pedestalLight = new THREE.PointLight(this.accent.clone(), 60, 80, 1.6);
    this.pedestalLight.position.set(0, DECK_Y + 4, 0);
    this.scene.add(this.pedestalLight);

    // --- deck
    this.deckGroup = new THREE.Group();
    this.deckGroup.name = 'deck';
    this.scene.add(this.deckGroup);
    this.gridMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(PALETTE.cobalt) },
        uColor2: { value: new THREE.Color(PALETTE.emerald) },
        uTime: { value: 0 },
        uRadius: { value: DECK_RADIUS },
        uOpacity: { value: 1 },
      },
      vertexShader: GRID_VERT,
      fragmentShader: GRID_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.buildDeck();
    this.buildArches();

    // --- stage
    this.stageGroup = new THREE.Group();
    this.stageGroup.name = 'stage';
    this.scene.add(this.stageGroup);

    // --- warp tunnel (camera-local)
    this.warpMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    this.warpMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.warpMat, WARP_STREAKS);
    this.warpMesh.frustumCulled = false;
    this.warpMesh.visible = false;
    this.warpMesh.renderOrder = 20;
    this.warpX = new Float32Array(WARP_STREAKS);
    this.warpY = new Float32Array(WARP_STREAKS);
    this.warpZ = new Float32Array(WARP_STREAKS);
    this.warpW = new Float32Array(WARP_STREAKS);
    const cyan = new THREE.Color('#7fe8ff');
    const white = new THREE.Color('#ffffff');
    const tmpColor = new THREE.Color();
    for (let i = 0; i < WARP_STREAKS; i++) {
      const a = Math.random() * Math.PI * 2;
      // clear central "hyperspace eye" framing the SALTO IPERSPAZIO banner
      const r = 5.5 + Math.pow(Math.random(), 0.75) * 44;
      this.warpX[i] = Math.cos(a) * r;
      this.warpY[i] = Math.sin(a) * r;
      this.warpZ[i] = -30 - Math.random() * WARP_DEPTH;
      this.warpW[i] = 0.05 + Math.random() * 0.12;
      tmpColor.lerpColors(cyan, white, Math.random());
      this.warpMesh.setColorAt(i, tmpColor);
    }
    if (this.warpMesh.instanceColor) this.warpMesh.instanceColor.needsUpdate = true;
    this.camera.add(this.warpMesh);

    this.applyAccent();
    window.addEventListener('resize', this.onResize);
  }

  // --------------------------------------------------------------------------- builders
  private buildStarGeometry(count: number): THREE.BufferGeometry {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const layer = new Float32Array(count);
    const temps = [new THREE.Color('#f4f8ff'), new THREE.Color('#a9c8ff'), new THREE.Color('#ffd9a0')];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const l = i % 3;
      const radius = [160, 260, 380][l] + (Math.random() - 0.5) * 40;
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      pos[3 * i] = radius * s * Math.cos(th);
      pos[3 * i + 1] = radius * u;
      pos[3 * i + 2] = radius * s * Math.sin(th);
      const roll = Math.random();
      const base = roll < 0.62 ? temps[0] : roll < 0.88 ? temps[1] : temps[2];
      c.copy(base).multiplyScalar(0.55 + Math.random() * 0.6);
      col[3 * i] = c.r;
      col[3 * i + 1] = c.g;
      col[3 * i + 2] = c.b;
      const big = Math.random() < 0.04;
      size[i] = (big ? 3.6 : 1.4 + Math.random() * 1.6) * (l === 0 ? 1.15 : l === 1 ? 1 : 0.85);
      phase[i] = Math.random();
      layer[i] = l;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layer, 1));
    return geo;
  }

  private addRing(radius: number, tube: number, color: string, accentWeight: number, y: number, arc = Math.PI * 2): THREE.Mesh {
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 192, arc), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    this.rings.push({ material, base: new THREE.Color(color), accentWeight });
    this.deckGroup.add(mesh);
    return mesh;
  }

  private buildDeck(): void {
    const metal = new THREE.MeshStandardMaterial({ color: PALETTE.metal, metalness: 0.88, roughness: 0.34 });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(DECK_RADIUS, DECK_RADIUS + 1.6, 2.4, 128, 1), metal);
    pedestal.position.y = DECK_Y - 1.2;
    this.deckGroup.add(pedestal);

    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(DECK_RADIUS + 1.6, DECK_RADIUS - 6, 3.2, 128, 1, true),
      new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, metalness: 0.9, roughness: 0.45, side: THREE.DoubleSide }),
    );
    skirt.position.y = DECK_Y - 4;
    this.deckGroup.add(skirt);

    const grid = new THREE.Mesh(new THREE.CircleGeometry(DECK_RADIUS, 128), this.gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = DECK_Y + 0.04;
    grid.renderOrder = 2;
    this.deckGroup.add(grid);

    const ringY = DECK_Y + 0.08;
    this.addRing(6, 0.07, PALETTE.emerald, 0.35, ringY);
    this.addRing(12, 0.08, PALETTE.cobalt, 0.35, ringY);
    this.addRing(18, 0.07, PALETTE.emerald, 0.35, ringY);
    this.addRing(24, 0.1, PALETTE.cobalt, 0.45, ringY);
    this.addRing(DECK_RADIUS - 0.35, 0.18, PALETTE.cobalt, 1, ringY);

    // rotating calibration arc segments
    for (let k = 0; k < 2; k++) {
      const spinner = new THREE.Group();
      spinner.position.y = ringY + 0.02;
      const segments = k === 0 ? 3 : 6;
      const radius = k === 0 ? 21 : 26;
      for (let s = 0; s < segments; s++) {
        const arc = this.addRing(radius, 0.14, k === 0 ? PALETTE.emerald : PALETTE.cobalt, 0.6, 0, (Math.PI * 2) / segments * 0.42);
        this.deckGroup.remove(arc);
        arc.rotation.z = (s / segments) * Math.PI * 2;
        spinner.add(arc);
      }
      spinner.userData.speed = k === 0 ? 0.12 : -0.07;
      this.spinners.push(spinner);
      this.deckGroup.add(spinner);
    }

    const floor = new THREE.Mesh(
      new THREE.RingGeometry(DECK_RADIUS + 4, ARCH_RADIUS - 1, 128, 1),
      new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, metalness: 0.82, roughness: 0.52, side: THREE.DoubleSide }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = DECK_Y - 3;
    this.deckGroup.add(floor);
  }

  private buildArches(): void {
    const ribMat = new THREE.MeshStandardMaterial({ color: '#1a2130', metalness: 0.9, roughness: 0.42 });
    const rimMat = new THREE.MeshBasicMaterial({
      color: PALETTE.rimCyan,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const yLow = DECK_Y - 3;
    const yHigh = 64;
    const ribs = 10;
    for (let i = 0; i < ribs; i++) {
      const th = (i / ribs) * Math.PI * 2 + Math.PI / ribs;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const pts = [
        new THREE.Vector3(ARCH_RADIUS * ct, yLow, ARCH_RADIUS * st),
        new THREE.Vector3((ARCH_RADIUS + 7) * ct, 12, (ARCH_RADIUS + 7) * st),
        new THREE.Vector3((ARCH_RADIUS + 3) * ct, 44, (ARCH_RADIUS + 3) * st),
        new THREE.Vector3((ARCH_RADIUS - 6) * ct, yHigh, (ARCH_RADIUS - 6) * st),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      this.deckGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.75, 8, false), ribMat));
      const inner = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().multiplyScalar(0.988)));
      this.deckGroup.add(new THREE.Mesh(new THREE.TubeGeometry(inner, 48, 0.1, 6, false), rimMat));
    }
    const lower = new THREE.Mesh(new THREE.TorusGeometry(ARCH_RADIUS, 1.0, 10, 192), ribMat);
    lower.rotation.x = -Math.PI / 2;
    lower.position.y = yLow;
    this.deckGroup.add(lower);
    const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(ARCH_RADIUS - 1.2, 0.12, 6, 192), rimMat);
    lowerRim.rotation.x = -Math.PI / 2;
    lowerRim.position.y = yLow + 0.9;
    this.deckGroup.add(lowerRim);
    const upper = new THREE.Mesh(new THREE.TorusGeometry(ARCH_RADIUS - 6, 0.9, 10, 192), ribMat);
    upper.rotation.x = -Math.PI / 2;
    upper.position.y = yHigh;
    this.deckGroup.add(upper);
    const upperRim = new THREE.Mesh(new THREE.TorusGeometry(ARCH_RADIUS - 7.2, 0.1, 6, 192), rimMat);
    upperRim.rotation.x = -Math.PI / 2;
    upperRim.position.y = yHigh - 0.8;
    this.deckGroup.add(upperRim);
  }

  // --------------------------------------------------------------------------- public API
  getMood(): StationMood {
    return this.mood;
  }

  setStationMood(mood: StationMood): void {
    this.mood = mood;
    this.moodFrom.copy(this.accent);
    this.moodTo.set(MOOD_ACCENTS[mood]);
    this.moodT = 0;
  }

  getBaseFov(): number {
    return this.baseFov;
  }

  setBaseFov(fov: number): void {
    this.baseFov = fov;
  }

  setAutoRotate(on: boolean): void {
    this.autoRotateEnabled = on;
    this.controls.autoRotate = on;
    if (!on) window.clearTimeout(this.autoRotateTimer);
  }

  isWarping(): boolean {
    return this.warp !== null;
  }

  /**
   * Lightspeed jump between chapters. `calm` (reduced motion) keeps a gentle space-travel drift:
   * slow short streaks, +10° FOV surge and no camera shake — the jump is never skipped.
   */
  triggerWarp(durationSec: number, reverse: boolean, onProgress?: (p: number) => void, calm = false): Promise<void> {
    if (this.warp) {
      const prev = this.warp;
      this.warp = null;
      prev.resolve();
    }
    if (durationSec <= 0) {
      onProgress?.(1);
      this.resetWarpVisuals();
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.warp = { t: 0, duration: durationSec, reverse, calm, onProgress, resolve };
    });
  }

  /** Back to the normal view: no streaks, no nebula boost, base FOV (repeat / reverse jumps start clean). */
  private resetWarpVisuals(): void {
    this.warpIntensity = 0;
    this.warpMesh.visible = false;
    this.nebulaMat.uniforms.uWarp.value = 0;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  setLectureMode(on: boolean): void {
    this.lectureMode = on;
    this.renderer.toneMappingExposure = on ? 1.38 : 1.05;
    this.nebulaMat.uniforms.uDim.value = on ? 0.55 : 1;
    this.nebulaMat.uniforms.uAccentMix.value = on ? 0.12 : 0.22;
    this.starMat.uniforms.uBright.value = on ? 0.8 : 1;
    this.gridMat.uniforms.uOpacity.value = on ? 1.35 : 1;
    // `body.lecture-mode` is already toggled (HudShell.setLectureMode runs first), so the card is measured at its new width.
    this.viewShiftTargetPx = this.computeViewShiftTarget();
  }

  /**
   * Aula mode: the wide story card covers the left ~1/3 of the window, so the hologram is
   * re-centred in the free zone [cardRight, W]. With `setViewOffset(W, H, -s, 0, W, H)` a point
   * projecting to pixel X = W/2 moves to W/2 + s; s = cardRight / 2 puts it at the zone centre.
   * Raycasting and `Vector3.project` read the same projection matrix, so picking stays exact.
   */
  private computeViewShiftTarget(): number {
    if (!this.lectureMode || window.innerWidth <= 820) return 0;
    const card = document.querySelector<HTMLElement>('.story-card');
    const cardRight = card ? card.getBoundingClientRect().right : window.innerWidth * 0.325 + 16;
    return Math.max(0, Math.min(window.innerWidth * 0.24, cardRight * 0.5));
  }

  private applyViewOffset(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (Math.abs(this.viewShiftPx) > 0.25) {
      this.camera.setViewOffset(w, h, -this.viewShiftPx, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }
  }

  isLectureMode(): boolean {
    return this.lectureMode;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.starMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.viewShiftTargetPx = this.computeViewShiftTarget();
    this.viewShiftPx = this.viewShiftTargetPx;
    this.applyViewOffset();
  }

  update(dt: number, elapsed: number): void {
    this.nebulaMat.uniforms.uTime.value = elapsed;
    this.starMat.uniforms.uTime.value = elapsed;
    this.gridMat.uniforms.uTime.value = elapsed;
    for (const s of this.spinners) s.rotation.y += dt * (s.userData.speed as number);

    // mood lerp
    if (this.moodT < 1) {
      this.moodT = Math.min(1, this.moodT + dt / MOOD_LERP_SEC);
      this.accent.lerpColors(this.moodFrom, this.moodTo, smoothstep(0, 1, this.moodT));
      this.applyAccent();
    }

    // warp progression
    let finished: WarpState | null = null;
    if (this.warp) {
      const w = this.warp;
      w.t += dt;
      const p = Math.min(w.t / w.duration, 1);
      this.warpIntensity = smoothstep(0, 0.42, p) * (1 - smoothstep(0.62, 1, p));
      w.onProgress?.(p);
      if (p >= 1) {
        this.warpIntensity = 0;
        finished = w;
        this.warp = null;
      }
    }
    const active = finished ?? this.warp;
    const calm = active?.calm ?? false;
    this.updateStreaks(dt, active?.reverse ?? false, calm);
    this.nebulaMat.uniforms.uWarp.value = this.warpIntensity;

    this.controls.update(dt);

    // Aula-mode hologram centring: ease the view offset toward its target
    if (Math.abs(this.viewShiftPx - this.viewShiftTargetPx) > 0.15) {
      const k = document.body.classList.contains('reduced-motion') ? 1 : Math.min(1, dt * 8.5);
      this.viewShiftPx += (this.viewShiftTargetPx - this.viewShiftPx) * k;
      if (Math.abs(this.viewShiftPx - this.viewShiftTargetPx) <= 0.25) this.viewShiftPx = this.viewShiftTargetPx;
      this.applyViewOffset();
    }

    const fov = this.baseFov + (calm ? CALM_FOV_BOOST : WARP_FOV_BOOST) * this.warpIntensity;
    if (Math.abs(this.camera.fov - fov) > 1e-3) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (!calm && this.warpIntensity > 0.01) {
      const k = this.warpIntensity * 0.0045;
      this.camera.rotateX((Math.random() - 0.5) * k);
      this.camera.rotateY((Math.random() - 0.5) * k);
      this.camera.rotateZ((Math.random() - 0.5) * k * 1.6);
    }

    this.renderer.render(this.scene, this.camera);
    if (finished) {
      this.resetWarpVisuals();
      finished.resolve();
    }
  }

  private applyAccent(): void {
    (this.nebulaMat.uniforms.uAccent.value as THREE.Color).copy(this.accent);
    this.accentLight.color.copy(this.accent);
    this.pedestalLight.color.copy(this.accent);
    for (const r of this.rings) r.material.color.copy(r.base).lerp(this.accent, r.accentWeight);
  }

  private updateStreaks(dt: number, reverse: boolean, calm: boolean): void {
    const I = this.warpIntensity;
    this.warpMesh.visible = I > 0.002;
    if (!this.warpMesh.visible) return;
    this.warpMat.opacity = Math.pow(I, 0.7) * (calm ? 0.65 : 0.9);
    const dir = reverse ? -1 : 1;
    const speed = (calm ? 85 * I : 12 + 540 * I) * dir;
    const len = calm ? 0.8 + 18 * I : 0.6 + 68 * Math.pow(I, 1.35);
    // Near-plane clamp: a streak is a unit box scaled to `len` along z, centred at z; keeping
    // z + len/2 ≤ −WARP_NEAR_CLEAR means no streak ever pokes through the camera into giant corner bars.
    const zMax = -len * 0.5 - WARP_NEAR_CLEAR;
    const zMin = zMax - WARP_DEPTH;
    for (let i = 0; i < WARP_STREAKS; i++) {
      let z = this.warpZ[i] + speed * dt;
      while (z > zMax) z -= WARP_DEPTH;
      while (z < zMin) z += WARP_DEPTH;
      this.warpZ[i] = z;
      const w = this.warpW[i] * (0.6 + 0.8 * I);
      this.tmpPos.set(this.warpX[i], this.warpY[i], z);
      this.tmpScale.set(w, w, len);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.warpMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.warpMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize);
    window.clearTimeout(this.autoRotateTimer);
    this.controls.removeEventListener('start', this.onControlStart);
    this.controls.removeEventListener('end', this.onControlEnd);
    this.controls.dispose();
    if (this.warp) {
      const w = this.warp;
      this.warp = null;
      w.resolve();
    }
    const materials = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
        (obj.geometry as THREE.BufferGeometry).dispose();
        const m = obj.material as THREE.Material | THREE.Material[];
        if (Array.isArray(m)) m.forEach((x) => materials.add(x));
        else materials.add(m);
      }
    });
    materials.forEach((m) => m.dispose());
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) this.container.removeChild(this.renderer.domElement);
  }
}
