/**
 * Zero-dependency, high-DPI Canvas2D plotting engine in a dark Manim style:
 * slate gridlines, glowing strokes, Italian axis labels. Four factories:
 * force-field potentials, leap-frog stability, time series, distributions.
 */

export type PotentialKind = 'bond' | 'angle' | 'dihedral' | 'lj' | 'coulomb';
export interface PlotSize { width?: number; height?: number }

/** Accent colour of each force-field term (shared with the formula pills). */
export const POTENTIAL_COLORS: Record<PotentialKind, string> = {
  bond: '#5fe3ff', angle: '#3ddc97', dihedral: '#c38bff', lj: '#f2c14e', coulomb: '#ff7ab6',
};

const C = {
  grid: 'rgba(148, 163, 184, 0.11)', axis: 'rgba(203, 213, 225, 0.5)', text: 'rgba(232, 236, 246, 0.9)',
  muted: 'rgba(154, 166, 194, 0.9)', crimson: '#ec4647', cobalt: '#257de0', orange: '#f47230',
  green: '#3ddc97', cyan: '#5fe3ff', blue: '#5b9dff',
};
const FONT_FAMILY = 'Inter, "Segoe UI", system-ui, sans-serif';
/** Canvas width (CSS px) at and above which a plot is drawn with the spacious "expanded" typography. */
const BIG_W = 540;
/** Width of the surface currently being painted (set right before every `paint` call). */
let paintW = 0;
/** Regular plot font: 11 px in the card, 13 px in the expanded lightbox. */
export const plotFont = (w: number = paintW): string => (w >= BIG_W ? `500 13px ${FONT_FAMILY}` : `500 11px ${FONT_FAMILY}`);
/** Bold plot font: 12 px in the card, 14 px in the expanded lightbox. */
export const plotFontB = (w: number = paintW): string => (w >= BIG_W ? `600 14px ${FONT_FAMILY}` : `600 12px ${FONT_FAMILY}`);
const isBig = (w: number = paintW): boolean => w >= BIG_W;
/** Left / bottom frame margins, slightly roomier in the expanded view. */
const marginL = (w: number, base = 50): number => (isBig(w) ? 60 : base);
const marginB = (w: number, h: number): number => h - (isBig(w) ? 42 : 36);
const lineH = (): number => (isBig() ? 17 : 15);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

// ----------------------------------------------------------------------------- surface

type Painter = (g: CanvasRenderingContext2D, w: number, h: number, now: number) => boolean | void;
interface Surface { element: HTMLDivElement; canvas: HTMLCanvasElement; request(): void; dispose(): void }

// ----------------------------------------------------------------------------- click-to-expand lightbox (FLIP)

interface LightboxController { close(instant?: boolean): void }
/** The single plot lightbox currently open (at most one at a time). */
let activeLightbox: LightboxController | null = null;
const LIGHTBOX_MS = 280;

/** Close the open plot lightbox, if any (instantly by default — used on beat / chapter changes). */
export function closePlotLightbox(instant = true): void {
  activeLightbox?.close(instant);
}

/** FLIP transform mapping rect `to` back onto rect `from` (centre translation + per-axis scale). */
function flipTransform(from: DOMRect, to: DOMRect): string {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const sxx = Math.max(0.15, from.width / Math.max(to.width, 1));
  const syy = Math.max(0.15, from.height / Math.max(to.height, 1));
  return `translate(${dx}px, ${dy}px) scale(${sxx}, ${syy})`;
}

const reducedMotion = (): boolean => document.body.classList.contains('reduced-motion');

/**
 * `.plot-box > canvas.plot-canvas`, DPR-scaled (≤ 2), resize-aware, rAF-coalesced redraws.
 * Every surface can be expanded into a centred lightbox: click anywhere on the plot, or — for
 * scrubbable plots (`interactiveScrub`) — click `⤢` / double-click, so single clicks keep scrubbing.
 */
