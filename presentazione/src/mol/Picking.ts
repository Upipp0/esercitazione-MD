/**
 * RCSB-style interaction layer: raycast picking + hover tooltip (MolecularPicker),
 * viewer toolbar and specimen inspector card (SpecimenPanel).
 */
import * as THREE from 'three';
import type { Htb3CrystalData } from '../data/types';
import type { SpaceScene } from '../engine/SpaceScene';
import type { AudioEngine } from '../engine/AudioEngine';
import type { SelectionTarget } from './MolViewer';

// ============================================================================ specimen info
export type SpecimenKind = 'idrofobico' | 'polare' | 'basico' | 'acido' | 'mutato' | 'ligando';

export interface SpecimenInfo {
  id: number | 'JZ4';
  title: string;
  subtitle: string;
  code1: string;
  kind: SpecimenKind;
  ssLabel: string;
  bfactor?: number;
  rmsfNm?: number;
  inPocket?: boolean;
  note?: string;
}

const AA_IT: Record<string, [string, Exclude<SpecimenKind, 'mutato' | 'ligando'>]> = {
  ALA: ['Alanina', 'idrofobico'], VAL: ['Valina', 'idrofobico'], LEU: ['Leucina', 'idrofobico'],
  ILE: ['Isoleucina', 'idrofobico'], MET: ['Metionina', 'idrofobico'], PHE: ['Fenilalanina', 'idrofobico'],
  TRP: ['Triptofano', 'idrofobico'], PRO: ['Prolina', 'idrofobico'], GLY: ['Glicina', 'idrofobico'],
  CYS: ['Cisteina', 'polare'], SER: ['Serina', 'polare'], THR: ['Treonina', 'polare'],
  ASN: ['Asparagina', 'polare'], GLN: ['Glutammina', 'polare'], TYR: ['Tirosina', 'polare'],
  HIS: ['Istidina', 'basico'], LYS: ['Lisina', 'basico'], ARG: ['Arginina', 'basico'],
  ASP: ['Aspartato', 'acido'], GLU: ['Glutammato', 'acido'],
};

const SS_LABEL: Record<string, string> = { H: 'α-elica', E: 'β-foglietto', C: 'Coil / ansa' };

const KIND_NOTE: Record<SpecimenKind, string> = {
  idrofobico: 'Catena laterale apolare: tende a stare nel nucleo della proteina o a rivestire cavità idrofobiche.',
  polare: 'Catena laterale polare: può donare o accettare legami a idrogeno con acqua, ligando o altri residui.',
  basico: 'Catena laterale carica positivamente a pH 7: contribuisce alla carica netta (+6 e) della proteina.',
  acido: 'Catena laterale carica negativamente a pH 7: forma ponti salini con i residui basici.',
  mutato: 'Sito mutato rispetto al lisozima T4 selvatico: rimodella la cavità che ospita JZ4.',
  ligando: 'Ligando nella cavità idrofobica.',
};

/** Inspector data for a 3HTB residue id or the JZ4 ligand. */
export function residueInfo3HTB(crystal: Htb3CrystalData, target: SelectionTarget): SpecimenInfo | null {
  if (target === null) return null;
  if (target === 'JZ4') {
    return {
      id: 'JZ4', title: 'JZ4 · Ligando', subtitle: '2-propilfenolo · 10 atomi pesanti', code1: 'JZ4',
      kind: 'ligando', ssLabel: '—', inPocket: true,
      note: 'Ligando nella cavità di L99A/M102Q: l’ossidrile (OAB) può formare un legame a idrogeno con Gln102 (OE1), ' +
        'mentre l’anello e la catena propilica riempiono la tasca idrofobica.',
    };
  }
  const r = crystal.residues.find((x) => x.id === target);
  if (!r) return null;
  const aa: [string, SpecimenKind] = AA_IT[r.name] ?? [r.name, 'polare'];
  const [fullName, cls] = aa;
  const mut = crystal.mutations.find((m) => m.id === r.id);
  const kind: SpecimenKind = r.isMutated || mut ? 'mutato' : cls;
  return {
    id: r.id,
    title: `${r.name} ${r.id} · Catena ${crystal.meta.chain}`,
    subtitle: mut ? `${fullName} · mutazione ${mut.label}` : fullName,
    code1: r.code1,
    kind,
    ssLabel: SS_LABEL[r.ss] ?? r.ss,
    bfactor: r.bfactor,
    rmsfNm: r.rmsf === null ? undefined : r.rmsf / 10,
    inPocket: r.inPocket,
    note: r.note || KIND_NOTE[kind],
  };
}

