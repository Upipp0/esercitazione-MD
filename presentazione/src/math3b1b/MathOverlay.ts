/**
 * 3Blue1Brown-style equation overlay built on a self-hosted KaTeX bundle:
 * smoked-glass formula cards with a left-to-right "Write" reveal, clickable
 * colour-coded term pills with a live description line, and tabular metric
 * readouts. Zero network access: KaTeX fonts/CSS are bundled by Vite.
 */
import katex from 'katex';

// ----------------------------------------------------------------------------- core

/** Render a TeX string to an HTML string (never throws on malformed input). */
export function renderTex(tex: string, displayMode = true): string {
  return katex.renderToString(tex, { displayMode, throwOnError: false, strict: 'ignore' });
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

/** Restart a CSS animation class on `node` (forces a reflow between removal and re-add). */
const replayClass = (node: HTMLElement, cls: string): void => {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
};

// ----------------------------------------------------------------------------- static formula card

export interface FormulaOptions {
  caption?: string;
  accent?: string;
  reveal?: boolean;
}

/**
 * Mount a display-mode formula inside a `.math-card`. With `reveal` the body is
 * progressively uncovered left-to-right (Manim `Write`, 0.55 s clip-path keyframe).
 */
export function mountFormula(container: HTMLElement, tex: string, opts: FormulaOptions = {}): HTMLElement {
  const card = el('div', 'math-card');
  if (opts.accent) card.style.setProperty('--math-accent', opts.accent);

  const body = el('div', 'math-body');
  body.innerHTML = renderTex(tex, true);
  if (opts.reveal) body.classList.add('math-reveal');
  card.append(body);

  if (opts.caption) {
    const cap = el('p', 'math-caption');
    cap.textContent = opts.caption;
    card.append(cap);
  }

  container.append(card);
  return card;
}

// ----------------------------------------------------------------------------- interactive formula

export interface FormulaTerm {
  id: string;
  label: string;
  tex: string;
  color: string;
  operatorBefore?: string;
  /** Full display-mode KaTeX formula shown above the description when the term is selected. */
  formulaTex?: string;
  description?: string;
}

export interface InteractiveFormulaHandle {
  element: HTMLElement;
  setActive(id: string | null): void;
  dispose(): void;
}

/**
 * `prefixTex` followed by clickable colour-coded KaTeX term pills (under-bar +
 * glowing halo when active) and a live description line. Hover, focus and click
 * all select a term and call `onSelect(id)`.
 */
export function mountInteractiveFormula(
  container: HTMLElement,
  prefixTex: string,
  terms: FormulaTerm[],
  onSelect: (id: string) => void,
  initialId?: string,
): InteractiveFormulaHandle {
  const abort = new AbortController();
  const { signal } = abort;

  const card = el('div', 'math-card math-interactive');
  const row = el('div', 'math-row math-reveal');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Termini della formula');

  if (prefixTex) {
    const prefix = el('span', 'math-prefix');
    prefix.innerHTML = renderTex(prefixTex, false);
    row.append(prefix);
  }

  const pills = new Map<string, HTMLButtonElement>();
  for (const term of terms) {
    if (term.operatorBefore) {
      const op = el('span', 'math-op');
      op.innerHTML = renderTex(term.operatorBefore, false);
      row.append(op);
    }
    const pill = el('button', 'math-term');
    pill.type = 'button';
    pill.dataset.id = term.id;
    pill.style.setProperty('--term', term.color);
    pill.setAttribute('aria-pressed', 'false');
    pill.setAttribute('aria-label', term.label);
    pill.title = term.label;
    pill.innerHTML = renderTex(term.tex, false);
    row.append(pill);
    pills.set(term.id, pill);
  }

  const desc = el('div', 'math-desc');
  desc.setAttribute('aria-live', 'polite');
  const head = el('div', 'math-desc-head');
  const dot = el('span', 'math-desc-dot');
  const label = el('strong', 'math-desc-label');
  head.append(dot, label);
  const formulaEl = el('div', 'math-desc-formula');
  formulaEl.hidden = true;
  const text = el('p', 'math-desc-text');
  desc.append(head, formulaEl, text);

  card.append(row, desc);
  container.append(card);

  let active: string | null = null;

  const showDescription = (term: FormulaTerm | undefined): void => {
    if (!term) {
      card.style.removeProperty('--math-accent');
      label.textContent = '';
      text.textContent = 'Selezionate un termine per esplorarne il potenziale.';
    } else {
      card.style.setProperty('--math-accent', term.color);
      label.textContent = term.label;
      text.textContent = term.description ?? '';
    }
    head.hidden = !term;
    if (term?.formulaTex) {
      formulaEl.innerHTML = renderTex(term.formulaTex, true);
      formulaEl.hidden = false;
      replayClass(formulaEl, 'math-reveal');
    } else {
      formulaEl.replaceChildren();
      formulaEl.hidden = true;
    }
    replayClass(desc, 'swap');
  };

  const setActive = (id: string | null): void => {
    if (id === active) return;
    active = id !== null && pills.has(id) ? id : null;
    for (const [pid, pill] of pills) {
      const on = pid === active;
      pill.classList.toggle('active', on);
      pill.setAttribute('aria-pressed', String(on));
    }
    showDescription(terms.find((t) => t.id === active));
  };

  const choose = (id: string, force: boolean): void => {
    const changed = id !== active;
    setActive(id);
    if (changed || force) onSelect(id);
  };

  for (const [id, pill] of pills) {
    pill.addEventListener('pointerenter', () => choose(id, false), { signal });
    pill.addEventListener('focus', () => choose(id, false), { signal });
    pill.addEventListener('click', () => choose(id, true), { signal });
  }

  showDescription(undefined);
  if (initialId !== undefined) setActive(initialId);

  return {
    element: card,
    setActive,
    dispose: () => {
      abort.abort();
      card.remove();
    },
  };
}

// ----------------------------------------------------------------------------- metric readout

const formatMetric = (val: number, decimals: number): string => {
  if (!Number.isFinite(val)) return '—';
  const abs = Math.abs(val);
  if (abs !== 0 && (abs >= 1e6 || abs < 10 ** -Math.max(decimals, 1))) {
    return val.toExponential(Math.max(decimals, 1)).replace('e+', 'e');
  }
  return val.toLocaleString('it-IT', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};

/** Compact `label value unit` readout with tabular digits and a soft pulse on change. */
export function createMetricCounter(
  container: HTMLElement,
  label: string,
  unit: string,
  accent?: string,
): { set(val: number, decimals?: number): void; element: HTMLElement } {
  const root = el('div', 'math-metric');
  if (accent) root.style.setProperty('--math-accent', accent);
  const lab = el('span', 'math-metric-label');
  lab.textContent = label;
  const value = el('span', 'math-metric-value');
  value.textContent = '—';
  const un = el('span', 'math-metric-unit');
  un.textContent = unit;
  root.append(lab, value, un);
  container.append(root);

  let shown = '';
  return {
    element: root,
    set(val: number, decimals = 2): void {
      const next = formatMetric(val, decimals);
      if (next === shown) return;
      shown = next;
      value.textContent = next;
      replayClass(value, 'tick');
    },
  };
}
