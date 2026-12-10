/**
 * Collapsible 1D sequence ribbon (RCSB-style) with SS colour bars, ruler ticks,
 * pocket dots, mutated-site highlights and a JZ4 ligand pill.
 */

export interface SequenceItem {
  id: number | 'JZ4';
  code1: string;
  label: string;
  ss: 'H' | 'E' | 'C' | 'L';
  inPocket?: boolean;
  isHighlighted?: boolean;
  badge?: string;
}

type SeqId = number | 'JZ4';

const LEGEND: [string, string][] = [
  ['helix', 'α-elica'],
  ['sheet', 'β-foglietto'],
  ['pocket', 'tasca'],
  ['mutated', 'mutato'],
  ['ligand', 'JZ4'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class SequenceBar {
  readonly root: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly scroller: HTMLDivElement;
  private readonly track: HTMLDivElement;
  private readonly chips = new Map<SeqId, HTMLButtonElement>();
  private selectedChip: HTMLButtonElement | null = null;
  private selectCb: ((id: SeqId) => void) | null = null;
  private collapsed = false;

  constructor(container: HTMLElement) {
    this.root = el('div', 'seq-bar');
    const head = el('div', 'seq-head');
    this.titleEl = el('span', 'seq-title', 'Sequenza');
    const legend = el('div', 'seq-legend');
    for (const [cls, label] of LEGEND) {
      const item = el('span', 'seq-legend-item');
      item.append(el('i', `seq-swatch ${cls}`), document.createTextNode(label));
      legend.append(item);
    }
    this.toggleBtn = el('button', 'seq-collapse', '▾');
    this.toggleBtn.type = 'button';
    this.toggleBtn.addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
      this.toggleBtn.blur();
    });
    head.append(this.titleEl, legend, this.toggleBtn);

    this.scroller = el('div', 'seq-scroll');
    this.track = el('div', 'seq-track');
    this.scroller.append(this.track);
    this.root.append(head, this.scroller);
    container.append(this.root);
    this.setCollapsed(false);
  }

  setItems(title: string, items: SequenceItem[]): void {
    this.titleEl.textContent = title;
    this.track.replaceChildren();
    this.chips.clear();
    this.selectedChip = null;
    for (const it of items) {
      const chip = el('button', 'seq-chip', it.code1);
      chip.type = 'button';
      chip.dataset.ss = it.ss;
      if (it.id === 'JZ4') chip.classList.add('ligand');
      if (it.inPocket) chip.classList.add('pocket');
      if (it.isHighlighted) chip.classList.add('mutated');
      if (typeof it.id === 'number' && it.id % 10 === 0) chip.dataset.tick = String(it.id);
      const tip = it.badge ? `${it.label} · ${it.badge}` : it.label;
      chip.title = tip;
      chip.setAttribute('aria-label', tip);
      chip.addEventListener('click', () => {
        this.selectCb?.(it.id);
        chip.blur();
      });
      this.chips.set(it.id, chip);
      this.track.append(chip);
    }
  }

  setSelected(id: SeqId | null): void {
    this.selectedChip?.classList.remove('selected');
    this.selectedChip?.removeAttribute('aria-pressed');
    this.selectedChip = id === null ? null : this.chips.get(id) ?? null;
    const chip = this.selectedChip;
    if (!chip) return;
    chip.classList.add('selected');
    chip.setAttribute('aria-pressed', 'true');
    if (this.collapsed) return;
    const left = chip.offsetLeft - this.scroller.clientWidth / 2 + chip.offsetWidth / 2;
    this.scroller.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }

  onSelect(cb: ((id: SeqId) => void) | null): void {
    this.selectCb = cb;
  }

  setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.root.classList.toggle('collapsed', collapsed);
    this.toggleBtn.textContent = collapsed ? '▴' : '▾';
    this.toggleBtn.title = collapsed ? 'Espandi la sequenza' : 'Comprimi la sequenza';
    this.toggleBtn.setAttribute('aria-expanded', String(!collapsed));
    if (!collapsed && this.selectedChip) {
      const chip = this.selectedChip;
      requestAnimationFrame(() => {
        this.scroller.scrollLeft = Math.max(0, chip.offsetLeft - this.scroller.clientWidth / 2 + chip.offsetWidth / 2);
      });
    }
  }

  dispose(): void {
    this.selectCb = null;
    this.chips.clear();
    this.root.remove();
  }
}
