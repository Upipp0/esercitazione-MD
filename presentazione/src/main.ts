/**
 * Missione Bombina-IV — Main Entrypoint.
 * Wires the persistent deep-space laboratory (SpaceScene), procedural Web Audio
 * (AudioEngine), smoked-glass HUD (HudShell), RCSB-style interactive 3HTB viewer
 * (ProteinViewer + MolecularPicker + SequenceBar), and all 11 story chapters.
 */
import './style.css';
import * as THREE from 'three';

import { SpaceScene } from './engine/SpaceScene';
import { AudioEngine } from './engine/AudioEngine';
import { StoryEngine } from './engine/StoryEngine';
import type { ChapterDef } from './engine/StoryEngine';
import { HudShell } from './ui/HudShell';
import { ProteinViewer } from './mol/MolViewer';
import type { SelectionTarget } from './mol/MolViewer';
import { MolecularPicker, SpecimenPanel, residueInfo3HTB } from './mol/Picking';
import type { ToolbarAction } from './mol/Picking';
import { SequenceBar } from './mol/SequenceBar';
import type { SequenceItem } from './mol/SequenceBar';

import { loadPresentationData, nearPoint, pose } from './chapters/shared';
import type { SharedRig } from './chapters/shared';
import { createChapter00, createIntroChapter } from './chapters/ch00_intro_ff';
import { createChapter01 } from './chapters/ch01_structure';
import { createChapter02 } from './chapters/ch02_topology';

// ----------------------------------------------------------------------------- data
const data = loadPresentationData();
const { htb3, jz4, surfaces } = data;

// ----------------------------------------------------------------------------- engines
const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app not found');

const space = new SpaceScene(app);
const audio = new AudioEngine();
const hud = new HudShell(document.body);

// ----------------------------------------------------------------------------- specimen (3HTB + JZ4)
const viewer = new ProteinViewer(htb3, jz4, surfaces.htb3);
space.stageGroup.add(viewer.root);

const pocketVec = new THREE.Vector3();
for (const a of jz4.atoms) pocketVec.add(new THREE.Vector3(a.inProt[0], a.inProt[1], a.inProt[2]));
pocketVec.multiplyScalar(1 / Math.max(jz4.atoms.length, 1));
const pocketTarget: [number, number, number] = [pocketVec.x, pocketVec.y, pocketVec.z];

// ----------------------------------------------------------------------------- RCSB viewer + picking
const residueById = new Map(htb3.residues.map((r) => [r.id, r] as const));
const mutationById = new Map(htb3.mutations.map((m) => [m.id, m] as const));

const picker = new MolecularPicker(space, audio);
const seqBar = new SequenceBar(hud.bottomSlot);

let storyRef: StoryEngine | null = null;

const applySelection = (sel: SelectionTarget): void => {
  viewer.selectResidue(sel);
  panel.setInfo(residueInfo3HTB(htb3, sel));
  seqBar.setSelected(sel);
};

const onToolbar = (action: ToolbarAction): void => {
  audio.playClick();
  const s = viewer.getVisibilityState();
  switch (action) {
    case 'surface':
      viewer.setSurfaceVisible(!s.surface);
      break;
    case 'cartoon':
      viewer.setCartoonVisible(!s.cartoon);
      break;
    case 'pocket':
      viewer.setPocketVisible(!s.pocket);
      break;
    case 'hbonds':
      viewer.setInteractionsVisible(!s.hbonds, s.hydro);
      break;
    case 'hydro':
      viewer.setInteractionsVisible(s.hbonds, !s.hydro);
      break;
    case 'reset':
      storyRef?.resetCamera();
      applySelection(null);
      break;
  }
  panel.syncToolbar(viewer.getVisibilityState());
};

const panel = new SpecimenPanel(hud.rightSlot, {
  onToolbar,
  onCenter: () => {
    audio.playClick();
    const sel = viewer.getSelected();
    if (sel !== null) storyRef?.flyTo(viewer.getFocusPose(sel));
  },
  onClear: () => {
    audio.playClick();
    applySelection(null);
  },
});
panel.syncToolbar(viewer.getVisibilityState());

const htb3SeqItems: SequenceItem[] = htb3.residues.map((r) => ({
  id: r.id,
  code1: r.code1,
  label: `${r.name} ${r.id}`,
  ss: r.ss,
  inPocket: r.inPocket,
  isHighlighted: r.isMutated || mutationById.has(r.id),
  badge: mutationById.get(r.id)?.label,
}));
htb3SeqItems.push({ id: 'JZ4', code1: 'JZ4', label: 'JZ4 · 2-propilfenolo', ss: 'L', inPocket: true, badge: 'ligando' });

const bindStandard3htbPicker = (): void => {
  picker.bindProtein(
    () => viewer.getPickables(),
    (hit) => viewer.resolveHit(hit),
    (t) => {
      if (t === 'JZ4') return 'JZ4 · ligando (2-propilfenolo)';
      const r = residueById.get(t);
      if (!r) return `Residuo ${t}`;
      const mut = mutationById.get(t);
      return mut ? `${r.name} ${t} · ${mut.label}` : `${r.name} ${t}`;
    },
    (sel) => applySelection(sel),
    (t) => viewer.hoverResidue(t),
  );
};

