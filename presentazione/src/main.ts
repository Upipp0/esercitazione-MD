/**
 * Missione Bombina-IV — M1 shell: persistent starship lab (SpaceScene),
 * procedural audio (AudioEngine), smoked-glass HUD (HudShell) and the
 * chapter/beat camera rail (StoryEngine) with 11 station placeholders.
 * The decoded 3HTB specimen stays mounted on `space.stageGroup`.
 */
import './style.css';
import * as THREE from 'three';

import htb3Raw from './data/3htb_crystal.json';
import jz4Raw from './data/jz4_full.json';
import { SURFACES } from './data/surfaces_b64';
import { decodeSurface } from './data/decode';
import type { Htb3CrystalData, Jz4FullData, SurfacesBundle } from './data/types';

import { SpaceScene } from './engine/SpaceScene';
import { AudioEngine } from './engine/AudioEngine';
import { StoryEngine } from './engine/StoryEngine';
import type { CameraPose, ChapterDef } from './engine/StoryEngine';
import { HudShell } from './ui/HudShell';

// ----------------------------------------------------------------------------- data
const htb3 = htb3Raw as unknown as Htb3CrystalData;
const jz4 = jz4Raw as unknown as Jz4FullData;
const surfaces = SURFACES as unknown as SurfacesBundle;

const COLORS = {
  backbone: '#c4c9d4',
  jz4: '#f47230',
  mutated: '#257de0',
  surface: '#7fb2ff',
} as const;

// ----------------------------------------------------------------------------- engines
const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const space = new SpaceScene(app);
const audio = new AudioEngine();
const hud = new HudShell(document.body);

// ----------------------------------------------------------------------------- specimen (3HTB + JZ4)
function buildSpecimen(): THREE.Group {
  const molecule = new THREE.Group();
  molecule.name = 'specimen-3htb';

  // Cα backbone tube
  const caPoints = htb3.residues.map((r) => new THREE.Vector3(r.ca[0], r.ca[1], r.ca[2]));
  const caCurve = new THREE.CatmullRomCurve3(caPoints, false, 'centripetal');
  molecule.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(caCurve, caPoints.length * 6, 0.32, 8, false),
      new THREE.MeshStandardMaterial({ color: COLORS.backbone, roughness: 0.45, metalness: 0.05 }),
    ),
  );

  const sphereCloud = (points: THREE.Vector3[], radii: number[], color: string): THREE.InstancedMesh => {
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
  };

  // JZ4 (already expressed in the centred 3HTB frame)
  molecule.add(
    sphereCloud(
      jz4.atoms.map((a) => new THREE.Vector3(a.inProt[0], a.inProt[1], a.inProt[2])),
      jz4.atoms.map((a) => (a.elem === 'H' ? 0.32 : 0.62)),
      COLORS.jz4,
    ),
  );

  // Mutated residues (Ala99, Gln102)
  const mutatedIds = new Set(htb3.mutations.map((mu) => mu.id));
  const mutPoints: THREE.Vector3[] = [];
  const c = htb3.atoms.coords;
  htb3.atoms.resId.forEach((rid, i) => {
    if (mutatedIds.has(rid)) mutPoints.push(new THREE.Vector3(c[3 * i], c[3 * i + 1], c[3 * i + 2]));
  });
  molecule.add(sphereCloud(mutPoints, mutPoints.map(() => 0.55), COLORS.mutated));

  // Translucent Fresnel Connolly surface
  try {
    const surf = decodeSurface(surfaces.htb3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(surf.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(surf.indices, 1));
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
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const surfaceMesh = new THREE.Mesh(geo, fresnel);
    surfaceMesh.renderOrder = 1;
    molecule.add(surfaceMesh);
  } catch (err) {
    console.warn('[Bombina-IV] superficie 3HTB non decodificata', err);
  }
  return molecule;
}

space.stageGroup.add(buildSpecimen());

// JZ4 centroid → pocket camera target
const pocketVec = new THREE.Vector3();
for (const a of jz4.atoms) pocketVec.add(new THREE.Vector3(a.inProt[0], a.inProt[1], a.inProt[2]));
pocketVec.multiplyScalar(1 / Math.max(jz4.atoms.length, 1));
const P: [number, number, number] = [pocketVec.x, pocketVec.y, pocketVec.z];

const pose = (pos: [number, number, number], target: [number, number, number] = [0, 0, 0], fov?: number): CameraPose => ({
  pos,
  target,
  fov,
});
const nearPocket = (dx: number, dy: number, dz: number): [number, number, number] => [P[0] + dx, P[1] + dy, P[2] + dz];

