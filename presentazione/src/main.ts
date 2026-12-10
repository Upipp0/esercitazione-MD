/**
 * Missione Bombina-IV — Main Entrypoint.
 * Wires the persistent deep-space laboratory (SpaceScene), procedural Web Audio
 * (AudioEngine), smoked-glass HUD (HudShell), RCSB-style interactive 3HTB viewer
 * (ProteinViewer + MolecularPicker + SequenceBar), and all 11 story chapters.
 */
import 'katex/dist/katex.min.css';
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

import { loadPresentationData } from './chapters/shared';
import type { SharedRig } from './chapters/shared';
import { createChapter00, createIntroChapter } from './chapters/ch00_intro_ff';
import { createChapter01 } from './chapters/ch01_structure';
import { createChapter02 } from './chapters/ch02_topology';
import { createChapter03 } from './chapters/ch03_ligand';
import { createChapter04 } from './chapters/ch04_pbc_box';
import { createChapter05 } from './chapters/ch05_em_pme';
import { createChapter06 } from './chapters/ch06_equilibration';
import { createChapter07 } from './chapters/ch07_production';
import { createChapter08 } from './chapters/ch08_analysis';
import { createChapterExtra } from './chapters/ch09_extra_mjl';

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

const onCenter3htb = (): void => {
  audio.playClick();
  const sel = viewer.getSelected();
  if (sel !== null) storyRef?.flyTo(viewer.getFocusPose(sel));
};

const onClear3htb = (): void => {
  audio.playClick();
  applySelection(null);
};

const panel = new SpecimenPanel(hud.rightSlot, {
  onToolbar,
  onCenter: onCenter3htb,
  onClear: onClear3htb,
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
  panel.setActionHandlers(onCenter3htb, onClear3htb);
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

// ----------------------------------------------------------------------------- chapters + story engine
const chapters: ChapterDef[] = [
  createIntroChapter(rig),
  createChapter00(rig),
  createChapter01(rig),
  createChapter02(rig),
  createChapter03(rig),
  createChapter04(rig),
  createChapter05(rig),
  createChapter06(rig),
  createChapter07(rig),
  createChapter08(rig),
  createChapterExtra(rig),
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

// Opt-in automation hook for headless verification only (`presentazione.html?debug#04-1`).
if (new URLSearchParams(window.location.search).has('debug')) {
  (window as unknown as { __bombina?: unknown }).__bombina = { story, space, hud, viewer };
}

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
