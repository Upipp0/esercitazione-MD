/**
 * Shared data bundle, persistent 3HTB rig references, camera helpers, and
 * consistent smoked-glass interactive control builders used across all chapters.
 */
import * as THREE from 'three';

import htb3Raw from '../data/3htb_crystal.json';
import jz4Raw from '../data/jz4_full.json';
import emRaw from '../data/em_clash.json';
import analysisRaw from '../data/analysis_5ns.json';
import mjlRaw from '../data/mjl_closed_open.json';
import { BOX_INFO, WATER_OW_B64, NA_IONS_B64, CL_IONS_B64 } from '../data/box_dodeca_b64';
import { TRAJ_META, TRAJ_5NS_B64 } from '../data/traj_5ns_b64';
import { SURFACES } from '../data/surfaces_b64';
import { decodeInt16Base64 } from '../data/decode';
import type {
  Analysis5nsData,
  BoxInfo,
  EmClashData,
  Htb3CrystalData,
  Jz4FullData,
  MjlClosedOpenData,
  SurfacesBundle,
  TrajMeta,
} from '../data/types';

import type { CameraPose } from '../engine/StoryEngine';
import type { ProteinViewer } from '../mol/MolViewer';
import type { MolecularPicker, SpecimenPanel } from '../mol/Picking';
import type { SequenceBar, SequenceItem } from '../mol/SequenceBar';

export interface PresentationData {
  htb3: Htb3CrystalData;
  jz4: Jz4FullData;
  emClash: EmClashData;
  analysis: Analysis5nsData;
  mjl: MjlClosedOpenData;
  surfaces: SurfacesBundle;
  boxInfo: BoxInfo;
  trajMeta: TrajMeta;
  waterOw: Float32Array;
  naIons: Float32Array;
  clIons: Float32Array;
  trajCoords: Float32Array;
}

let cachedData: PresentationData | null = null;

export function loadPresentationData(): PresentationData {
  if (cachedData) return cachedData;
  const boxInfo = BOX_INFO as unknown as BoxInfo;
  const trajMeta = TRAJ_META as unknown as TrajMeta;
  cachedData = {
    htb3: htb3Raw as unknown as Htb3CrystalData,
    jz4: jz4Raw as unknown as Jz4FullData,
    emClash: emRaw as unknown as EmClashData,
    analysis: analysisRaw as unknown as Analysis5nsData,
    mjl: mjlRaw as unknown as MjlClosedOpenData,
    surfaces: SURFACES as unknown as SurfacesBundle,
    boxInfo,
    trajMeta,
    waterOw: decodeInt16Base64(WATER_OW_B64, boxInfo.scale),
    naIons: decodeInt16Base64(NA_IONS_B64, boxInfo.scale),
    clIons: decodeInt16Base64(CL_IONS_B64, boxInfo.scale),
    trajCoords: decodeInt16Base64(TRAJ_5NS_B64, trajMeta.scale),
  };
  return cachedData;
}

export interface SharedRig {
  data: PresentationData;
  viewer: ProteinViewer;
  picker: MolecularPicker;
  panel: SpecimenPanel;
  seqBar: SequenceBar;
  htb3SeqItems: SequenceItem[];
  pocketTarget: [number, number, number];
  /**
   * Switch between standard 3HTB RCSB inspection mode (viewer + right SpecimenPanel + bottom SequenceBar)
   * and custom chapter 3D/HUD takeover (e.g. standalone JZ4, Topology Monitor, Hologram Room, EM Clash, MJL).
   */
  setStandard3htb(visible: boolean, opts?: { showPanel?: boolean; showSeq?: boolean }): void;
  restore3htbSequence(): void;
}

export const pose = (
  pos: [number, number, number],
  target: [number, number, number] = [0, 0, 0],
  fov = 46,
): CameraPose => ({ pos, target, fov });

export function nearPoint(
  center: [number, number, number],
  dx: number,
  dy: number,
  dz: number,
): [number, number, number] {
  return [center[0] + dx, center[1] + dy, center[2] + dz];
}

// ----------------------------------------------------------------------------- UI micro-builders

export function createBtnRow(parent: HTMLElement): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'ctrl-row';
  parent.append(row);
  return row;
}

export function createToggleBtn(
  parent: HTMLElement,
  label: string,
  initial: boolean,
  onChange: (active: boolean) => void,
  variant: 'default' | 'danger' | 'accent' | 'violet' = 'default',
): { btn: HTMLButtonElement; setActive(v: boolean): void } {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ctrl-btn${variant !== 'default' ? ` ctrl-${variant}` : ''}`;
  btn.textContent = label;
  let state = initial;
  const sync = (): void => {
    btn.classList.toggle('active', state);
    btn.setAttribute('aria-pressed', String(state));
  };
  sync();
  btn.addEventListener('click', () => {
    state = !state;
    sync();
    onChange(state);
  });
  parent.append(btn);
  return {
    btn,
    setActive(v: boolean) {
      state = v;
      sync();
    },
  };
}

export function createActionBtn(
  parent: HTMLElement,
  label: string,
  onClick: () => void,
  variant: 'default' | 'accent' | 'danger' | 'violet' = 'default',
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ctrl-btn${variant !== 'default' ? ` ctrl-${variant}` : ''}`;
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  parent.append(btn);
  return btn;
}

export function createSlider(
  parent: HTMLElement,
  label: string,
  min: number,
  max: number,
  step: number,
  initial: number,
  formatVal: (v: number) => string,
  onInput: (v: number) => void,
): { root: HTMLDivElement; input: HTMLInputElement; setValue(v: number): void } {
  const root = document.createElement('div');
  root.className = 'ctrl-slider';

  const head = document.createElement('div');
  head.className = 'ctrl-slider-head';
  const lab = document.createElement('span');
  lab.textContent = label;
  const valEl = document.createElement('strong');
  valEl.className = 'ctrl-slider-val';
  valEl.textContent = formatVal(initial);
  head.append(lab, valEl);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(initial);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valEl.textContent = formatVal(v);
    onInput(v);
  });

  root.append(head, input);
  parent.append(root);
  return {
    root,
    input,
    setValue(v: number) {
      input.value = String(v);
      valEl.textContent = formatVal(v);
    },
  };
}

export function createCallout(
  parent: HTMLElement,
  html: string,
  tone: 'info' | 'warn' | 'ok' = 'info',
): HTMLDivElement {
  const box = document.createElement('div');
  box.className = `ctrl-callout tone-${tone}`;
  box.innerHTML = html;
  parent.append(box);
  return box;
}

/** Build a clean THREE.Vector3 from a flat number array at atom index i. */
export function vecAt(flat: ArrayLike<number>, i: number): THREE.Vector3 {
  const o = i * 3;
  return new THREE.Vector3(flat[o], flat[o + 1], flat[o + 2]);
}