const restore3htbSequence = (): void => {
  seqBar.setItems(`Sequenza ${htb3.meta.pdb} · ${htb3.residues.length} aa + JZ4`, htb3SeqItems);
  seqBar.onSelect((id) => {
    audio.playAtomSelect(0);
    applySelection(id);
    storyRef?.flyTo(viewer.getFocusPose(id));
  });
  bindStandard3htbPicker();
};
restore3htbSequence();

const rig: SharedRig = {
  data,
  viewer,
  picker,
  panel,
  seqBar,
  htb3SeqItems,
  pocketTarget,
  setStandard3htb(visible, opts) {
    const showPanel = opts?.showPanel ?? visible;
    const showSeq = opts?.showSeq ?? visible;
    viewer.root.visible = visible;
    panel.setVisible(showPanel);
    seqBar.root.hidden = !showSeq;
    if (!visible) {
      picker.unbindProtein();
    } else {
      picker.setCustomAtomPicker(null, null);
      bindStandard3htbPicker();
      panel.syncToolbar(viewer.getVisibilityState());
    }
  },
  restore3htbSequence,
};

// ----------------------------------------------------------------------------- placeholder stations (M5–M7)
const placeholderChapters: ChapterDef[] = [
  {
    id: '03',
    shortLabel: '03',
    title: 'Inserire il ligando',
    stationName: 'Fucina del Ligando',
    mood: 'forge',
    mount: () => rig.setStandard3htb(true),
    beats: [
      {
        id: 'jz4',
        title: 'Forgiare JZ4',
        bodyHtml:
          '<p>Dai 10 atomi pesanti cristallografici Open Babel aggiunge gli idrogeni; <em>acpype</em> con GAFF2 e cariche AM1-BCC ' +
          'genera la topologia del ligando.</p><p>L\'ordine degli <code>#include</code> in <code>topol.top</code> è decisivo.</p>',
        presenterNote: 'Errore tipico: [ atomtypes ] dopo [ moleculetype ] → «Atomtype c3 not found».',
        bombinaCmd: 'obabel -ipdb jz4_crystal.pdb -omol2 -O jz4_h.mol2 -h\nacpype -i jz4_h.mol2 -b JZ4 -n 0 -a gaff2 -c bcc',
        camera: pose(nearPoint(pocketTarget, -20, 6, 24), pocketTarget, 38),
      },
    ],
  },
  {
    id: '04',
    shortLabel: '04',
    title: 'Scatola, acqua e ioni',
    stationName: 'Stanza Olografica PBC',
    mood: 'hologram',
    mount: () => rig.setStandard3htb(true),
    beats: [
      {
        id: 'box',
        title: 'Contenimento periodico',
        bodyHtml:
          '<p>Il complesso viene centrato in un <strong>dodecaedro rombico</strong> a 1,0 nm dai bordi, riempito di acqua TIP3P ' +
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
    mount: () => rig.setStandard3htb(true),
    beats: [
      {
        id: 'em',
        title: 'Discesa più ripida',
        bodyHtml:
          '<p>La minimizzazione (<em>steepest descent</em>) elimina i contatti troppo stretti finché la forza massima scende sotto ' +
          '<code>1000 kJ mol⁻¹ nm⁻¹</code>. Le interazioni elettrostatiche a lungo raggio sono trattate con PME.</p>',
        presenterNote: 'Esempio reale: il clash SOL–Lys48 passa da 1,74 Å a 2,86 Å.',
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
    mount: () => rig.setStandard3htb(true),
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
    mount: () => rig.setStandard3htb(true),
    beats: [
      {
        id: 'md',
        title: 'Pronti al salto',
        bodyHtml:
          '<p>L\'integratore <em>leap-frog</em> avanza di <code>2 fs</code> per passo: 2 500 000 passi per 5 ns di produzione.</p>' +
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
    mount: () => rig.setStandard3htb(true),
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
    ],
  },
  {
    id: 'extra',
    shortLabel: 'Extra',
    title: 'Modellazione molecolare',
    stationName: 'Cupola di Bio-Modellazione',
    mood: 'dome',
    mount: () => rig.setStandard3htb(true),
    beats: [
      {
        id: 'mjl',
        title: 'Lipasi di Mucor javanicus',
        bodyHtml:
          '<p>Caso studio indipendente: dal precursore di 395 aa al dominio maturo di 268 aa, modelli a coperchio chiuso e aperto, ' +
          'triade catalitica <strong>Ser145–Asp204–His256</strong> e protonazione degli istidini.</p>',
        presenterNote: 'Montaggio completo MJL in Milestone M7.',
        bombinaCmd: "grep -v '^>' ../input/mjl_precursor.fasta | tr -d '\\n' | wc -c",
        camera: pose([-30, 44, 56]),
      },
    ],
  },
];

// ----------------------------------------------------------------------------- chapters + story engine
const chapters: ChapterDef[] = [
  createIntroChapter(rig),
  createChapter00(rig),
  createChapter01(rig),
  createChapter02(rig),
  ...placeholderChapters,
];

const story = new StoryEngine(space, audio, hud, chapters);
storyRef = story;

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