function createSurface(container: HTMLElement, size: PlotSize, defaultH: number, paint: Painter, interactiveScrub = false): Surface {
  const element = document.createElement('div');
  element.className = 'plot-box';
  const canvas = document.createElement('canvas');
  canvas.className = 'plot-canvas';
  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'plot-expand-btn';
  expandBtn.title = 'Ingrandisci grafico';
  expandBtn.setAttribute('aria-label', 'Ingrandisci grafico');
  expandBtn.textContent = '⤢';
  element.append(canvas, expandBtn);
  if (!interactiveScrub) element.classList.add('plot-clickable');
  container.append(element);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('PlotCanvas: Canvas2D non disponibile');

  let w = 0, h = 0, dpr = 0, raf = 0, dead = false, sizedExpanded = false;
  const expanded = (): boolean => element.classList.contains('expanded');
  const resize = (): boolean => {
    const ex = expanded();
    const nw = ex ? Math.max(320, Math.round(element.clientWidth)) : Math.max(160, Math.round(size.width ?? (element.clientWidth || 360)));
    const nh = ex ? Math.max(240, Math.round(element.clientHeight)) : Math.round(size.height ?? defaultH);
    const nd = Math.min(window.devicePixelRatio || 1, 2);
    if (nw === w && nh === h && nd === dpr && ex === sizedExpanded) return false;
    w = nw; h = nh; dpr = nd; sizedExpanded = ex;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = ex || size.width === undefined ? '100%' : `${w}px`;
    canvas.style.height = ex ? '100%' : `${h}px`;
    return true;
  };
  const frame = (now: number): void => {
    raf = 0;
    if (dead) return;
    resize();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    paintW = w;
    if (paint(g, w, h, now) === true) request();
  };
  const request = (): void => {
    if (!raf && !dead) raf = requestAnimationFrame(frame);
  };
  /** Repaint synchronously (no blank frame after a canvas resize). */
  const paintNow = (): void => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    frame(performance.now());
  };
  const ro = new ResizeObserver(() => { if (resize()) request(); });
  ro.observe(element);
  resize();
  request();

  // ---------------------------------------------------------------- lightbox
  let lightbox: LightboxController | null = null;

  const openLightbox = (): void => {
    if (dead || lightbox) return;
    activeLightbox?.close(true);
    const firstRect = element.getBoundingClientRect();

    const placeholder = document.createElement('div');
    placeholder.className = 'plot-placeholder';
    placeholder.style.width = `${firstRect.width}px`;
    placeholder.style.height = `${firstRect.height}px`;
    element.before(placeholder);

    const backdrop = document.createElement('div');
    backdrop.className = 'plot-lightbox-backdrop';
    const dialog = document.createElement('div');
    dialog.className = 'plot-lightbox-dialog glass';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const head = document.createElement('div');
    head.className = 'plot-lightbox-head';
    const hint = document.createElement('span');
    hint.className = 'plot-lightbox-hint';
    hint.textContent = 'Clicca fuori o premi Esc per ridurre';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'plot-lightbox-close';
    closeBtn.title = 'Riduci (Esc)';
    closeBtn.setAttribute('aria-label', 'Chiudi grafico ingrandito');
    closeBtn.textContent = '×';
    head.append(hint, closeBtn);
    const stage = document.createElement('div');
    stage.className = 'plot-lightbox-stage';
    dialog.append(head, stage);
    backdrop.append(dialog);
    document.body.append(backdrop);

    stage.append(element);
    element.classList.add('expanded');
    resize();
    paintNow();

    const lastRect = dialog.getBoundingClientRect();
    dialog.style.transition = 'none';
    dialog.style.transform = flipTransform(firstRect, lastRect);
    void dialog.offsetWidth;
    requestAnimationFrame(() => {
      dialog.style.transition = '';
      dialog.style.transform = '';
      backdrop.classList.add('open');
    });

    let closing = false;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      controller.close(false);
    };
    const finish = (): void => {
      window.removeEventListener('keydown', onKey, { capture: true });
      if (placeholder.parentNode) placeholder.before(element);
      placeholder.remove();
      element.classList.remove('expanded');
      backdrop.remove();
      lightbox = null;
      if (activeLightbox === controller) activeLightbox = null;
      if (!dead) { resize(); paintNow(); }
    };
    const controller: LightboxController = {
      close(instant = false) {
        if (closing) return;
        closing = true;
        if (instant || reducedMotion() || !placeholder.isConnected) { finish(); return; }
        const from = placeholder.getBoundingClientRect();
        const now = dialog.getBoundingClientRect();
        dialog.style.transition = '';
        dialog.style.transform = flipTransform(from, now);
        backdrop.classList.remove('open');
        let finished = false;
        const done = (): void => {
          if (finished) return;
          finished = true;
          dialog.removeEventListener('transitionend', onEnd);
          window.clearTimeout(timer);
          finish();
        };
        const onEnd = (e: TransitionEvent): void => { if (e.target === dialog && e.propertyName === 'transform') done(); };
        dialog.addEventListener('transitionend', onEnd);
        const timer = window.setTimeout(done, LIGHTBOX_MS + 40);
      },
    };
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) controller.close(false); });
    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); controller.close(false); });
    window.addEventListener('keydown', onKey, { capture: true });
    lightbox = controller;
    activeLightbox = controller;
  };

  expandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    expandBtn.blur();
    openLightbox();
  });
  if (interactiveScrub) canvas.addEventListener('dblclick', () => { if (!expanded()) openLightbox(); });
  else element.addEventListener('click', () => { if (!expanded()) openLightbox(); });

  return {
    element, canvas, request,
    dispose: () => {
      lightbox?.close(true);
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      element.remove();
    },
  };
}

// ----------------------------------------------------------------------------- axes helpers

interface Frame { l: number; t: number; r: number; b: number; x0: number; x1: number; y0: number; y1: number; log?: boolean }
const sx = (f: Frame, x: number): number => f.l + ((x - f.x0) / (f.x1 - f.x0)) * (f.r - f.l);
const sy = (f: Frame, y: number): number => {
  if (f.log) {
    const a = Math.log10(f.y0), b = Math.log10(f.y1);
    return f.b - ((Math.log10(Math.max(y, 1e-300)) - a) / (b - a)) * (f.b - f.t);
  }
  return f.b - ((y - f.y0) / (f.y1 - f.y0)) * (f.b - f.t);
};
const invX = (f: Frame, px: number): number => f.x0 + ((px - f.l) / (f.r - f.l)) * (f.x1 - f.x0);

function niceTicks(a: number, b: number, n = 5): { ticks: number[]; step: number } {
  const span = b - a;
  if (!(span > 0)) return { ticks: [a], step: 1 };
  const raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), r = raw / mag;
  const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { ticks, step };
}
const fmtTick = (v: number, step: number): string => v.toFixed(clamp(-Math.floor(Math.log10(step) + 1e-9), 0, 4));
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const pow10Label = (e: number): string => `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`;

interface Tick { v: number; label: string }
function autoTicks(a: number, b: number, n: number): Tick[] {
  const { ticks, step } = niceTicks(a, b, n);
  return ticks.map((v) => ({ v, label: fmtTick(v, step) }));
}

