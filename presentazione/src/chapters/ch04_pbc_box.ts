/**
 * Chapter 04 — Stanza Olografica PBC (FEATURED CENTERPIECE):
 *   Displayed inside a custom 3D circular starship laboratory room, projected upward
 *   from a central holographic emitter pedestal with volumetric scanline cone & dust motes!
 *
 *   Beat 1: Cube (484 nm³) <-> Rhombic Dodecahedron (342 nm³, -29%) interactive holographic morph
 *   Beat 2: Connected 3×3×1 holographic PBC lattice, Minimum Image particle wrapping,
 *           cutoff sphere illuminating complementary opposite-side atoms, and `-d` crystal-trap slider
 *   Beat 3: Real 10,226 translucent TIP3P waters + interactive `genion` (31 Na+ & 37 Cl-, +6 -> 0 e)
 */
import * as THREE from 'three';
import type { AppContext, ChapterDef } from '../engine/StoryEngine';
import { createDashedLine, disposeObject } from '../mol/primitives';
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

  // Curved dark-titanium circular chamber wall
  const wallGeo = new THREE.CylinderGeometry(96, 96, 78, 56, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    roughness: 0.72,
    metalness: 0.52,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = FLOOR_Y + 39;
  group.add(wall);

  // Subtle horizontal glowing datum rings on the chamber wall
  for (const [ry, op] of [[FLOOR_Y + 6, 0.35], [FLOOR_Y + 26, 0.22], [FLOOR_Y + 52, 0.25]]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(95.2, 0.22, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: op }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // 16 vertical architectural chamber ribs around perimeter
  const ribGeo = new THREE.BoxGeometry(1.1, 76, 2.2);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x16243d, roughness: 0.55, metalness: 0.65 });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, ribMat);
    rib.position.set(Math.cos(ang) * 94.5, FLOOR_Y + 38, Math.sin(ang) * 94.5);
    rib.rotation.y = -ang;
    group.add(rib);
  }

  // Circular lab floor + subtle ceiling cap
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(96, 64),
    new THREE.MeshStandardMaterial({ color: 0x08101e, roughness: 0.8, metalness: 0.45 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(96, 48),
    new THREE.MeshBasicMaterial({ color: 0x050a14, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = FLOOR_Y + 78;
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
  let pbcMarginNm = 1.0;
  let pbcWrapPhase = 0;
  let pbcPaused = false;
  let showCutoff = true;

  // Beat 3 refs (Real 10,226 waters + 31 Na+ + 37 Cl-)
  let waterMesh: THREE.InstancedMesh | null = null;
  let naMesh: THREE.InstancedMesh | null = null;
  let clMesh: THREE.InstancedMesh | null = null;
  let ionsVisible = false;
  let ionPopT = 0;
  let chargeMetric: MetricCounterHandle | null = null;

  const clearBeat = (ctx: AppContext): void => {
    if (beatGroup) {
      beatGroup.removeFromParent();
      disposeObject(beatGroup);
      beatGroup = null;
    }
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
        room.group.removeFromParent();
        disposeObject(room.group);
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
        if (cutoffGroup) {
          cutoffGroup.visible = showCutoff;
          cutoffGroup.scale.setScalar(cellStep / 23.5);
        }
      }

      // Beat 3 gentle ion pop-in animation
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
          'rimbalzare. Ogni atomo interagisce solo con la copia più vicina entro il raggio <em>r<sub>taglio</sub></em> ' +
          '(<strong>convenzione dell\'immagine minima</strong>).</p>' +
          '<p>Osserva come la sfera di taglio di un atomo vicino al bordo influenzi anche gli <strong>atomi sul lato ' +
          'opposto</strong> della cella!</p>',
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

          // Cutoff sphere on right boundary atom illuminating complementary left-side atoms!
          cutoffGroup = new THREE.Group();
          const bPos = new THREE.Vector3(9.4, 2.2, 2.0);
          const oppPos = new THREE.Vector3(-9.6, 2.2, 2.0); // complementary side inside primary cell
          const imgPos = new THREE.Vector3(13.9, 2.2, 2.0); // image just across right wall

          const bAtom = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 16, 12),
            new THREE.MeshBasicMaterial({ color: 0xf2a600 }),
          );
          bAtom.position.copy(bPos);

          const cSphere = new THREE.Mesh(
            new THREE.SphereGeometry(6.8, 28, 18),
            new THREE.MeshBasicMaterial({
              color: 0x00b894,
              transparent: true,
              opacity: 0.18,
              wireframe: true,
            }),
          );
          cSphere.position.copy(bPos);

          // Highlighted atom on opposite complementary wall + its periodic image inside cutoff!
          const oppAtom = new THREE.Mesh(
            new THREE.SphereGeometry(1.05, 16, 12),
            new THREE.MeshBasicMaterial({ color: 0x00e6ac }),
          );
          oppAtom.position.copy(oppPos);
          const imgAtom = new THREE.Mesh(
            new THREE.SphereGeometry(0.9, 16, 12),
            new THREE.MeshBasicMaterial({ color: 0x00e6ac, transparent: true, opacity: 0.65 }),
          );
          imgAtom.position.copy(imgPos);

          cutoffGroup.add(
            bAtom,
            cSphere,
            oppAtom,
            imgAtom,
            createDashedLine(bPos, imgPos, 0x00e6ac, 0.18, 0.5, 0.3),
            createDashedLine(oppPos, new THREE.Vector3(-11.75, 2.2, 2.0), 0x00e6ac, 0.14, 0.45, 0.3),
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
        title: '10 226 acque TIP3P e neutralizzazione 0,15 M NaCl',
        subtitle: 'Dalla proteina carica (+6 e) al sistema fisiologico neutro (33 382 atomi)',
        bodyHtml:
          '<p><code>gmx solvate</code> riempie il dodecaedro con <strong>10 226 molecole d\'acqua TIP3P</strong> ' +
          '(rappresentate semitrasparenti attorno a 3HTB).</p>' +
          '<p>Prima dell\'elettrostatica PME la carica netta deve essere <strong>zero</strong>: <code>gmx genion</code> ' +
          'sostituisce 68 acque con <strong>31 Na⁺</strong> (viola) e <strong>37 Cl⁻</strong> (verde) portando la forza ' +
          'ionica a <code>0,15 M</code>.</p>',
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
          ionsVisible = false;
          ionPopT = 0;

          beatGroup = new THREE.Group();
          beatGroup.add(buildRhombicDodecahedron(BOX_D, 0x38bdf8));

          // 10,226 real TIP3P water oxygens in 1 GPU InstancedMesh!
          const nW = waterOw.length / 3;
          const wGeo = new THREE.SphereGeometry(0.32, 6, 5);
          const wMat = new THREE.MeshBasicMaterial({
            color: 0x67d8ff,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
          });
          waterMesh = new THREE.InstancedMesh(wGeo, wMat, nW);
          const dummy = new THREE.Object3D();
          for (let i = 0; i < nW; i++) {
            dummy.position.set(
              waterOw[i * 3] * HOLO_SCALE,
              waterOw[i * 3 + 1] * HOLO_SCALE,
              waterOw[i * 3 + 2] * HOLO_SCALE,
            );
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            waterMesh.setMatrixAt(i, dummy.matrix);
          }
          waterMesh.instanceMatrix.needsUpdate = true;
          beatGroup.add(waterMesh);

          // 31 Na+ (violet) + 37 Cl- (emerald)
          const buildIonMesh = (arr: Float32Array, color: number, radius: number): THREE.InstancedMesh => {
            const count = arr.length / 3;
            const mesh = new THREE.InstancedMesh(
              new THREE.SphereGeometry(radius, 12, 10),
              new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.25 }),
              count,
            );
            for (let i = 0; i < count; i++) {
              dummy.position.set(arr[i * 3] * HOLO_SCALE, arr[i * 3 + 1] * HOLO_SCALE, arr[i * 3 + 2] * HOLO_SCALE);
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
          chargeMetric = createMetricCounter(strip, 'Carica netta', 'e', '#ff6b6b');
          chargeMetric.set(6, 0);
          const ionMetric = createMetricCounter(strip, 'Ioni Na⁺ / Cl⁻', 'tot.', '#a78bfa');
          ionMetric.set(0, 0);

          createSlider(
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
          const row = createBtnRow(ctx.hud.controlsSlot);
          createToggleBtn(
            row,
            'Aggiungi 0,15 M NaCl (genion)',
            false,
            (on) => {
              ionsVisible = on;
              if (on) {
                ctx.audio.playChordSuccess();
                chargeMetric?.set(0, 0);
                ionMetric.set(boxInfo.naCount + boxInfo.clCount, 0);
              } else {
                ctx.audio.playClick();
                chargeMetric?.set(6, 0);
                ionMetric.set(0, 0);
              }
            },
            'accent',
          );
        },
        onExit: (ctx) => clearBeat(ctx),
      },
    ],
  };
}
