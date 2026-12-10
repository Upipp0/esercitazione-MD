/**
 * Chapter 04 — Stanza Olografica PBC (FEATURED CENTERPIECE):
 *   Displayed inside a custom 3D circular starship laboratory room, projected upward
 *   from a central holographic emitter pedestal with volumetric scanline cone & dust motes!
 *
 *   Beat 1: Cube (484 nm³) <-> Rhombic Dodecahedron (342 nm³, -29%) interactive holographic morph
 *   Beat 2: Connected 3×3×1 holographic PBC lattice, Minimum Image particle wrapping,
 *           fixed-radius cutoff sphere (emerald) whose cap crossing into the next cell (pink)
 *           re-enters on the complementary side (emerald), and `-d` crystal-trap slider
 *   Beat 3: Empty dodecahedron -> `gmx solvate` (10 226 TIP3P waters, flush with the GROMACS
 *           rhombic dodecahedron faces) -> `gmx genion` (31 Na+ & 37 Cl-, +6 -> 0 e)
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { createDashedLine, disposeObject } from '../mol/primitives';

/** Dispose meshes AND line / point primitives (disposeObject only visits THREE.Mesh). */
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
import { createMetricCounter } from '../math3b1b/MathOverlay';
type MetricCounterHandle = ReturnType<typeof createMetricCounter>;
import {
  createActionBtn,
  createBtnRow,
  createCallout,
  createSlider,
  createToggleBtn,
  pose,
} from './shared';
import type { SharedRig } from './shared';

// ----------------------------------------------------------------------------- GLSL Hologram Beam
const CONE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const CONE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  void main() {
    float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float rim = pow(1.0 - ndv, 1.5);
    float vFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
    float scan = 0.72 + 0.28 * sin(vUv.y * 120.0 - uTime * 5.0);
    float band = 0.8 + 0.2 * sin(vUv.x * 37.699 + uTime * 1.1);
    float alpha = (0.045 + 0.19 * rim) * vFade * scan * band;
    gl_FragColor = vec4(uColor * (0.9 + 0.6 * rim), alpha);
    #include <colorspace_fragment>
  }