function drawAxes(g: CanvasRenderingContext2D, f: Frame, xLabel: string, yLabel: string, xt?: Tick[], yt?: Tick[]): void {
  const xs = xt ?? autoTicks(f.x0, f.x1, Math.max(3, Math.floor((f.r - f.l) / 70)));
  const ys = yt ?? autoTicks(f.y0, f.y1, Math.max(3, Math.floor((f.b - f.t) / 38)));
  g.save();
  g.lineWidth = 1;
  g.strokeStyle = C.grid;
  g.beginPath();
  for (const t of xs) { const x = Math.round(sx(f, t.v)) + 0.5; g.moveTo(x, f.t); g.lineTo(x, f.b); }
  for (const t of ys) { const y = Math.round(sy(f, t.v)) + 0.5; g.moveTo(f.l, y); g.lineTo(f.r, y); }
  g.stroke();
  g.strokeStyle = C.axis;
  g.beginPath();
  g.moveTo(f.l + 0.5, f.t); g.lineTo(f.l + 0.5, f.b + 0.5); g.lineTo(f.r, f.b + 0.5);
  g.stroke();
  g.font = plotFont();
  g.fillStyle = C.muted;
  g.textAlign = 'center'; g.textBaseline = 'top';
  for (const t of xs) g.fillText(t.label, sx(f, t.v), f.b + 4);
  g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const t of ys) g.fillText(t.label, f.l - 5, sy(f, t.v));
  g.fillStyle = C.text;
  g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.fillText(xLabel, (f.l + f.r) / 2, f.b + (isBig() ? 37 : 31));
  if (yLabel) {
    g.translate(11, (f.t + f.b) / 2);
    g.rotate(-Math.PI / 2);
    g.textBaseline = 'middle';
    g.fillText(yLabel, 0, 0);
  }
  g.restore();
}

function tracePath(g: CanvasRenderingContext2D, f: Frame, xs: ArrayLike<number>, ys: ArrayLike<number>, step = false): void {
  g.beginPath();
  let pen = false, prevY = 0;
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(ys[i]) || !Number.isFinite(xs[i])) { pen = false; continue; }
    const X = sx(f, xs[i]), Y = sy(f, ys[i]);
    if (!pen) g.moveTo(X, Y);
    else { if (step) g.lineTo(X, prevY); g.lineTo(X, Y); }
    pen = true;
    prevY = Y;
  }
}

function glowStroke(g: CanvasRenderingContext2D, color: string | CanvasGradient, width: number, blur: number, glowColor?: string): void {
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.shadowColor = glowColor ?? (typeof color === 'string' ? color : C.cyan);
  g.shadowBlur = blur;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.restore();
}

function clipFrame(g: CanvasRenderingContext2D, f: Frame, revealX = f.r): void {
  g.beginPath();
  g.rect(f.l, f.t - 2, revealX - f.l, f.b - f.t + 4);
  g.clip();
}

function bead(g: CanvasRenderingContext2D, x: number, y: number, color: string, r = 5): void {
  g.save();
  g.shadowColor = color; g.shadowBlur = 16;
  g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawTitle(g: CanvasRenderingContext2D, text: string, x = 12, y = 9, color: string = C.text): void {
  g.save(); g.font = plotFontB(); g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText(text, x, y); g.restore();
}

function drawLegend(g: CanvasRenderingContext2D, items: { name: string; color: string; dashed?: boolean }[], right: number, top: number): void {
  g.save(); g.font = plotFont(); g.textAlign = 'right'; g.textBaseline = 'middle';
  items.forEach((it, i) => {
    const y = top + i * lineH();
    g.fillStyle = C.text; g.fillText(it.name, right - 22, y);
    g.strokeStyle = it.color; g.lineWidth = 2; g.setLineDash(it.dashed ? [4, 3] : []);
    g.beginPath(); g.moveTo(right - 18, y); g.lineTo(right, y); g.stroke();
  });
  g.restore();
}

function drawReadout(g: CanvasRenderingContext2D, lines: string[], right: number, top: number, accent: string): void {
  g.save(); g.font = plotFontB();
  const lh = lineH();
  const wBox = Math.max(...lines.map((l) => g.measureText(l).width)) + 16, hBox = lines.length * lh + 8;
  g.fillStyle = 'rgba(5, 9, 22, 0.78)'; g.strokeStyle = accent; g.globalAlpha = 0.95; g.lineWidth = 1;
  g.beginPath(); g.roundRect(right - wBox, top, wBox, hBox, 6); g.fill(); g.stroke();
  g.fillStyle = C.text; g.textAlign = 'left'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, right - wBox + 8, top + 5 + i * lh));
  g.restore();
}

function badge(g: CanvasRenderingContext2D, text: string, right: number, top: number, color: string): void {
  g.save(); g.font = '700 11px Inter, system-ui, sans-serif';
  const wB = g.measureText(text).width + 16;
  g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = color;
  g.beginPath(); g.roundRect(right - wB, top, wB, 19, 10); g.fill();
  g.shadowBlur = 0; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, right - wB / 2, top + 10); g.restore();
}

/** Linear (or step) interpolation of y at x on a monotone x grid. */
function interp(xs: number[], ys: number[], x: number, step = false): number {
  const n = Math.min(xs.length, ys.length);
  if (n === 0) return NaN;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  if (step) return ys[lo];
  const s = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + s * (ys[hi] - ys[lo]);
}

// ----------------------------------------------------------------------------- 1 · potential plot