// ============================================================================ DOM helpers
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function btn(className: string, label: string, title?: string): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  if (title) b.title = title;
  return b;
}

// ============================================================================ picker
const CLICK_PX = 5;

interface ProteinBinding {
  getPickables: () => THREE.Object3D[];
  resolveHit: (hit: THREE.Intersection) => SelectionTarget;
  getTooltipText: (target: Exclude<SelectionTarget, null>) => string;
  onSelect: (target: SelectionTarget) => void;
  onHover: (target: SelectionTarget) => void;
}

interface CustomBinding {
  mesh: THREE.InstancedMesh;
  onPick: (idx: number) => void;
  getLabel?: (idx: number) => string;
}

type PickResult = { kind: 'residue'; target: SelectionTarget } | { kind: 'atom'; idx: number | null };

const isShown = (o: THREE.Object3D | null): boolean => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

export class MolecularPicker {
  private readonly dom: HTMLCanvasElement;
  private readonly camera: THREE.Camera;
  private readonly audio: AudioEngine;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tooltip: HTMLDivElement;
  private protein: ProteinBinding | null = null;
  private custom: CustomBinding | null = null;
  private down: { x: number; y: number } | null = null;
  private dragging = false;
  private hovered: SelectionTarget = null;
  private raf = 0;
  private lastMove: { x: number; y: number } | null = null;