// ----------------------------------------------------------------------------- stations
const chapters: ChapterDef[] = [
  {
    id: 'intro',
    shortLabel: 'Intro',
    title: 'Briefing di missione',
    stationName: 'Ponte di Osservazione',
    mood: 'bridge',
    beats: [
      {
        id: 'benvenuti',
        title: 'Benvenuti a bordo della Bombina-IV',
        subtitle: 'Dinamica molecolare del lisozima T4 L99A/M102Q con il ligando JZ4',
        bodyHtml:
          '<p>Davanti a voi galleggia il <strong>lisozima T4</strong> (PDB <code>3HTB</code>) con il ligando <em>JZ4</em> ' +
          '(arancione) nella cavità idrofobica e i residui mutati <strong>Ala99</strong> e <strong>Gln102</strong> (blu).</p>' +
          '<p>In quattro ore percorreremo l\'intera pipeline GROMACS: dalla struttura cristallografica a 5 ns di traiettoria.</p>',
        presenterNote:
          'Presentare la missione: domanda guida «L\'ossidrile di JZ4 trova davvero la Gln102?». Mostrare i comandi da tastiera e il controllo audio.',
        camera: pose([0, 10, 76]),
      },
      {
        id: 'comandi',
        title: 'Come si naviga',
        bodyHtml:
          '<ul><li><code>←</code>/<code>→</code> passo precedente / successivo, <code>Shift</code> per saltare stazione</li>' +
          '<li><code>R</code> riallinea la vista · <code>L</code> modalità aula · <code>M</code> musica</li>' +
          '<li><code>P</code> note del relatore · <code>C</code> comando da eseguire su Bombina</li></ul>' +
          '<p>Trascinate per ruotare il campione, rotella per lo zoom.</p>',
        presenterNote: 'Far provare agli studenti la rotazione libera: il volo di camera si interrompe appena si trascina.',
        camera: pose([-46, 22, 52]),
      },
    ],
  },
  {
    id: '00',
    shortLabel: '00',
    title: 'Prima di iniziare',
    stationName: 'Banco di Calibrazione',
    mood: 'bridge',
    beats: [
      {
        id: 'bombina',
        title: 'Calibrazione del campo di forze',
        bodyHtml:
          '<p>Accesso a <strong>Bombina</strong> (16 core, AVX-512, nessuna GPU) e caricamento di GROMACS.</p>' +
          '<p>La dinamica molecolare integra le equazioni di Newton: le forze sono il gradiente negativo del potenziale ' +
          '<em>V(r)</em> definito dal campo di forze.</p>',
        presenterNote: 'Spiegare perché useremo sempre -nt 2: 30 studenti condividono la stessa macchina.',
        bombinaCmd: 'module use /modules\nmodule load gromacs/2026.2\ngmx --version | head -20',
        camera: pose([38, 14, 62]),
      },
    ],
  },
  {
    id: '01',
    shortLabel: '01',
    title: 'La struttura di partenza',
    stationName: 'Scanner Cristallografico',
    mood: 'scanner',
    beats: [
      {
        id: 'pdb',
        title: 'Scansione di 3HTB',
        bodyHtml:
          '<p>Il file PDB contiene 1364 atomi di proteina, acque cristallografiche, <code>PO4</code>, <code>BME</code> e il ligando.</p>' +
          '<p>Teniamo proteina e JZ4, scartiamo il resto e risolviamo le conformazioni alternative (<code>altLoc</code>).</p>',
        presenterNote: 'Far notare la cavità idrofobica sotto la superficie traslucida.',
        bombinaCmd: "cd ~/esercitazione-MD/run\ncp ../input/3HTB.pdb .\ngrep -c '^ATOM' 3HTB.pdb\ngrep '^HETATM' 3HTB.pdb | cut -c18-20 | sort | uniq -c",
        camera: pose([0, 58, 48]),
      },
      {
        id: 'cavita',
        title: 'La cavità di Ala99 e Gln102',
        bodyHtml:
          '<p>Le mutazioni <strong>L99A</strong> e <strong>M102Q</strong> creano una tasca polare in cui si inserisce JZ4.</p>',
        presenterNote: 'Zoom sulla tasca: arancione = JZ4, blu = residui mutati.',
        camera: pose(nearPocket(18, 10, 26), P, 40),
      },
    ],
  },
  {
    id: '02',
    shortLabel: '02',
    title: 'La topologia della proteina',
    stationName: 'Sala Topologia',
    mood: 'topology',
    beats: [
      {
        id: 'pdb2gmx',
        title: 'pdb2gmx e topol.top',
        bodyHtml:
          '<p><code>gmx pdb2gmx</code> aggiunge gli idrogeni, assegna i parametri <em>amber99sb-ildn</em> e scrive ' +
          '<code>topol.top</code> con le direttive <code>[ atoms ]</code>, <code>[ bonds ]</code>, <code>[ angles ]</code>, <code>[ dihedrals ]</code>.</p>',
        presenterNote: 'Carica netta della proteina: +6 e. Ricordare l\'accoppiamento campo di forze / modello d\'acqua (tip3p).',
        bombinaCmd:
          'gmx pdb2gmx -f protein.pdb \\\n            -o protein_processed.gro \\\n            -p topol.top \\\n            -i posre.itp \\\n            -ff amber99sb-ildn \\\n            -water tip3p',
        camera: pose([-58, 8, 44]),
      },
    ],
  },
  {
    id: '03',
    shortLabel: '03',
    title: 'Inserire il ligando',
    stationName: 'Fucina del Ligando',
    mood: 'forge',
    beats: [
      {
        id: 'jz4',
        title: 'Forgiare JZ4',
        bodyHtml:
          '<p>Dai 10 atomi pesanti cristallografici Open Babel aggiunge gli idrogeni; <em>acpype</em> con GAFF2 e cariche AM1-BCC ' +
          'genera la topologia del ligando.</p><p>L\'ordine degli <code>#include</code> in <code>topol.top</code> è decisivo.</p>',
        presenterNote: 'Errore tipico: [ atomtypes ] dopo [ moleculetype ] → «Atomtype c3 not found».',
        bombinaCmd: 'obabel -ipdb jz4_crystal.pdb -omol2 -O jz4_h.mol2 -h\nacpype -i jz4_h.mol2 -b JZ4 -n 0 -a gaff2 -c bcc',
        camera: pose(nearPocket(-20, 6, 24), P, 38),
      },
    ],
  },
  {
    id: '04',
    shortLabel: '04',
    title: 'Scatola, acqua e ioni',
    stationName: 'Stanza Olografica PBC',
    mood: 'hologram',
    beats: [
      {
        id: 'box',
        title: 'Contenimento periodico',
        bodyHtml:
          '<p>Il complesso viene centrato in un <strong>dodecaedro rombico</strong> a 1.0 nm dai bordi, riempito di acqua TIP3P ' +
          'e neutralizzato con ioni Na⁺/Cl⁻.</p>',
        presenterNote: 'Dodecaedro vs cubo: circa −29% di volume, migliaia di acque in meno.',
        bombinaCmd:
          'gmx editconf -f complex.gro -o box.gro -c -d 1.0 -bt dodecahedron\ngmx solvate -cp box.gro -cs spc216.gro -o solv.gro -p topol.top\ngmx grompp -f ../mdp/ions.mdp -c solv.gro -p topol.top -o ions.tpr -maxwarn 1',
        camera: pose([0, 34, 70]),
      },
    ],
  },
  {
    id: '05',
    shortLabel: '05',
    title: 'Minimizzazione dell\'energia',
    stationName: 'Nucleo Energetico',
    mood: 'energy',
    beats: [
      {
        id: 'em',
        title: 'Discesa più ripida',
        bodyHtml:
          '<p>La minimizzazione (steepest descent) elimina i contatti troppo stretti finché la forza massima scende sotto ' +
          '<code>1000 kJ mol⁻¹ nm⁻¹</code>. Le interazioni elettrostatiche a lungo raggio sono trattate con PME.</p>',
        presenterNote: 'Esempio reale: il clash SOL–Lys48 passa da 1.74 Å a 2.86 Å.',
        bombinaCmd: 'gmx grompp -f ../mdp/em.mdp -c solv_ions.gro -p topol.top -o em.tpr\ngmx mdrun -deffnm em -nt 2',
        camera: pose([52, -6, 50]),
      },
    ],
  },
  {
    id: '06',
    shortLabel: '06',
    title: 'Equilibratura',
    stationName: 'Camera Termo-Barica',
    mood: 'thermal',
    beats: [
      {
        id: 'nvt-npt',
        title: 'NVT e NPT',
        bodyHtml:
          '<p>Con proteina e ligando trattenuti da restrizioni di posizione, il solvente si assesta: prima a temperatura costante ' +
          '(<em>v-rescale</em>, NVT), poi anche a pressione costante (<em>c-rescale</em>, NPT).</p>',
        presenterNote: 'Mostrare le fluttuazioni di temperatura (±3 K) e la densità finale.',
        bombinaCmd:
          'gmx grompp -f ../mdp/nvt.mdp -c em.gro -r em.gro -p topol.top -n index.ndx -o nvt.tpr\ngmx mdrun -deffnm nvt -nt 2',
        camera: pose([-40, 26, -58]),
      },
    ],
  },
  {
    id: '07',
    shortLabel: '07',
    title: 'Produzione e prestazioni',
    stationName: 'Console Integratore',
    mood: 'warp',
    beats: [
      {
        id: 'md',
        title: 'Pronti al salto',
        bodyHtml:
          '<p>L\'integratore leap-frog avanza di <code>2 fs</code> per passo: 2 500 000 passi per 5 ns di produzione.</p>' +
          '<p>Premete <code>→</code> per il salto nell\'iperspazio verso l\'osservatorio della traiettoria.</p>',
        presenterNote: 'Attenzione a -ntomp senza -nt: 16 rank × 2 thread = 32 thread sulla macchina condivisa.',
        bombinaCmd: 'gmx grompp -f ../mdp/md.mdp -c npt.gro -t npt.cpt -p topol.top -n index.ndx -o md.tpr\ngmx mdrun -deffnm md -nt 2',
        camera: pose([0, 6, 72]),
      },
    ],
  },
  {
    id: '08',
    shortLabel: '08',
    title: 'Analisi della traiettoria',
    stationName: 'Osservatorio 5 ns',
    mood: 'observatory',
    warpBefore: true,
    beats: [
      {
        id: 'pbc',
        title: 'Arrivo all\'osservatorio',
        bodyHtml:
          '<p>5 ns dopo: ricomponiamo le molecole spezzate dalle condizioni periodiche e centriamo la proteina prima di ogni analisi.</p>',
        presenterNote: 'Senza -pbc mol -center l\'RMSD mostra salti artificiali.',
        bombinaCmd:
          "printf 'Protein\\nSystem\\n' | gmx trjconv -s analysis/pl.tpr -f md.xtc \\\n       -o analysis/traj.xtc -pbc mol -center",
        camera: pose([30, 20, 60]),
      },
      {
        id: 'rmsd',
        title: 'RMSD e legame a idrogeno',
        bodyHtml:
          '<p>RMSD dello scheletro e di JZ4, RMSF per residuo e occupazione del legame a idrogeno con <strong>Gln102</strong>.</p>',
        presenterNote: 'Confrontare 250 ps (38%) e 5 ns (61%) di occupazione.',
        bombinaCmd:
          "printf 'Backbone\\nJZ4\\n' | gmx rms -s analysis/pl.tpr -f analysis/traj.xtc \\\n        -o analysis/rmsd_jz4.xvg -tu ns",
        camera: pose(nearPocket(-14, 16, 28), P, 42),
      },
    ],
  },
  {
    id: 'extra',
    shortLabel: 'Extra',
    title: 'Modellazione molecolare',
    stationName: 'Cupola di Bio-Modellazione',
    mood: 'dome',
    beats: [
      {
        id: 'mjl',
        title: 'Lipasi di Mucor javanicus',
        bodyHtml:
          '<p>Caso studio indipendente: dal precursore di 395 aa al dominio maturo di 268 aa, modelli a coperchio chiuso e aperto, ' +
          'triade catalitica <strong>Ser145–Asp204–His256</strong> e protonazione degli istidini.</p>',
        presenterNote: 'Il campione 3HTB resta visibile come segnaposto finché la cupola MJL non viene montata (M7).',
        bombinaCmd: "grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\\n' | wc -c",
        camera: pose([-30, 44, 56]),
      },
    ],
  },
];

// ----------------------------------------------------------------------------- story
const story = new StoryEngine(space, audio, hud, chapters);

const unlockAudio = (): void => {
  audio.unlock();
  const s = audio.getState();
  hud.setAudioState({ musicEnabled: s.musicEnabled, sfxEnabled: s.sfxEnabled, musicVolume: s.musicVolume });
};
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);

story.start();

let last = performance.now();
const t0 = last;
space.renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const elapsed = (now - t0) / 1000;
  story.update(dt, elapsed);
  space.update(dt, elapsed);
});