`;

// ----------------------------------------------------------------------------- Rhombic Dodecahedron Geometry
/**
 * Build exact rhombic dodecahedron wireframe & translucent faces for inscribed
 * diameter `d` (distance between opposite parallel faces). Axial half-span a = d / sqrt(2).
 */
function buildRhombicDodecahedron(d: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const a = d / Math.SQRT2;
  const h = a * 0.5;

  // 6 axial (degree-4) vertices + 8 cubic (degree-3) vertices
  const V: THREE.Vector3[] = [
    new THREE.Vector3(a, 0, 0),   // 0 +X
    new THREE.Vector3(-a, 0, 0),  // 1 -X
    new THREE.Vector3(0, a, 0),   // 2 +Y
    new THREE.Vector3(0, -a, 0),  // 3 -Y
    new THREE.Vector3(0, 0, a),   // 4 +Z
    new THREE.Vector3(0, 0, -a),  // 5 -Z
    new THREE.Vector3(h, h, h),    // 6 +++
    new THREE.Vector3(h, h, -h),   // 7 ++-
    new THREE.Vector3(h, -h, h),   // 8 +-+
    new THREE.Vector3(h, -h, -h),  // 9 +--
    new THREE.Vector3(-h, h, h),   // 10 -++
    new THREE.Vector3(-h, h, -h),  // 11 -+-
    new THREE.Vector3(-h, -h, h),  // 12 --+
    new THREE.Vector3(-h, -h, -h), // 13 ---
  ];

  // 12 rhombic faces (quad [a1, c1, a2, c2])
  const faces: [number, number, number, number][] = [
    [0, 6, 2, 7],   // +X +Y
    [0, 9, 3, 8],   // +X -Y
    [0, 8, 4, 6],   // +X +Z
    [0, 7, 5, 9],   // +X -Z
    [1, 11, 2, 10], // -X +Y
    [1, 12, 3, 13], // -X -Y
    [1, 10, 4, 12], // -X +Z
    [1, 13, 5, 11], // -X -Z
    [2, 10, 4, 6],  // +Y +Z
    [2, 7, 5, 11],  // +Y -Z
    [3, 8, 4, 12],  // -Y +Z
    [3, 13, 5, 9],  // -Y -Z
  ];

  const triPos: number[] = [];
  const edgePos: number[] = [];
  const edgeSet = new Set<string>();
  const addEdge = (i: number, j: number): void => {
    const key = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    edgePos.push(V[i].x, V[i].y, V[i].z, V[j].x, V[j].y, V[j].z);
  };

  for (const [i0, i1, i2, i3] of faces) {
    triPos.push(
      V[i0].x, V[i0].y, V[i0].z, V[i1].x, V[i1].y, V[i1].z, V[i2].x, V[i2].y, V[i2].z,
      V[i0].x, V[i0].y, V[i0].z, V[i2].x, V[i2].y, V[i2].z, V[i3].x, V[i3].y, V[i3].z,
    );
    addEdge(i0, i1);
    addEdge(i1, i2);
    addEdge(i2, i3);
    addEdge(i3, i0);
  }

  const faceGeo = new THREE.BufferGeometry();
  faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(triPos, 3));
  faceGeo.computeVertexNormals();
  const faceMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  g.add(new THREE.Mesh(faceGeo, faceMat));

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.88 });
  g.add(new THREE.LineSegments(edgeGeo, edgeMat));

  return g;
}

function buildCubeFrame(size: number, color: number, faceOpacity = 0.06, lineOpacity = 0.85): THREE.Group {
  const g = new THREE.Group();
  const boxGeo = new THREE.BoxGeometry(size, size, size);
  const faceMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: faceOpacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  g.add(new THREE.Mesh(boxGeo, faceMat));
  const edges = new THREE.EdgesGeometry(boxGeo);
  const lineMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: lineOpacity });
  g.add(new THREE.LineSegments(edges, lineMat));
  return g;
}

// ----------------------------------------------------------------------------- Circular Hologram Lab Room
interface HoloRoomHandle {
  group: THREE.Group;
  holoStage: THREE.Group;
  update(dt: number, elapsed: number): void;
}

function createHologramRoom(): HoloRoomHandle {
  const group = new THREE.Group();
  const FLOOR_Y = -27;
  // Chamber tall enough that an orbit straight above the boxes (camera y ≤ ~82) stays inside it:
  // the opaque ceiling sits at y = +113 and is front-facing downward only (culled if ever seen from above).
  const ROOM_R = 108;
  const ROOM_H = 140;

  // Curved dark-titanium circular chamber wall
  const wallGeo = new THREE.CylinderGeometry(ROOM_R, ROOM_R, ROOM_H, 56, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    roughness: 0.72,
    metalness: 0.52,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = FLOOR_Y + ROOM_H / 2;
  group.add(wall);

  // Subtle horizontal glowing datum rings on the chamber wall
  for (const [ry, op] of [[FLOOR_Y + 6, 0.35], [FLOOR_Y + 34, 0.22], [FLOOR_Y + 66, 0.25], [FLOOR_Y + 98, 0.18]]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(107.2, 0.22, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: op }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // 16 vertical architectural chamber ribs around perimeter
  const ribGeo = new THREE.BoxGeometry(1.1, ROOM_H - 2, 2.2);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x16243d, roughness: 0.55, metalness: 0.65 });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(Math.cos(ang) * 106.5, FLOOR_Y + (ROOM_H - 2) / 2, Math.sin(ang) * 106.5);
    rib.rotation.y = -ang;
    group.add(rib);
  }

  // Circular lab floor + subtle ceiling cap
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(ROOM_R, 64),
    new THREE.MeshStandardMaterial({ color: 0x08101e, roughness: 0.8, metalness: 0.45 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(ROOM_R, 48),
    new THREE.MeshBasicMaterial({ color: 0x050a14, side: THREE.FrontSide }),
  );
  ceiling.rotation.x = Math.PI / 2; // front normal points −Y: visible from inside, culled from above
  ceiling.position.y = FLOOR_Y + ROOM_H;
  group.add(ceiling);

  // Concentric telemetry rings on floor around central emitter
  for (const [rad, op] of [[21, 0.55], [34, 0.28], [52, 0.16], [72, 0.10]]) {
    const rMesh = new THREE.Mesh(
      new THREE.RingGeometry(rad - 0.2, rad + 0.2, 72),
      new THREE.MeshBasicMaterial({ color: 0x5fe3ff, transparent: true, opacity: op, side: THREE.DoubleSide }),
    );
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = FLOOR_Y + 0.08;
    group.add(rMesh);
  }

  // Central Holographic Emitter Pedestal
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x132238, roughness: 0.4, metalness: 0.72 });
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 19.5, 2.8, 32), pedMat);
  base1.position.y = FLOOR_Y + 1.4;
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 14.5, 2.6, 24), pedMat);
  base2.position.y = FLOOR_Y + 4.0;
  const emitterCollar = new THREE.Mesh(
    new THREE.TorusGeometry(11.6, 0.45, 12, 48),
    new THREE.MeshBasicMaterial({ color: 0x5fe3ff }),
  );
  emitterCollar.rotation.x = Math.PI / 2;
  emitterCollar.position.y = FLOOR_Y + 5.4;

  const lensCore = new THREE.Mesh(
    new THREE.CircleGeometry(10.8, 40),
    new THREE.MeshBasicMaterial({
      color: 0x7ef3ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    }),
  );
  lensCore.rotation.x = -Math.PI / 2;
  lensCore.position.y = FLOOR_Y + 5.45;
  group.add(base1, base2, emitterCollar, lensCore);

  // Rotating holographic aperture ring right above emitter
  const spinRing = new THREE.Mesh(
    new THREE.TorusGeometry(14.0, 0.18, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x00b894, transparent: true, opacity: 0.7 }),
  );
  spinRing.rotation.x = Math.PI / 2;
  spinRing.position.y = FLOOR_Y + 6.4;
  group.add(spinRing);

  // Volumetric upward hologram projection cone (open-ended cylinder wider at top!)
  const coneMat = new THREE.ShaderMaterial({
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x4be3ff) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beamH = 44;
  const beamCone = new THREE.Mesh(new THREE.CylinderGeometry(32, 10.6, beamH, 48, 1, true), coneMat);
  beamCone.position.y = FLOOR_Y + 5.5 + beamH / 2;
  group.add(beamCone);

  // Rising luminous hologram dust motes inside the projection beam
  const nMotes = 130;
  const motePos = new Float32Array(nMotes * 3);
  const moteSpeed = new Float32Array(nMotes);
  for (let i = 0; i < nMotes; i++) {
    const yFrac = Math.random();
    const rMax = 10 + 18 * yFrac;
    const rad = Math.sqrt(Math.random()) * rMax;
    const ang = Math.random() * Math.PI * 2;
    motePos[i * 3] = Math.cos(ang) * rad;
    motePos[i * 3 + 1] = FLOOR_Y + 6 + yFrac * beamH;
    motePos[i * 3 + 2] = Math.sin(ang) * rad;
    moteSpeed[i] = 1.8 + Math.random() * 2.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0x8ef6ff,
    size: 0.7,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // Dedicated inner cyan uplift point light
  const holoLight = new THREE.PointLight(0x4ee8ff, 3.2, 110, 1.5);
  holoLight.position.set(0, FLOOR_Y + 8, 0);
  group.add(holoLight);

  // Hologram projection stage floating above the emitter at y = +2
  const holoStage = new THREE.Group();
  holoStage.position.set(0, 2, 0);
  group.add(holoStage);

  return {
    group,
    holoStage,
    update(dt, elapsed) {
      coneMat.uniforms.uTime.value = elapsed;
      spinRing.rotation.z += dt * 0.45;
      lensCore.material.opacity = 0.72 + 0.16 * Math.sin(elapsed * 3.1);
      const attr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < nMotes; i++) {
        let y = attr.getY(i) + dt * moteSpeed[i];
        if (y > FLOOR_Y + 6 + beamH) y = FLOOR_Y + 6;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    },
  };
}

// ----------------------------------------------------------------------------- Chapter 04
export function createChapter04(rig: SharedRig): ChapterDef {
  const { boxInfo, waterOw, naIons, clIons } = rig.data;
  const HOLO_SCALE = 0.46; // maps 78.5 Å dodecahedron (~36 units) cleanly inside the hologram beam!
  const BOX_D = boxInfo.boxVectorsA[0] * HOLO_SCALE;

  // Beat 2 · fixed physical cutoff (r_taglio = 1,0 nm), independent of the -d box size
  const PBC_R_CUT = 6.2;
  const PBC_WALL_INSET = 2.0; // reference atom → right (+X) face of the primary cell
  const PBC_NEIGHBOR_INSET = 1.8; // complementary atom → left (−X) face; 2,0 + 1,8 = 3,8 < 6,2: always inside the cutoff
  const CAP_ALPHA = Math.acos(PBC_WALL_INSET / PBC_R_CUT); // polar half-angle of the cap beyond the wall
  const CAP_RING_R = Math.sqrt(PBC_R_CUT * PBC_R_CUT - PBC_WALL_INSET * PBC_WALL_INSET);
  const CUT_Y = 2.2;
  const CUT_Z = 2.0;

  // Beat 3 · centre of the GROMACS rhombic dodecahedron in the water frame. GROMACS' xy-square
  // dodecahedron has face normals ±x, ±y, (±½, ±½, √½): the mid-range of the solvent along each normal,
  // solved in least squares (NᵀN = 2·I), gives the box centre — every water and ion then sits flush
  // inside the 12 rhombic faces (worst overhang 0,04 Å, i.e. the oxygen-wrapping tolerance).
  const boxCentre = ((): THREE.Vector3 => {
    const normals = [
      [1, 0, 0], [0, 1, 0],
      [0.5, 0.5, Math.SQRT1_2], [0.5, -0.5, Math.SQRT1_2], [-0.5, 0.5, Math.SQRT1_2], [-0.5, -0.5, Math.SQRT1_2],
    ];
    const c = new THREE.Vector3();
    for (const [nx, ny, nz] of normals) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const arr of [waterOw, naIons, clIons]) {
        for (let i = 0; i + 2 < arr.length; i += 3) {
          const d = arr[i] * nx + arr[i + 1] * ny + arr[i + 2] * nz;
          if (d < lo) lo = d;
          if (d > hi) hi = d;
        }
      }
      const mid = (lo + hi) / 2;
      c.x += (nx * mid) / 2;
      c.y += (ny * mid) / 2;
      c.z += (nz * mid) / 2;
    }
    return c;
  })();

  let room: HoloRoomHandle | null = null;
  let beatGroup: THREE.Group | null = null;

  // Beat 1 refs
  let dodecaObj: THREE.Group | null = null;
  let cubeObj: THREE.Group | null = null;
  let boxShapeT = 1; // 0 = cube, 1 = dodecahedron
  let volMetric: MetricCounterHandle | null = null;
  let watMetric: MetricCounterHandle | null = null;

  // Beat 2 refs (PBC lattice + particle wrap + cutoff complementary side + -d slider)
  let pbcGroup: THREE.Group | null = null;
  let pbcCells: THREE.Group[] = [];
  let pbcParticles: THREE.Mesh[] = [];
  let pbcGhosts: THREE.Mesh[] = [];
  let cutoffGroup: THREE.Group | null = null;
  let cutParts: {
    mainCap: THREE.Group;
    overflowCap: THREE.Group;
    overflowRing: THREE.Mesh;
    compCap: THREE.Group;
    compRing: THREE.Mesh;
    bAtom: THREE.Mesh;
    imgAtom: THREE.Mesh;
    oppAtom: THREE.Mesh;
    dashes: THREE.Group;
    lastHalf: number;
  } | null = null;
  let pbcMarginNm = 1.0;
  let pbcWrapPhase = 0;
  let pbcPaused = false;
  let showCutoff = true;

  // Beat 3 refs (Real 10,226 waters + 31 Na+ + 37 Cl-)
  let waterMesh: THREE.InstancedMesh | null = null;
  let naMesh: THREE.InstancedMesh | null = null;
  let clMesh: THREE.InstancedMesh | null = null;
  let waterVisible = false;
  let waterPopT = 0;
  let ionsVisible = false;
  let ionPopT = 0;
  let chargeMetric: MetricCounterHandle | null = null;
  // per-water base position (holo units, box-centred) and normalized height for the bottom→top cascade
  const nWaters = waterOw.length / 3;
  const waterBase = new Float32Array(nWaters * 3);
  const waterYNorm = new Float32Array(nWaters);
  {
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < nWaters; i++) {
      for (let d = 0; d < 3; d++) waterBase[i * 3 + d] = (waterOw[i * 3 + d] - boxCentre.getComponent(d)) * HOLO_SCALE;
      yMin = Math.min(yMin, waterBase[i * 3 + 1]);
      yMax = Math.max(yMax, waterBase[i * 3 + 1]);
    }
    for (let i = 0; i < nWaters; i++) waterYNorm[i] = (waterBase[i * 3 + 1] - yMin) / Math.max(yMax - yMin, 1e-6);
  }
  const wM4 = new THREE.Matrix4();
  const wPos = new THREE.Vector3();
  const wScale = new THREE.Vector3();
  const wQuat = new THREE.Quaternion();
  /** Cascade: waters materialize layer by layer from the bottom of the dodecahedron to the top. */
  const writeWaterCascade = (t: number): void => {
    if (!waterMesh) return;
    for (let i = 0; i < nWaters; i++) {
      const u = Math.min(1, Math.max(0, (t * 1.3 - waterYNorm[i]) / 0.3));
      const sc = Math.max(0.001, u * u * (3 - 2 * u));
      wPos.set(waterBase[i * 3], waterBase[i * 3 + 1] + (1 - sc) * 1.6, waterBase[i * 3 + 2]);
      wM4.compose(wPos, wQuat, wScale.set(sc, sc, sc));
      waterMesh.setMatrixAt(i, wM4);
    }
    waterMesh.instanceMatrix.needsUpdate = true;
  };

  const clearBeat = (ctx: AppContext): void => {
    if (beatGroup) {
      disposeDeep(beatGroup);
      beatGroup = null;
    }
    cutParts = null;
    dodecaObj = null;
    cubeObj = null;
    volMetric = null;
    watMetric = null;
    pbcGroup = null;
    pbcCells = [];
    pbcParticles = [];
    pbcGhosts = [];
    cutoffGroup = null;
    waterMesh = null;
    naMesh = null;
    clMesh = null;
    chargeMetric = null;
    ctx.hud.controlsSlot.replaceChildren();
    ctx.hud.mathSlot.replaceChildren();
  };

  const ensureRoom = (ctx: AppContext): HoloRoomHandle => {
    if (!room) {
      room = createHologramRoom();
      ctx.space.stageGroup.add(room.group);
    }
    ctx.space.deckGroup.visible = false;
    ctx.audio.playHologramHum(true);
    return room;
  };

  // Scale persistent 3HTB inside the hologram beam cleanly
  const setHoloProtein = (visible: boolean): void => {
    rig.setStandard3htb(visible, { showPanel: false, showSeq: false });
    if (visible) {
      rig.viewer.root.scale.setScalar(HOLO_SCALE);
      rig.viewer.root.position.set(0, 2, 0);
      rig.viewer.setSurfaceVisible(false);
      rig.viewer.setCartoonVisible(true);
      rig.viewer.setPocketVisible(false);
      rig.viewer.setInteractionsVisible(true, false);
    }
  };

  return {
    id: '04',
    shortLabel: '04',
    title: 'Scatola, acqua e ioni',
    stationName: 'Stanza Olografica PBC',
    mood: 'hologram',
    mount: (ctx) => {
      ensureRoom(ctx);
    },
    unmount: (ctx) => {
      clearBeat(ctx);
      ctx.setPlayPauseHandler(null);
      ctx.audio.playHologramHum(false);
      ctx.space.deckGroup.visible = true;
      if (room) {
        disposeDeep(room.group);
        room = null;
      }
      // Restore 3HTB default transform!
      rig.viewer.root.scale.setScalar(1);
      rig.viewer.root.position.set(0, 0, 0);
      rig.setStandard3htb(true);
    },
    update: (dt, elapsed) => {
      room?.update(dt, elapsed);

      // Beat 1 gentle spin of holographic containment boxes
      if (dodecaObj && cubeObj) {
        const rot = elapsed * 0.16;
        dodecaObj.rotation.y = rot;
        cubeObj.rotation.y = rot;
      }

      // Beat 2 live PBC particle wrapping across 3×3 lattice
      if (pbcGroup && pbcParticles.length > 0) {
        if (!pbcPaused) pbcWrapPhase = (pbcWrapPhase + dt * 0.36) % 1;
        const cellStep = 14 + pbcMarginNm * 9.5; // shrinks interactively as -d decreases!
        const half = cellStep * 0.5;
        // Particle crosses from -half to +half cleanly
        const px = -half + pbcWrapPhase * cellStep;
        const py = Math.sin(pbcWrapPhase * Math.PI * 2) * (half * 0.25);

        let idx = 0;
        for (let gx = -1; gx <= 1; gx++) {
          for (let gz = -1; gz <= 1; gz++) {
            const cell = pbcCells[idx];
            if (cell) {
              cell.position.set(gx * cellStep, 0, gz * cellStep);
              const s = cellStep / 23.5;
              cell.scale.setScalar(s);
            }
            const part = pbcParticles[idx];
            if (part) {
              part.position.set(gx * cellStep + px, py, gz * cellStep);
            }
            const ghost = pbcGhosts[idx];
            if (ghost) {
              ghost.position.set(gx * cellStep, 0, gz * cellStep);
              const clash = pbcMarginNm < 0.55;
              const mat = ghost.material as THREE.MeshStandardMaterial;
              mat.color.setHex(clash ? 0xec4647 : gx === 0 && gz === 0 ? 0x5fe3ff : 0x257de0);
              mat.emissive.setHex(clash ? 0x8b1618 : 0x0b3654);
              mat.opacity = gx === 0 && gz === 0 ? 0.85 : clash ? 0.65 : 0.35;
            }
            idx++;
          }
        }
        if (cutoffGroup && cutParts) {
          // r_taglio is a physical constant: the sphere NEVER scales with the box, only its placement follows the walls
          cutoffGroup.visible = showCutoff;
          if (Math.abs(cutParts.lastHalf - half) > 1e-4) {
            cutParts.lastHalf = half;
            const cx = half - PBC_WALL_INSET;
            cutParts.mainCap.position.set(cx, CUT_Y, CUT_Z);
            cutParts.overflowCap.position.set(cx, CUT_Y, CUT_Z);
            cutParts.overflowRing.position.set(half, CUT_Y, CUT_Z);
            cutParts.compCap.position.set(-half - PBC_WALL_INSET, CUT_Y, CUT_Z);
            cutParts.compRing.position.set(-half, CUT_Y, CUT_Z);
            cutParts.bAtom.position.set(cx, CUT_Y, CUT_Z);
            cutParts.imgAtom.position.set(half + PBC_NEIGHBOR_INSET, CUT_Y, CUT_Z);
            cutParts.oppAtom.position.set(-half + PBC_NEIGHBOR_INSET, CUT_Y, CUT_Z);
            // dashed connectors are rebuilt only when the -d slider moves the walls
            for (const ch of [...cutParts.dashes.children]) disposeDeep(ch);
            cutParts.dashes.add(
              createDashedLine(
                new THREE.Vector3(cx, CUT_Y, CUT_Z),
                new THREE.Vector3(half + PBC_NEIGHBOR_INSET, CUT_Y, CUT_Z),
                0xf472b6,
                0.16,
                0.45,
                0.28,
              ),
              createDashedLine(
                new THREE.Vector3(-half, CUT_Y, CUT_Z),
                new THREE.Vector3(-half + PBC_NEIGHBOR_INSET, CUT_Y, CUT_Z),
                0x00e6ac,
                0.14,
                0.4,
                0.25,
              ),
            );
          }
        }
      }

      // Beat 3 · step 1: bottom→top water cascade (gmx solvate)
      if (waterMesh) {
        const target = waterVisible ? 1 : 0;
        if (Math.abs(waterPopT - target) > 1e-3) {
          const rate = 1 / 1.1;
          waterPopT = target > waterPopT ? Math.min(target, waterPopT + dt * rate) : Math.max(target, waterPopT - dt * rate * 2.2);
          waterMesh.visible = waterPopT > 0.001;
          writeWaterCascade(waterPopT);
        }
      }

      // Beat 3 · step 2: ion pop-in (gmx genion)
      if (naMesh && clMesh) {
        const target = ionsVisible ? 1 : 0;
        if (Math.abs(ionPopT - target) > 0.01) {
          ionPopT += (target - ionPopT) * Math.min(1, dt * 6);
          const s = Math.max(0.001, ionPopT);
          naMesh.visible = ionPopT > 0.02;
          clMesh.visible = ionPopT > 0.02;
          naMesh.scale.setScalar(s);
          clMesh.scale.setScalar(s);
        }
      }
    },
    beats: [
      {
        id: 'scatola',
        title: 'Dodecaedro rombico vs cubo nell\'ologramma',
        subtitle: 'Stessa distanza di sicurezza (1,0 nm), −29% di volume e migliaia di acque in meno',
        bodyHtml:
          '<p>Benvenuti nella <strong>Stanza Olografica PBC</strong>: dal proiettore centrale vedete il complesso 3HTB+JZ4 ' +
          'racchiuso nel suo <strong>dodecaedro rombico</strong> (<code>342 nm³</code>) rispetto a un cubo equivalente ' +
          '(<code>484 nm³</code>).</p>' +
          '<p>Poiché una proteina globulare è quasi sferica, gli spigoli del cubo contengono acqua sprecata che rallenta il calcolo.</p>',
        presenterNote:
          'Ricordare la regola pratica: la scatola deve distare almeno r_taglio (1,0 nm) da ogni lato → distanza minima tra immagini periodiche ≥ 2,0 nm.',
        bombinaCmd: 'gmx editconf -f complex.gro -o box.gro -c -d 1.0 -bt dodecahedron',
        camera: pose([0, 12, 68], [0, 0, 0], 46),
        onEnter: (ctx) => {
          const r = ensureRoom(ctx);
          clearBeat(ctx);
          setHoloProtein(true);

          beatGroup = new THREE.Group();
          dodecaObj = buildRhombicDodecahedron(BOX_D, 0x5fe3ff);
          cubeObj = buildCubeFrame(BOX_D, 0xf47230, 0.045, 0.72);
          beatGroup.add(dodecaObj, cubeObj);
          r.holoStage.add(beatGroup);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          volMetric = createMetricCounter(strip, 'Volume', 'nm³', '#5fe3ff');
          watMetric = createMetricCounter(strip, 'Acque TIP3P', 'mol.', '#00b894');

          const syncBoxShape = (t: number): void => {
            boxShapeT = t;
            if (!dodecaObj || !cubeObj) return;
            dodecaObj.visible = t > 0.05;
            cubeObj.visible = t < 0.95;
            dodecaObj.scale.setScalar(0.85 + 0.15 * t);
            cubeObj.scale.setScalar(0.85 + 0.15 * (1 - t));
            const vol = boxInfo.cubeVolNm3 * (1 - t) + boxInfo.dodecaVolNm3 * t;
            const wat = Math.round(14450 * (1 - t) + boxInfo.waterCount * t);
            volMetric?.set(vol, 0);
            watMetric?.set(wat, 0);
          };

          const row = createBtnRow(ctx.hud.controlsSlot);
          createActionBtn(
            row,
            'Dodecaedro (342 nm³ · −29%)',
            () => {
              syncBoxShape(1);
              ctx.audio.playChordSuccess();
            },
            'accent',
          );
          createActionBtn(row, 'Confronta entrambi', () => {
            syncBoxShape(0.5);
            ctx.audio.playClick();
          });
          createActionBtn(row, 'Cubo (484 nm³)', () => {
            syncBoxShape(0);
            ctx.audio.playClick();
          });
          syncBoxShape(boxShapeT);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
      {
        id: 'pbc',
        title: 'Condizioni periodiche (PBC) e immagine minima',
        subtitle: 'Nessuna parete rigida: chi esce da destra rientra subito da sinistra',
        bodyHtml:
          '<p>Le <strong>PBC</strong> replicano la scatola all\'infinito: la particella arancione attraversa il bordo senza ' +
          'rimbalzare. Ogni atomo interagisce solo con la copia più vicina entro il raggio fisso <em>r<sub>taglio</sub></em> ' +
          '= 1,0 nm (<strong>convenzione dell\'immagine minima</strong>).</p>' +
          '<p>La sfera di taglio <span style="color:#00e6ac"><strong>verde</strong></span> che sborda nella cella adiacente ' +
          '(<span style="color:#f472b6"><strong>calotta rosa</strong></span>) rientra identica sul <strong>lato complementare ' +
          'opposto</strong> della cella principale (<span style="color:#00e6ac"><strong>calotta verde proiettata</strong></span>). ' +
          'Riduci <code>-d</code>: <em>r<sub>taglio</sub></em> resta costante mentre le scatole si restringono!</p>',
        presenterNote:
          'Abbassare lo slider del margine -d sotto 0,55 nm per innescare l\'allarme: se la proteina tocca la propria immagine periodica non stiamo più simulando una proteina diluita ma un cristallo.',
        camera: pose([0, 22, 62], [0, 1, 0], 46),
        onEnter: (ctx) => {
          const r = ensureRoom(ctx);
          clearBeat(ctx);
          setHoloProtein(false);
          pbcMarginNm = 1.0;
          pbcPaused = false;
          showCutoff = true;

          beatGroup = new THREE.Group();
          pbcGroup = new THREE.Group();
          beatGroup.add(pbcGroup);

          // Build 3x3 horizontal periodic lattice of holographic cells
          const baseCellSize = 23.5;
          for (let gx = -1; gx <= 1; gx++) {
            for (let gz = -1; gz <= 1; gz++) {
              const isCenter = gx === 0 && gz === 0;
              const cell = buildCubeFrame(
                baseCellSize,
                isCenter ? 0x5fe3ff : 0x257de0,
                isCenter ? 0.07 : 0.025,
                isCenter ? 0.95 : 0.35,
              );
              pbcCells.push(cell);
              pbcGroup.add(cell);

              // Stylized globular protein core inside each periodic copy
              const ghost = new THREE.Mesh(
                new THREE.IcosahedronGeometry(5.6, 2),
                new THREE.MeshStandardMaterial({
                  color: isCenter ? 0x5fe3ff : 0x257de0,
                  emissive: 0x0b3654,
                  emissiveIntensity: 0.45,
                  transparent: true,
                  opacity: isCenter ? 0.85 : 0.35,
                  roughness: 0.35,
                }),
              );
              pbcGhosts.push(ghost);
              pbcGroup.add(ghost);

              // Periodic wrapping particle inside each cell
              const part = new THREE.Mesh(
                new THREE.SphereGeometry(isCenter ? 1.15 : 0.85, 16, 12),
                new THREE.MeshStandardMaterial({
                  color: 0xf47230,
                  emissive: 0xf47230,
                  emissiveIntensity: isCenter ? 0.75 : 0.35,
                }),
              );
              pbcParticles.push(part);
              pbcGroup.add(part);
            }
          }

          // Fixed-radius cutoff sphere split into 3 exact spherical caps (Three.js polar axis +Y → world +X):
          //   emerald main part inside the primary cell, pink cap crossing into the +X neighbour cell,
          //   and the identical emerald cap projected back in through the complementary −X wall.
          cutoffGroup = new THREE.Group();
          const makeRotatedCap = (thetaStart: number, thetaLength: number, colorHex: number, fillOp: number, wireOp: number): THREE.Group => {
            const cap = new THREE.Group();
            const geo = new THREE.SphereGeometry(PBC_R_CUT, 32, 18, 0, Math.PI * 2, thetaStart, thetaLength);
            cap.add(
              new THREE.Mesh(
                geo,
                new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: fillOp, side: THREE.DoubleSide, depthWrite: false }),
              ),
              new THREE.Mesh(
                geo.clone(),
                new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: wireOp, wireframe: true, depthWrite: false }),
              ),
            );
            cap.rotation.z = -Math.PI / 2;
            return cap;
          };
          const makeWallRing = (colorHex: number): THREE.Mesh => {
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(CAP_RING_R, 0.09, 8, 64),
              new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 }),
            );
            ring.rotation.y = Math.PI / 2;
            return ring;
          };
          const atom = (r: number, colorHex: number, opacity = 1): THREE.Mesh =>
            new THREE.Mesh(
              new THREE.SphereGeometry(r, 16, 12),
              new THREE.MeshBasicMaterial({ color: colorHex, transparent: opacity < 1, opacity }),
            );
          cutParts = {
            mainCap: makeRotatedCap(CAP_ALPHA, Math.PI - CAP_ALPHA, 0x00e6ac, 0.11, 0.28),
            overflowCap: makeRotatedCap(0, CAP_ALPHA, 0xf472b6, 0.16, 0.42),
            overflowRing: makeWallRing(0xf472b6),
            compCap: makeRotatedCap(0, CAP_ALPHA, 0x00e6ac, 0.14, 0.36),
            compRing: makeWallRing(0x00e6ac),
            bAtom: atom(0.95, 0xf2a600),
            imgAtom: atom(0.9, 0xf472b6, 0.85),
            oppAtom: atom(1.05, 0x00e6ac),
            dashes: new THREE.Group(),
            lastHalf: -1,
          };
          cutoffGroup.add(
            cutParts.mainCap,
            cutParts.overflowCap,
            cutParts.overflowRing,
            cutParts.compCap,
            cutParts.compRing,
            cutParts.bAtom,
            cutParts.imgAtom,
            cutParts.oppAtom,
            cutParts.dashes,
          );
          pbcGroup.add(cutoffGroup);

          r.holoStage.add(beatGroup);

          const warnBox = createCallout(
            ctx.hud.controlsSlot,
            '<strong>Margine sicuro (-d = 1,0 nm):</strong> distanza fra immagini periodiche ≥ 2,0 nm (> 2 × r<sub>taglio</sub>).',
            'ok',
          );
          createSlider(
            ctx.hud.controlsSlot,
            'Margine scatola (-d)',
            0.30,
            1.20,
            0.05,
            1.0,
            (v) => `${v.toFixed(2)} nm${v < 0.55 ? ' · CRISTALLO!' : ''}`,
            (v) => {
              pbcMarginNm = v;
              if (v < 0.55) {
                ctx.audio.playWarning();
                warnBox.className = 'ctrl-callout tone-warn';
                warnBox.innerHTML =
                  '<strong>STAI SIMULANDO UN CRISTALLO!</strong> Con <code>-d &lt; 0,55 nm</code> la proteina interagisce con la propria immagine periodica.';
              } else {
                warnBox.className = 'ctrl-callout tone-ok';
                warnBox.innerHTML =
                  `<strong>Margine sicuro (-d = ${v.toFixed(2)} nm):</strong> nessuna auto-interazione attraverso i bordi PBC.`;
              }
            },
          );
          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(row, 'Sfera r_taglio & lato opposto', true, (v) => {
            showCutoff = v;
            ctx.audio.playClick();
          });
          createActionBtn(row, 'Pausa / Riprendi', () => {
            pbcPaused = !pbcPaused;
            ctx.audio.playClick();
          });
          ctx.setPlayPauseHandler(() => {
            pbcPaused = !pbcPaused;
            ctx.audio.playClick();
          });
        },
        onExit: (ctx) => {
          ctx.setPlayPauseHandler(null);
          clearBeat(ctx);
        },
      },
      {
        id: 'solvatazione',
        title: 'Solvatazione (10 226 acque TIP3P) e ioni 0,15 M NaCl',
        subtitle: 'Prima riempiamo il dodecaedro d’acqua, poi neutralizziamo (+6 e → 0 e)',
        bodyHtml:
          '<p><code>gmx solvate</code> riempie il dodecaedro rombico con <strong>10 294 molecole d\'acqua TIP3P</strong> ' +
          'adattate esattamente alla geometria della cella.</p>' +
          '<p>Prima dell\'elettrostatica PME la carica netta deve essere <strong>zero</strong>: <code>gmx genion</code> ' +
          'sostituisce 68 acque con <strong>31 Na⁺</strong> (viola) e <strong>37 Cl⁻</strong> (verde) → ' +
          '<strong>10 226 acque</strong> e forza ionica <code>0,15 M</code>.</p>',
        presenterNote:
          'Far notare lo slider di trasparenza del solvente: solo l\'8% degli atomi simulati appartiene a proteina e ligando, il 92% è acqua!',
        bombinaCmd:
          'gmx solvate -cp box.gro -cs spc216.gro -o solv.gro -p topol.top\n' +
          'gmx grompp -f ../mdp/ions.mdp -c solv.gro -p topol.top -o ions.tpr -maxwarn 1\n' +
          'printf "SOL\\n" | gmx genion -s ions.tpr -o solv_ions.gro -p topol.top -pname NA -nname CL -neutral -conc 0.15',
        camera: pose([0, 14, 66], [0, 1, 0], 46),
        onEnter: (ctx) => {
          const r = ensureRoom(ctx);
          clearBeat(ctx);
          setHoloProtein(true);
          // same box-centring shift as the solvent, so protein, waters and ions keep their GROMACS geometry
          rig.viewer.root.position.set(-boxCentre.x * HOLO_SCALE, 2 - boxCentre.y * HOLO_SCALE, -boxCentre.z * HOLO_SCALE);
          waterVisible = false;
          waterPopT = 0;
          ionsVisible = false;
          ionPopT = 0;

          beatGroup = new THREE.Group();
          // GROMACS xy-square dodecahedron = our rhombic dodecahedron rotated 45° about Z
          const cage = buildRhombicDodecahedron(BOX_D, 0x38bdf8);
          cage.rotation.z = Math.PI / 4;
          beatGroup.add(cage);

          // 10,226 real TIP3P water oxygens in 1 GPU InstancedMesh (start empty: box.gro)
          const wGeo = new THREE.SphereGeometry(0.32, 6, 5);
          const wMat = new THREE.MeshBasicMaterial({
            color: 0x67d8ff,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
          });
          waterMesh = new THREE.InstancedMesh(wGeo, wMat, nWaters);
          waterMesh.frustumCulled = false;
          writeWaterCascade(0);
          waterMesh.visible = false;
          beatGroup.add(waterMesh);

          // 31 Na+ (violet) + 37 Cl- (emerald)
          const dummy = new THREE.Object3D();
          const buildIonMesh = (arr: Float32Array, color: number, radius: number): THREE.InstancedMesh => {
            const count = arr.length / 3;
            const mesh = new THREE.InstancedMesh(
              new THREE.SphereGeometry(radius, 12, 10),
              new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.25 }),
              count,
            );
            for (let i = 0; i < count; i++) {
              dummy.position.set(
                (arr[i * 3] - boxCentre.x) * HOLO_SCALE,
                (arr[i * 3 + 1] - boxCentre.y) * HOLO_SCALE,
                (arr[i * 3 + 2] - boxCentre.z) * HOLO_SCALE,
              );
              dummy.scale.setScalar(1);
              dummy.updateMatrix();
              mesh.setMatrixAt(i, dummy.matrix);
            }
            mesh.instanceMatrix.needsUpdate = true;
            mesh.visible = false;
            mesh.scale.setScalar(0.001);
            return mesh;
          };
          naMesh = buildIonMesh(naIons, 0xa78bfa, 0.85);
          clMesh = buildIonMesh(clIons, 0x00e6ac, 0.98);
          beatGroup.add(naMesh, clMesh);
          r.holoStage.add(beatGroup);

          const strip = document.createElement('div');
          strip.className = 'metric-strip';
          ctx.hud.mathSlot.append(strip);
          const watCountMetric = createMetricCounter(strip, 'Acque TIP3P', 'mol.', '#5fe3ff');
          chargeMetric = createMetricCounter(strip, 'Carica netta', 'e', '#ff6b6b');
          const ionMetric = createMetricCounter(strip, 'Ioni Na⁺ / Cl⁻', 'tot.', '#a78bfa');
          const setCounters = (waters: number, charge: number, ions: number): void => {
            watCountMetric.set(waters, 0);
            chargeMetric?.set(charge, 0);
            chargeMetric?.element.style.setProperty('--math-accent', charge === 0 ? '#3ddc97' : '#ff6b6b');
            ionMetric.set(ions, 0);
          };
          setCounters(0, 6, 0);

          const STATUS_EMPTY =
            '<strong>Scatola vuota (box.gro):</strong> 3HTB + JZ4 (carica netta <strong>+6 e</strong>). Premi il passo 1 per riempire il dodecaedro con acqua TIP3P.';
          const STATUS_WATER =
            '<strong>Solvatazione completata (solv.gro):</strong> 10 294 acque TIP3P riempiono esattamente il dodecaedro. Carica ancora <strong>+6 e</strong> — ora aggiungi gli ioni!';
          const STATUS_IONS =
            '<strong>Sistema pronto e neutro (solv_ions.gro):</strong> 68 acque sostituite da <strong>31 Na⁺</strong> (viola) + <strong>37 Cl⁻</strong> (verde) → 10 226 acque, 0,15 M NaCl, carica <strong>0 e</strong> (33 382 atomi).';
          const solvStatus = createCallout(ctx.hud.controlsSlot, STATUS_EMPTY, 'info');
          const setStatus = (html: string, tone: 'info' | 'ok'): void => {
            solvStatus.className = `ctrl-callout tone-${tone}`;
            solvStatus.innerHTML = html;
          };

          const row = createBtnRow(ctx.hud.controlsSlot);
          let btnIons: { btn: HTMLButtonElement; setActive(v: boolean): void } | null = null;
          const opacitySlider = createSlider(
            ctx.hud.controlsSlot,
            'Trasparenza solvente TIP3P',
            0.05,
            0.55,
            0.02,
            0.24,
            (v) => `${Math.round(v * 100)}%`,
            (v) => {
              if (waterMesh) (waterMesh.material as THREE.MeshBasicMaterial).opacity = v;
            },
          );
          opacitySlider.input.disabled = true;
          createToggleBtn(
            row,
            '1. Aggiungi acqua TIP3P (solvate)',
            false,
            (on) => {
              waterVisible = on;
              opacitySlider.input.disabled = !on;
              if (btnIons) btnIons.btn.disabled = !on;
              if (on) {
                ctx.audio.playChordSuccess();
                setCounters(10294, 6, 0);
                setStatus(STATUS_WATER, 'info');
              } else {
                ctx.audio.playClick();
                ionsVisible = false;
                btnIons?.setActive(false);
                setCounters(0, 6, 0);
                setStatus(STATUS_EMPTY, 'info');
              }
            },
            'accent',
          );
          btnIons = createToggleBtn(
            row,
            '2. Aggiungi 0,15 M NaCl (genion)',
            false,
            (on) => {
              ionsVisible = on;
              if (on) {
                ctx.audio.playChordSuccess();
                setCounters(boxInfo.waterCount, 0, boxInfo.naCount + boxInfo.clCount);
                setStatus(STATUS_IONS, 'ok');
              } else {
                ctx.audio.playClick();
                setCounters(10294, 6, 0);
                setStatus(STATUS_WATER, 'info');
              }
            },
            'accent',
          );
          btnIons.btn.disabled = true;
          btnIons.btn.title = 'Prima riempi la scatola d’acqua con gmx solvate';
          // slider sits below the two sequential steps
          ctx.hud.controlsSlot.append(opacitySlider.root);
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