  private readonly onMove = (e: PointerEvent): void => {
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) >= CLICK_PX) this.dragging = true;
    if (this.dragging || e.buttons !== 0) {
      this.hideTooltip();
      return;
    }
    this.lastMove = { x: e.clientX, y: e.clientY };
    if (!this.raf) this.raf = requestAnimationFrame(() => this.flushHover());
  };
  private readonly onDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.down = { x: e.clientX, y: e.clientY };
    this.dragging = false;
  };
  private readonly onUp = (e: PointerEvent): void => {
    const start = this.down;
    this.down = null;
    const wasDrag = this.dragging;
    this.dragging = false;
    if (e.button !== 0 || !start || wasDrag) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= CLICK_PX) return;
    this.handleClick(e.clientX, e.clientY);
  };
  private readonly onLeave = (): void => {
    this.hideTooltip();
    this.setHover(null);
    this.dom.style.cursor = '';
  };

  constructor(space: SpaceScene, audio: AudioEngine) {
    this.dom = space.renderer.domElement;
    this.camera = space.camera;
    this.audio = audio;
    this.tooltip = el('div', 'mol-tooltip');
    this.tooltip.hidden = true;
    document.body.append(this.tooltip);
    this.dom.addEventListener('pointermove', this.onMove);
    this.dom.addEventListener('pointerdown', this.onDown);
    this.dom.addEventListener('pointerup', this.onUp);
    this.dom.addEventListener('pointerleave', this.onLeave);
  }

  /** Residue mode: 3D cartoon / sticks picking resolved through the viewer. */
  bindProtein(
    getPickables: ProteinBinding['getPickables'],
    resolveHit: ProteinBinding['resolveHit'],
    getTooltipText: ProteinBinding['getTooltipText'],
    onSelect: ProteinBinding['onSelect'],
    onHover: ProteinBinding['onHover'],
  ): void {
    this.protein = { getPickables, resolveHit, getTooltipText, onSelect, onHover };
  }

  unbindProtein(): void {
    this.setHover(null);
    this.protein = null;
  }

  /** Custom atom mode (takes priority over residue mode); pass `null` to disable. */
  setCustomAtomPicker(mesh: THREE.InstancedMesh | null, onPick: ((idx: number) => void) | null, getLabel?: (idx: number) => string): void {
    this.custom = mesh && onPick ? { mesh, onPick, getLabel } : null;
    this.hideTooltip();
  }

  dispose(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.dom.removeEventListener('pointermove', this.onMove);
    this.dom.removeEventListener('pointerdown', this.onDown);
    this.dom.removeEventListener('pointerup', this.onUp);
    this.dom.removeEventListener('pointerleave', this.onLeave);
    this.dom.style.cursor = '';
    this.tooltip.remove();
    this.protein = null;
    this.custom = null;
  }

  // --------------------------------------------------------------------------- internals
  private pick(x: number, y: number): PickResult | null {
    const rect = this.dom.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (this.custom) {
      const { mesh } = this.custom;
      if (!isShown(mesh)) return { kind: 'atom', idx: null };
      const hit = this.raycaster.intersectObject(mesh, false).find((h) => h.instanceId !== undefined);
      return { kind: 'atom', idx: hit?.instanceId ?? null };
    }
    if (!this.protein) return null;
    for (const hit of this.raycaster.intersectObjects(this.protein.getPickables(), false)) {
      const t = this.protein.resolveHit(hit);
      if (t !== null) return { kind: 'residue', target: t };
    }
    return { kind: 'residue', target: null };
  }

  private flushHover(): void {
    this.raf = 0;
    const m = this.lastMove;
    if (!m || this.dragging) return;
    const res = this.pick(m.x, m.y);
    let label: string | null = null;
    if (res?.kind === 'atom') {
      this.setHover(null);
      if (res.idx !== null && this.custom) label = this.custom.getLabel?.(res.idx) ?? `Atomo ${res.idx + 1}`;
    } else if (res?.kind === 'residue') {
      this.setHover(res.target);
      if (res.target !== null && this.protein) label = this.protein.getTooltipText(res.target);
    }
    this.dom.style.cursor = label ? 'pointer' : '';
    if (label) this.showTooltip(label, m.x, m.y);
    else this.hideTooltip();
  }

  private handleClick(x: number, y: number): void {
    const res = this.pick(x, y);
    if (!res) return;
    if (res.kind === 'atom') {
      if (res.idx !== null && this.custom) this.custom.onPick(res.idx);
      return;
    }
    if (!this.protein) return;
    if (res.target !== null) this.audio.playAtomSelect(0);
    this.protein.onSelect(res.target);
  }

  private setHover(t: SelectionTarget): void {
    if (t === this.hovered) return;
    this.hovered = t;
    this.protein?.onHover(t);
  }

  private showTooltip(text: string, x: number, y: number): void {
    const tip = this.tooltip;
    tip.textContent = text;
    tip.hidden = false;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(x + 14, window.innerWidth - w - 8);
    const top = y + 18 + h > window.innerHeight - 8 ? y - h - 10 : y + 18;
    tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
  }

  private hideTooltip(): void {
    this.tooltip.hidden = true;
  }
}

// ============================================================================ specimen panel
export interface ViewerToolbarState {
  surface: boolean;
  cartoon: boolean;
  pocket: boolean;
  hbonds: boolean;
  hydro: boolean;
}

export type ToolbarAction = keyof ViewerToolbarState | 'reset';

export interface SpecimenPanelHandlers {
  onToolbar: (action: ToolbarAction) => void;
  onCenter: () => void;
  onClear: () => void;
}

const TOOLBAR: [ToolbarAction, string, string][] = [
  ['surface', 'Superficie', 'Superficie molecolare traslucida'],
  ['cartoon', 'Cartoon', 'Struttura secondaria (cartoon)'],
  ['pocket', 'Tasca', 'Residui della tasca di legame'],
  ['hbonds', 'Legami H', 'Legame a idrogeno JZ4 – Gln102'],
  ['hydro', 'Contatti', 'Contatti idrofobici C···C < 4.2 Å'],
  ['reset', 'Reset', 'Riallinea la vista e deseleziona'],
];