interface KindSpec {
  title: string; formula: string; xLabel: string; sym: string; unit: string; dec: number;
  xr: [number, number]; yr: [number, number]; bead: [number, number]; fn: (x: number) => number; xTicks?: number[];
}
const DEG = Math.PI / 180, LJ_S = 0.34, LJ_E = 0.996;
const KINDS: Record<PotentialKind, KindSpec> = {
  bond: { title: 'Legami', formula: 'V = ½ k_b (r − r₀)²', xLabel: 'distanza r (nm)', sym: 'r', unit: 'nm', dec: 3,
    xr: [0.07, 0.15], yr: [0, 240], bead: [0.083, 0.135], fn: (r) => 0.5 * 284512 * (r - 0.109) ** 2 },
  angle: { title: 'Angoli', formula: 'V = ½ k_θ (θ − θ₀)²', xLabel: 'angolo θ (gradi)', sym: 'θ', unit: '°', dec: 1,
    xr: [85, 134], yr: [0, 40], bead: [93, 126], fn: (t) => 0.5 * 418.4 * ((t - 109.5) * DEG) ** 2 },
  dihedral: { title: 'Diedri', formula: 'V = k_φ [1 + cos(3φ)]', xLabel: 'diedro φ (gradi)', sym: 'φ', unit: '°', dec: 0,
    xr: [-180, 180], yr: [0, 14], bead: [-180, 180], fn: (p) => 6 * (1 + Math.cos(3 * p * DEG)),
    xTicks: [-180, -120, -60, 0, 60, 120, 180] },
  lj: { title: 'Lennard-Jones', formula: 'V = 4ε[(σ/r)¹² − (σ/r)⁶]', xLabel: 'distanza r (nm)', sym: 'r', unit: 'nm', dec: 3,
    xr: [0.29, 0.9], yr: [-1.3, 2.5], bead: [0.325, 0.85], fn: (r) => 4 * LJ_E * ((LJ_S / r) ** 12 - (LJ_S / r) ** 6) },
  coulomb: { title: 'Coulomb', formula: 'V = q₁q₂ / (4πε₀ r)', xLabel: 'distanza r (nm)', sym: 'r', unit: 'nm', dec: 3,
    xr: [0.2, 1.5], yr: [-720, 720], bead: [0.24, 1.4], fn: (r) => 138.935 / r },
};

/** Exact geometry measured on the 3D molecule (Ch 02 `topol.top` monitor) plus the matched force-field parameters. */
export interface PotentialOverride {
  /** Actual measured physical x value (nm for bond/lj, degrees for angle/dihedral); `null` while the tuple is incomplete. */
  value: number | null;
  /** nm (bond) */
  r0?: number;
  /** degrees (angle) */
  theta0?: number;
  /** kJ/(mol·nm²) or kJ/(mol·rad²) */
  k?: number;
  /** kJ/mol (dihedral) */
  kd?: number;
  /** multiplicity (dihedral) */
  pn?: number;
  /** degrees (dihedral) */
  phase?: number;
}

export interface PotentialPlotHandle {
  element: HTMLElement;
  setKind(kind: PotentialKind): void;
  setBead(xNorm: number): void;
  /** Lock the bead to an exact measured value (and real parameters); `null` restores the `setBead` demo mode. */
  setMeasurement(m: PotentialOverride | null): void;
  dispose(): void;
}

const fmtNum = (v: number, dec: number): string => v.toFixed(dec).replace('.', ',');
const wrapDeg = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

/** Spec of `kind` re-fitted around the measured tuple's real force-field parameters. */
function measuredSpec(kind: PotentialKind, m: PotentialOverride): KindSpec & { eq?: number; note?: string } {
  const base = KINDS[kind];
  if (kind === 'bond' && m.r0 !== undefined && m.k !== undefined) {
    const r0 = m.r0, kb = m.k, fn = (r: number): number => 0.5 * kb * (r - r0) ** 2;
    return { ...base, dec: 4, xr: [Math.max(0.06, r0 - 0.032), r0 + 0.032], yr: [0, Math.max(20, fn(r0 + 0.025) * 1.1)], fn, eq: r0,
      note: `r₀ = ${fmtNum(r0, 4)} nm · k_b = ${Math.round(kb).toLocaleString('it-IT')}` };
  }
  if (kind === 'angle' && m.theta0 !== undefined && m.k !== undefined) {
    const t0 = m.theta0, kt = m.k, fn = (t: number): number => 0.5 * kt * ((t - t0) * DEG) ** 2;
    return { ...base, xr: [t0 - 25, t0 + 25], yr: [0, Math.max(20, fn(t0 + 22) * 1.1)], fn, eq: t0,
      note: `θ₀ = ${fmtNum(t0, 2)}° · k_θ = ${fmtNum(kt, 1)}` };
  }
  if (kind === 'dihedral') {
    const xTicks = [-180, -120, -60, 0, 60, 120, 180];
    if (m.kd !== undefined && m.kd > 0 && m.pn) {
      const kd = m.kd, pn = m.pn, ph = m.phase ?? 0;
      return { ...base, dec: 1, xr: [-180, 180], xTicks, yr: [0, Math.max(2, kd * 2.2)],
        fn: (p) => kd * (1 + Math.cos((pn * p - ph) * DEG)), formula: 'V = k_d [1 + cos(nφ − δ)]',
        note: `k_d = ${fmtNum(kd, 3)} kJ/mol · n = ${pn} · δ = ${fmtNum(ph, 0)}°` };
    }
    if (m.kd !== undefined) {
      return { ...base, dec: 1, xr: [-180, 180], xTicks, yr: [0, 2], fn: () => 0, formula: 'V = k_d [1 + cos(nφ − δ)]',
        note: 'k_d = 0: nessuna barriera torsionale' };
    }
    return { ...base, dec: 1, xTicks };
  }
  if (kind === 'lj') return { ...base, xr: [0.22, 0.9] };
  return base;
}