export class SpecimenPanel {
  readonly toolbar: HTMLDivElement;
  readonly card: HTMLDivElement;
  private readonly pills = new Map<ToolbarAction, HTMLButtonElement>();
  private readonly handlers: SpecimenPanelHandlers;

  constructor(container: HTMLElement, handlers: SpecimenPanelHandlers) {
    this.handlers = { ...handlers };
    this.toolbar = el('div', 'mol-toolbar');
    this.toolbar.setAttribute('role', 'toolbar');
    this.toolbar.setAttribute('aria-label', 'Visualizzazione 3D');
    for (const [key, label, title] of TOOLBAR) {
      const b = btn(key === 'reset' ? 'mol-pill reset' : 'mol-pill', label, title);
      b.addEventListener('click', () => {
        handlers.onToolbar(key);
        b.blur();
      });
      this.pills.set(key, b);
      this.toolbar.append(b);
    }
    this.card = el('div', 'inspector-card');
    container.append(this.toolbar, this.card);
    this.setInfo(null);
  }

  setInfo(info: SpecimenInfo | null): void {
    const card = this.card;
    card.replaceChildren();
    card.classList.toggle('empty', info === null);
    if (!info) {
      const empty = el('div', 'insp-empty');
      empty.append(el('span', 'insp-empty-icon', '⌖'), el('p', '', 'Clicca un amminoacido 3D o nella sequenza in basso per ispezionarlo'));
      card.append(empty);
      return;
    }
    const head = el('div', 'insp-head');
    const badge = el('span', `insp-badge kind-${info.kind}`, info.code1);
    if (info.code1.length > 1) badge.classList.add('wide');
    const titles = el('div', 'insp-titles');
    titles.append(el('h3', 'insp-title', info.title), el('p', 'insp-subtitle', info.subtitle));
    head.append(badge, titles);

    const kind = el('span', `insp-kind kind-${info.kind}`, info.kind);
    const grid = el('dl', 'insp-grid');
    const metric = (label: string, value: string): void => {
      const cell = el('div', 'insp-metric');
      cell.append(el('dt', '', label), el('dd', '', value));
      grid.append(cell);
    };
    metric('Struttura sec.', info.ssLabel);
    metric('B-factor', info.bfactor !== undefined ? `${info.bfactor.toFixed(1)} Å²` : '—');
    metric('RMSF', info.rmsfNm !== undefined ? `${info.rmsfNm.toFixed(3)} nm` : '—');
    metric('Tasca', info.inPocket === undefined ? '—' : info.inPocket ? 'sì' : 'no');

    const actions = el('div', 'insp-actions');
    const center = btn('insp-btn primary', 'Centra vista');
    const clear = btn('insp-btn', 'Deseleziona');
    center.addEventListener('click', () => {
      this.handlers.onCenter();
      center.blur();
    });
    clear.addEventListener('click', () => this.handlers.onClear());
    actions.append(center, clear);

    card.append(head, kind, grid);
    if (info.note) card.append(el('p', 'insp-note', info.note));
    card.append(actions);
  }

  /** Swap the "Centra vista" / "Deseleziona" callbacks (e.g. MJL specimen in Extra). */
  setActionHandlers(onCenter: () => void, onClear: () => void): void {
    this.handlers.onCenter = onCenter;
    this.handlers.onClear = onClear;
  }

  syncToolbar(state: ViewerToolbarState): void {
    for (const [key, b] of this.pills) {
      if (key === 'reset') continue;
      const on = state[key];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  setVisible(v: boolean): void {
    this.toolbar.hidden = !v;
    this.card.hidden = !v;
  }

  dispose(): void {
    this.toolbar.remove();
    this.card.remove();
    this.pills.clear();
  }
}