export function createPotentialPlot(container: HTMLElement, opts: PlotSize = {}): PotentialPlotHandle {
  let kind: PotentialKind = 'bond', xNorm = 0.5, revealStart = -1;
  let meas: PotentialOverride | null = null;
  const N = 260;

  const paint: Painter = (g, w, h, now) => {
    const spec = meas ? measuredSpec(kind, meas) : null;
    const k: KindSpec = spec ?? KINDS[kind], col = POTENTIAL_COLORS[kind];
    if (revealStart < 0) revealStart = now;
    const p = clamp((now - revealStart) / 520, 0, 1), ease = 1 - (1 - p) ** 3;
    const noteRow = spec?.note ? (isBig(w) ? 18 : 15) : 0;
    const f: Frame = { l: marginL(w), t: (isBig(w) ? 38 : 32) + noteRow, r: w - 12, b: marginB(w, h), x0: k.xr[0], x1: k.xr[1], y0: k.yr[0], y1: k.yr[1] };
    drawTitle(g, k.title, 12, 9, col);
    g.save(); g.font = plotFont(); g.fillStyle = C.muted; g.textBaseline = 'top';
    g.fillText(k.formula, 14 + g.measureText(k.title).width * 1.12 + 8, 10); g.restore();
    drawAxes(g, f, k.xLabel, 'V (kJ/mol)', k.xTicks?.map((v) => ({ v, label: `${v}` })));

    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i <= N; i++) { const x = k.xr[0] + ((k.xr[1] - k.xr[0]) * i) / N; xs.push(x); ys.push(k.fn(x)); }
    // demo mode: bead driven by setBead(xNorm); measurement mode: bead locked to the exact measured value
    const measured = meas ? (meas.value === null ? null : kind === 'dihedral' ? wrapDeg(meas.value) : meas.value) : undefined;
    const bx = measured === undefined ? k.bead[0] + (k.bead[1] - k.bead[0]) * clamp(xNorm, 0, 1) : clamp(measured ?? 0, k.xr[0], k.xr[1]);
    const showBead = measured !== null;

    g.save();
    clipFrame(g, f, f.l + (f.r - f.l) * ease);
    if (kind === 'lj' || kind === 'coulomb') {
      g.strokeStyle = C.axis; g.setLineDash([3, 4]); g.beginPath();
      g.moveTo(f.l, sy(f, 0)); g.lineTo(f.r, sy(f, 0)); g.stroke(); g.setLineDash([]);
    }
    if (kind === 'lj') {
      const wallX = sx(f, LJ_S), grad = g.createLinearGradient(f.l, 0, wallX, 0);
      grad.addColorStop(0, 'rgba(236, 70, 71, 0.28)'); grad.addColorStop(1, 'rgba(236, 70, 71, 0.02)');
      g.fillStyle = grad; g.fillRect(f.l, f.t, wallX - f.l, f.b - f.t);
      const iw = xs.findIndex((x) => x >= LJ_S);
      tracePath(g, f, xs.slice(0, iw + 1), ys.slice(0, iw + 1)); glowStroke(g, C.crimson, 2.6, 14);
      tracePath(g, f, xs.slice(iw), ys.slice(iw)); glowStroke(g, col, 2.4, 12);
      const rMin = 2 ** (1 / 6) * LJ_S;
      g.strokeStyle = 'rgba(242, 193, 78, 0.45)'; g.setLineDash([2, 4]); g.beginPath();
      g.moveTo(sx(f, rMin), sy(f, -LJ_E)); g.lineTo(sx(f, rMin), f.b); g.stroke(); g.setLineDash([]);
      g.font = plotFontB(); g.fillStyle = C.crimson; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText('parete r⁻¹²', wallX + 6, f.t + 4);
      g.fillStyle = col; g.font = plotFont(); g.fillText('−ε', sx(f, rMin) + 5, sy(f, -LJ_E) + 4);
    } else if (kind === 'coulomb') {
      tracePath(g, f, xs, ys); glowStroke(g, C.orange, 2.4, 12);
      tracePath(g, f, xs, ys.map((v) => -v)); glowStroke(g, C.blue, 2.4, 12);
    } else {
      tracePath(g, f, xs, ys); glowStroke(g, col, 2.4, 12);
    }
    if (spec?.eq !== undefined) {
      const X = sx(f, spec.eq);
      g.strokeStyle = 'rgba(203, 213, 225, 0.35)'; g.setLineDash([2, 4]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(X, f.t); g.lineTo(X, f.b); g.stroke(); g.setLineDash([]);
    }

    // bead + drop line
    const beads: [number, string][] = !showBead ? [] : kind === 'coulomb' ? [[k.fn(bx), C.orange], [-k.fn(bx), C.blue]] : [[k.fn(bx), kind === 'lj' && bx < LJ_S ? C.crimson : col]];
    for (const [v, c] of beads) {
      const X = sx(f, bx), Y = sy(f, clamp(v, k.yr[0], k.yr[1]));
      g.strokeStyle = c; g.globalAlpha = 0.55; g.setLineDash([3, 3]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X, f.b); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      bead(g, X, Y, c);
    }
    g.restore();

    if (kind === 'coulomb') drawLegend(g, [{ name: 'stesso segno (repulsione)', color: C.orange }, { name: 'segno opposto (attrazione)', color: C.blue }], f.r - 4, f.b - 26);
    if (!showBead) {
      drawReadout(g, ['Seleziona gli atomi'], f.r - 2, f.t + 2, col);
    } else {
      // measured value shown exactly (even when it falls outside the plotted window)
      const xv = measured ?? bx;
      const xTxt = `${k.sym} = ${xv.toFixed(k.dec)} ${k.unit}`.replace(' °', '°');
      const vTxt = kind === 'coulomb' ? `V = ±${k.fn(bx).toFixed(1)} kJ/mol` : `V = ${k.fn(measured ?? bx).toFixed(2)} kJ/mol`;
      drawReadout(g, [xTxt, vTxt], f.r - 2, f.t + 2, col);
    }
    if (spec?.note) {
      g.save(); g.font = plotFont(); g.fillStyle = 'rgba(203, 213, 225, 0.82)'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(spec.note, 14, isBig(w) ? 31 : 26); g.restore();
    }
    return p < 1;
  };

  const s = createSurface(container, opts, 230, paint);
  return {
    element: s.element,
    setKind(next) { if (next !== kind) { kind = next; revealStart = -1; s.request(); } },
    setBead(x) { xNorm = x; s.request(); },
    setMeasurement(m) { meas = m; s.request(); },
    dispose: s.dispose,
  };
}

// ----------------------------------------------------------------------------- 2 · leap-frog plot

const OMEGA = 1, DT_MAX = 2 / OMEGA, T_END = 40;

/** Leap-frog on a unit harmonic oscillator (x₀ = 1, v₀ = 0); energy at integer steps. */
function integrateLeapFrog(dtRatio: number): { t: number[]; e: number[] } {
  const dt = Math.max(dtRatio, 0.02) * DT_MAX;
  const n = Math.min(4000, Math.ceil(T_END / dt));
  let x = 1, vHalf = 0.5 * dt * OMEGA * OMEGA * x; // v(−Δt/2)
  const t: number[] = [], e: number[] = [];
  for (let i = 0; i <= n; i++) {
    const vNext = vHalf - dt * OMEGA * OMEGA * x;
    const v = 0.5 * (vHalf + vNext);
    const E = 0.5 * (OMEGA * OMEGA * x * x + v * v);
    t.push(i * dt); e.push(E);
    if (E > 1e7) break;
    x += dt * vNext; vHalf = vNext;
  }
  return { t, e };
}

export interface LeapFrogPlotHandle { element: HTMLElement; setState(dtRatio: number, phase: number): void; dispose(): void }

export function createLeapFrogPlot(container: HTMLElement, opts: PlotSize = {}): LeapFrogPlotHandle {
  let ratio = 0.3, phase = 0, cacheRatio = NaN;
  let data = { t: [] as number[], e: [] as number[] };

  const quad = (ax: number, bx: number, y: number, hgt: number, s: number): [number, number] => {
    const cx = (ax + bx) / 2, cy = y + 2 * hgt;
    return [(1 - s) ** 2 * ax + 2 * (1 - s) * s * cx + s * s * bx, (1 - s) ** 2 * y + 2 * (1 - s) * s * cy + s * s * y];
  };

  const paint: Painter = (g, w, h) => {
    if (ratio !== cacheRatio) { data = integrateLeapFrog(ratio); cacheRatio = ratio; }
    const unstable = ratio >= 1;
    const stripH = h * 0.35, base = stripH * 0.55, arcH = stripH * 0.3;
    const L = 30, R = w - 30, at = (u: number): number => L + (R - L) * (0.08 + 0.42 * u);

    // ---- top strip: staggered arches
    drawTitle(g, 'Leap-frog', 12, 6, C.text);
    g.save(); g.font = plotFont(); g.fillStyle = unstable ? C.crimson : C.muted; g.textAlign = 'right'; g.textBaseline = 'top';
    g.fillText(`ω·Δt = ${(ratio * DT_MAX * OMEGA).toFixed(2)}`, w - 38, 7); g.restore();
    g.strokeStyle = C.axis; g.lineWidth = 1; g.beginPath(); g.moveTo(L, base); g.lineTo(R, base); g.stroke();
    const arcs: { a: number; b: number; up: boolean; color: string }[] = [
      { a: 0, b: 1, up: true, color: C.cobalt }, { a: 0.5, b: 1.5, up: false, color: C.orange }, { a: 1, b: 2, up: true, color: C.cobalt },
    ];
    const ph = ((phase % 1) + 1) % 1, seg = Math.min(2, Math.floor(ph * 3)), local = ph * 3 - seg;
    arcs.forEach((arc, i) => {
      const ax = at(arc.a), bx = at(arc.b), hh = arc.up ? -arcH : arcH;
      g.beginPath(); g.moveTo(ax, base); g.quadraticCurveTo((ax + bx) / 2, base + 2 * hh, bx, base);
      g.globalAlpha = i === seg ? 1 : 0.45; glowStroke(g, arc.color, i === seg ? 2.4 : 1.6, i === seg ? 12 : 0); g.globalAlpha = 1;
      if (i === seg) {
        for (let k = 5; k >= 0; k--) {
          const [px, py] = quad(ax, bx, base, hh, clamp(local - k * 0.035, 0, 1));
          g.globalAlpha = k === 0 ? 1 : 0.12 * (6 - k);
          bead(g, px, py, arc.color, k === 0 ? 4.5 : 3);
        }
        g.globalAlpha = 1;
      }
    });
    const nodes: [number, string, string, boolean][] = [
      [0, 'x₀', C.cobalt, true], [1, 'x₁', C.cobalt, true], [2, 'x₂', C.cobalt, true], [0.5, 'v₁/₂', C.orange, false], [1.5, 'v₃/₂', C.orange, false],
    ];
    g.font = plotFontB(); g.textAlign = 'center';
    for (const [u, lab, c, isX] of nodes) {
      g.fillStyle = c; g.beginPath(); g.arc(at(u), base, 3.5, 0, Math.PI * 2); g.fill();
      g.textBaseline = isX ? 'top' : 'bottom'; g.fillText(lab, at(u), isX ? base + 6 : base - 6);
    }

    // ---- bottom: semilog total energy
    const f: Frame = { l: marginL(w), t: stripH + 14, r: w - 12, b: marginB(w, h), x0: 0, x1: T_END, y0: 1e-1, y1: 1e6, log: true };
    const yt: Tick[] = [];
    for (let e = -1; e <= 6; e++) yt.push({ v: 10 ** e, label: pow10Label(e) });
    drawAxes(g, f, 'tempo t·ω', 'E totale', undefined, yt);
    g.save();
    clipFrame(g, f);
    g.strokeStyle = 'rgba(203, 213, 225, 0.4)'; g.setLineDash([5, 4]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(f.l, sy(f, 0.5)); g.lineTo(f.r, sy(f, 0.5)); g.stroke(); g.setLineDash([]);
    g.font = plotFont(); g.fillStyle = C.muted; g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.fillText('E₀ = 0.5', f.r - 4, sy(f, 0.5) - 3);
    const ecl = data.e.map((v) => clamp(v, 1e-1, 1e7));
    tracePath(g, f, data.t, ecl);
    if (unstable) glowStroke(g, C.crimson, 2.4, 14);
    else {
      const grad = g.createLinearGradient(f.l, 0, f.r, 0);
      grad.addColorStop(0, C.cobalt); grad.addColorStop(1, C.green);
      glowStroke(g, grad, 2.2, 10, C.green);
    }
    if (data.t.length < 60) for (let i = 0; i < data.t.length; i++) {
      g.fillStyle = unstable ? C.crimson : C.green;
      g.beginPath(); g.arc(sx(f, data.t[i]), sy(f, ecl[i]), 2.2, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    if (unstable) badge(g, 'INSTABILE', f.r - 4, f.t + 4, C.crimson);
  };

  const s = createSurface(container, opts, 280, paint);
  return {
    element: s.element,
    setState(dtRatio, ph) { ratio = clamp(dtRatio, 0, 1.5); phase = ph; s.request(); },
    dispose: s.dispose,
  };
}

// ----------------------------------------------------------------------------- 3 · time series

export interface TimeSeries {
  name: string; color: string; x: number[]; y: number[]; step?: boolean; fillAlpha?: number;
  dots?: { x: number[]; y: number[]; color: string };
}
export interface TimeSeriesConfig {
  title?: string; xLabel: string; yLabel: string; series: TimeSeries[]; yMin?: number; yMax?: number;
  hLine?: { y: number; label: string; color?: string }; onClickX?: (xVal: number) => void; width?: number; height?: number;
}
export interface TimeSeriesHandle {
  element: HTMLElement;
  setCursorX(x: number | null): void;
  setHighlightX(x: number | null): void;
  setSeries(series: TimeSeries[]): void;
  dispose(): void;
}

const withAlpha = (color: string, a: number): string => {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

function dataRange(arrs: number[][], pad: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const a of arrs) for (const v of a) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (!Number.isFinite(lo)) return [0, 1];
  if (hi === lo) return [lo - 1, hi + 1];
  const p = (hi - lo) * pad;
  return [lo - p, hi + p];
}

export function createTimeSeriesPlot(container: HTMLElement, config: TimeSeriesConfig): TimeSeriesHandle {
  let series = config.series, cursor: number | null = null, highlight: number | null = null;
  let frame: Frame | null = null;

  const paint: Painter = (g, w, h) => {
    const [x0, x1] = dataRange(series.map((s) => s.x), 0);
    const ys = series.map((s) => s.y);
    if (config.hLine) ys.push([config.hLine.y]);
    const [ay, by] = dataRange(ys, 0.06);
    const f: Frame = { l: marginL(w, 52), t: config.title ? (isBig(w) ? 36 : 30) : 12, r: w - 12, b: marginB(w, h), x0, x1, y0: config.yMin ?? ay, y1: config.yMax ?? by };
    frame = f;
    if (config.title) drawTitle(g, config.title);
    drawAxes(g, f, config.xLabel, config.yLabel);
    g.save();
    clipFrame(g, f);
    if (config.hLine) {
      const c = config.hLine.color ?? C.muted, Y = sy(f, config.hLine.y);
      g.strokeStyle = c; g.setLineDash([5, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(f.l, Y); g.lineTo(f.r, Y); g.stroke(); g.setLineDash([]);
      g.font = plotFont(); g.fillStyle = c; g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText(config.hLine.label, f.r - 4, Y - 3);
    }
    for (const s of series) {
      if (s.fillAlpha && s.x.length > 1) {
        tracePath(g, f, s.x, s.y, s.step);
        g.lineTo(sx(f, s.x[s.x.length - 1]), f.b); g.lineTo(sx(f, s.x[0]), f.b); g.closePath();
        g.fillStyle = withAlpha(s.color, s.fillAlpha); g.fill();
      }
      tracePath(g, f, s.x, s.y, s.step); glowStroke(g, s.color, 1.8, 8);
      if (s.dots) {
        g.fillStyle = s.dots.color;
        for (let i = 0; i < s.dots.x.length; i++) { g.beginPath(); g.arc(sx(f, s.dots.x[i]), sy(f, s.dots.y[i]), 2.6, 0, Math.PI * 2); g.fill(); }
      }
    }
    if (highlight !== null) {
      const X = sx(f, highlight);
      g.fillStyle = withAlpha(C.orange, 0.12); g.fillRect(X - 5, f.t, 10, f.b - f.t);
      g.strokeStyle = C.orange; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X, f.t); g.lineTo(X, f.b); g.stroke(); g.setLineDash([]);
    }
    if (cursor !== null) {
      const X = sx(f, cursor);
      g.strokeStyle = C.cyan; g.lineWidth = 1.4; g.shadowColor = C.cyan; g.shadowBlur = 8;
      g.beginPath(); g.moveTo(X, f.t); g.lineTo(X, f.b); g.stroke(); g.shadowBlur = 0;
      for (const s of series) bead(g, X, sy(f, interp(s.x, s.y, cursor, s.step)), s.color, 3.6);
    }
    g.restore();
    if (series.length > 1) drawLegend(g, series, f.r - 4, Math.max(f.t + 10, 40));
  };

  const s = createSurface(container, config, 220, paint, Boolean(config.onClickX));
  const abort = new AbortController();
  if (config.onClickX) {
    const cb = config.onClickX;
    s.canvas.style.cursor = 'crosshair';
    const scrub = (e: PointerEvent): void => {
      if (!frame) return;
      const px = e.clientX - s.canvas.getBoundingClientRect().left;
      if (px < frame.l - 4 || px > frame.r + 4) return;
      cb(clamp(invX(frame, px), frame.x0, frame.x1));
    };
    s.canvas.addEventListener('pointerdown', (e) => { s.canvas.setPointerCapture(e.pointerId); scrub(e); }, { signal: abort.signal });
    s.canvas.addEventListener('pointermove', (e) => { if (e.buttons & 1) scrub(e); }, { signal: abort.signal });
  }
  return {
    element: s.element,
    setCursorX(x) { if (x !== cursor) { cursor = x; s.request(); } },
    setHighlightX(x) { if (x !== highlight) { highlight = x; s.request(); } },
    setSeries(next) { series = next; s.request(); },
    dispose: () => { abort.abort(); s.dispose(); },
  };
}

// ----------------------------------------------------------------------------- 4 · distribution

export interface DistCurve { name: string; color: string; x: number[]; y: number[]; dashed?: boolean; fillAlpha?: number }
export interface DistPlotConfig {
  title?: string; xLabel: string; yLabel?: string; curves: DistCurve[];
  vLine?: { x: number; label: string; color?: string }; width?: number; height?: number;
}
export interface DistPlotHandle {
  element: HTMLElement;
  updateCurves(curves: DistCurve[], vLine?: DistPlotConfig['vLine']): void;
  dispose(): void;
}

export function createDistributionPlot(container: HTMLElement, config: DistPlotConfig): DistPlotHandle {
  let curves = config.curves, vLine = config.vLine;

  const paint: Painter = (g, w, h) => {
    const [x0, x1] = dataRange(curves.map((c) => c.x), 0);
    const [lo, hi] = dataRange(curves.map((c) => c.y), 0);
    const f: Frame = { l: marginL(w, 52), t: config.title ? (isBig(w) ? 36 : 30) : 12, r: w - 12, b: marginB(w, h), x0, x1, y0: Math.min(0, lo), y1: hi > 0 ? hi * 1.12 : 1 };
    if (config.title) drawTitle(g, config.title);
    drawAxes(g, f, config.xLabel, config.yLabel ?? 'densità di probabilità');
    g.save();
    clipFrame(g, f);
    for (const c of curves) {
      if (c.fillAlpha && c.x.length > 1) {
        tracePath(g, f, c.x, c.y);
        g.lineTo(sx(f, c.x[c.x.length - 1]), sy(f, 0)); g.lineTo(sx(f, c.x[0]), sy(f, 0)); g.closePath();
        g.fillStyle = withAlpha(c.color, c.fillAlpha); g.fill();
      }
      tracePath(g, f, c.x, c.y);
      g.save(); g.setLineDash(c.dashed ? [6, 4] : []); glowStroke(g, c.color, 2, c.dashed ? 0 : 10); g.restore();
    }
    if (vLine) {
      const X = sx(f, vLine.x), col = vLine.color ?? C.orange;
      g.strokeStyle = col; g.lineWidth = 1.4; g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(X, f.t); g.lineTo(X, f.b); g.stroke(); g.setLineDash([]);
    }
    g.restore();
    const legTop = Math.max(f.t + 10, 40), lh = lineH();
    drawLegend(g, curves, f.r - 4, legTop);
    if (vLine) {
      // Collision-free label on a dark backing pill: prefer the top-left of the line, never over the legend
      const X = sx(f, vLine.x), col = vLine.color ?? C.orange;
      g.save();
      g.font = plotFont();
      const legW = Math.max(0, ...curves.map((c) => g.measureText(c.name).width)) + 22;
      const leg = { l: f.r - 4 - legW - 4, r: f.r, t: legTop - lh / 2 - 2, b: legTop + (curves.length - 1) * lh + lh / 2 + 2 };
      g.font = plotFontB();
      const tw = g.measureText(vLine.label).width, padX = 5, bw = tw + padX * 2, bh = lh + 2;
      const below = leg.b + 4;
      const candidates: [number, number][] = [
        [X - 6 - bw, f.t + 4], [X + 6, f.t + 4], [X - 6 - bw, below], [X + 6, below],
      ];
      const fits = ([bx, by]: [number, number]): boolean =>
        bx >= f.l + 2 && bx + bw <= f.r - 2 && !(bx < leg.r && bx + bw > leg.l && by < leg.b && by + bh > leg.t);
      const [bx, by] = candidates.find(fits) ?? candidates[2];
      g.fillStyle = 'rgba(5, 9, 22, 0.82)';
      g.beginPath(); g.roundRect(bx, by, bw, bh, 4); g.fill();
      g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(vLine.label, bx + padX, by + bh / 2 + 0.5);
      g.restore();
    }
  };

  const s = createSurface(container, config, 220, paint);
  return {
    element: s.element,
    updateCurves(next, v) { curves = next; vLine = v ?? vLine; s.request(); },
    dispose: s.dispose,
  };
}
