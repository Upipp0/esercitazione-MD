/**
 * Smoked-glass starship HUD: mission bar, story card, reserved dock slots,
 * presenter / command drawers, warp banner and lecture high-contrast mode.
 * Pure DOM — no framework, safe on file://.
 */

export interface HudChapter {
  id: string;
  shortLabel: string;
  title: string;
  stationName: string;
}

export interface HudBeatView {
  chapterIndex: number;
  beatIndex: number;
  beatCount: number;
  stationName: string;
  chapterTitle: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  presenterNote?: string;
  bombinaCmd?: string;
}

export interface HudAudioView {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
}

export interface HudHandlers {
  onNext: () => void;
  onPrev: () => void;
  onChapter: (index: number) => void;
  onBeat: (index: number) => void;
  onToggleLecture: () => void;
  onToggleReducedMotion: () => void;
  onTogglePresenter: () => void;
  onToggleCommand: () => void;
  onToggleMusic: () => void;
  onMusicVolume: (v: number) => void;
  onToggleSfx: () => void;
  onUiClick: () => void;
}

const WARP_NS = 5;
const WARP_STEPS = 2_500_000;
const THIN = ' ';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, label: string, title?: string): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  if (title) b.title = title;
  return b;
}

function groupThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, THIN);
}

export class HudShell {
  readonly root: HTMLDivElement;
  /** Equation / plot mount slot inside the story card (M3). */
  readonly mathSlot: HTMLDivElement;
  /** Interactive chapter controls (sliders, toggles, buttons). */
  readonly controlsSlot: HTMLDivElement;
  /** Right dock (specimen inspector, topology monitor). */
  readonly rightSlot: HTMLDivElement;
  /** Bottom dock (sequence ribbon, trajectory timeline). */
  readonly bottomSlot: HTMLDivElement;

  private handlers: Partial<HudHandlers> = {};
  private chapters: HudChapter[] = [];

  private readonly pillNav: HTMLElement;
  private pills: HTMLButtonElement[] = [];
  private readonly stationBadge: HTMLSpanElement;
  private readonly lectureBtn: HTMLButtonElement;
  private readonly motionBtn: HTMLButtonElement;
  private readonly presenterBtn: HTMLButtonElement;
  private readonly commandBtn: HTMLButtonElement;
  private readonly musicBtn: HTMLButtonElement;
  private readonly musicSlider: HTMLInputElement;
  private readonly sfxBtn: HTMLButtonElement;

  private readonly card: HTMLElement;
  private readonly eyebrow: HTMLParagraphElement;
  private readonly title: HTMLHeadingElement;
  private readonly subtitle: HTMLParagraphElement;
  private readonly dots: HTMLDivElement;
  private readonly body: HTMLDivElement;
  private readonly prevBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;

  private readonly presenterDrawer: HTMLElement;
  private readonly presenterBody: HTMLDivElement;
  private readonly commandDrawer: HTMLElement;
  private readonly commandCode: HTMLElement;
  private readonly copyBtn: HTMLButtonElement;
  private copyTimer: number | undefined;
  private commandText = '';

  private readonly warpBanner: HTMLDivElement;
  private readonly warpRange: HTMLSpanElement;
  private readonly warpTime: HTMLSpanElement;
  private readonly warpSteps: HTMLSpanElement;
  private readonly warpBar: HTMLDivElement;

  private lecture = false;
  private reducedMotion = false;
  private presenterOpen = false;
  private commandOpen = false;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud-root');

    // ------------------------------------------------------------- mission bar
    const bar = el('header', 'mission-bar');
    const emblem = el('div', 'ship-emblem');
    emblem.append(el('span', 'ship-glyph'), el('span', 'ship-name', 'BOMBINA-IV'));
    this.pillNav = el('nav', 'chapter-pills');
    this.pillNav.setAttribute('aria-label', 'Stazioni');
    const station = el('div', 'station-badge');
    this.stationBadge = el('span', 'station-name', '—');
    station.append(el('span', 'station-dot'), this.stationBadge);

    const right = el('div', 'mission-controls');
    this.lectureBtn = button('hud-btn', 'Aula (L)', 'Modalità aula ad alto contrasto');
    this.motionBtn = button('hud-btn hud-btn-compact', 'Statico', 'Riduci animazioni e voli camera (G)');
    this.motionBtn.setAttribute('aria-pressed', 'false');
    this.presenterBtn = button('hud-btn', 'Aiuto (P)', 'Note di aiuto e suggerimenti (P)');
    this.commandBtn = button('hud-btn', 'Comandi (C)', 'Comando Bombina');
    const audioPill = el('div', 'audio-pill');
    this.musicBtn = button('audio-toggle', 'Musica', 'Musica ambientale (M)');
    this.musicSlider = el('input', 'audio-slider');
    this.musicSlider.type = 'range';
    this.musicSlider.min = '0';
    this.musicSlider.max = '1';
    this.musicSlider.step = '0.01';
    this.musicSlider.value = '0.55';
    this.musicSlider.setAttribute('aria-label', 'Volume musica');
    this.sfxBtn = button('audio-toggle', 'Effetti', 'Effetti sonori');
    audioPill.append(this.musicBtn, this.musicSlider, el('span', 'audio-sep'), this.sfxBtn);
    right.append(this.lectureBtn, this.motionBtn, this.presenterBtn, this.commandBtn, audioPill);
    bar.append(emblem, this.pillNav, station, right);

    // ------------------------------------------------------------- story card
    this.card = el('section', 'story-card');
    this.eyebrow = el('p', 'story-eyebrow');
    this.title = el('h1', 'story-title');
    this.subtitle = el('p', 'story-subtitle');
    this.dots = el('div', 'beat-dots');
    this.body = el('div', 'story-body');
    this.mathSlot = el('div', 'math-slot');
    this.controlsSlot = el('div', 'controls-slot');
    const footer = el('footer', 'story-footer');
    this.prevBtn = button('nav-btn', '← Indietro');
    this.nextBtn = button('nav-btn primary', 'Avanti →');
    footer.append(this.prevBtn, el('span', 'key-hint', '←/→ naviga · R reset vista'), this.nextBtn);
    const scroll = el('div', 'story-scroll');
    scroll.append(this.body, this.mathSlot, this.controlsSlot);
    this.card.append(this.eyebrow, this.title, this.subtitle, this.dots, scroll, footer);

    // ------------------------------------------------------------- docks
    this.rightSlot = el('div', 'dock-right');
    this.bottomSlot = el('div', 'dock-bottom');

    // ------------------------------------------------------------- drawers
    this.presenterDrawer = el('aside', 'drawer drawer-presenter');
    const pHead = el('div', 'drawer-head');
    const pClose = button('drawer-close', '×', 'Chiudi (P)');
    pHead.append(el('span', 'drawer-title', 'Aiuto e note'), pClose);
    this.presenterBody = el('div', 'drawer-body');
    this.presenterDrawer.append(pHead, this.presenterBody);

    this.commandDrawer = el('aside', 'drawer drawer-command');
    const cHead = el('div', 'drawer-head');
    const cClose = button('drawer-close', '×', 'Chiudi (C)');
    cHead.append(el('span', 'drawer-title', 'Comando Bombina'), cClose);
    const pre = el('pre', 'command-pre');
    this.commandCode = el('code');
    pre.append(this.commandCode);
    this.copyBtn = button('hud-btn copy-btn', 'Copia negli appunti');
    const cBody = el('div', 'drawer-body');
    cBody.append(pre, this.copyBtn);
    this.commandDrawer.append(cHead, cBody);

    // ------------------------------------------------------------- warp banner
    this.warpBanner = el('div', 'warp-banner');
    this.warpBanner.setAttribute('aria-hidden', 'true');
    const wTitle = el('div', 'warp-title', 'SALTO IPERSPAZIO');
    this.warpRange = el('span', 'warp-range', `0.00 → 5.00 ns · 2${THIN}500${THIN}000 passi`);
    const readout = el('div', 'warp-readout');
    this.warpTime = el('span', 'warp-time', '0.00 ns');
    this.warpSteps = el('span', 'warp-steps', '0 passi');
    readout.append(this.warpTime, el('span', 'warp-dot', '·'), this.warpSteps);
    const track = el('div', 'warp-track');
    this.warpBar = el('div', 'warp-bar');
    track.append(this.warpBar);
    this.warpBanner.append(wTitle, this.warpRange, readout, track);

    this.root.append(
      bar,
      this.card,
      this.rightSlot,
      this.bottomSlot,
      this.presenterDrawer,
      this.commandDrawer,
      this.warpBanner,
    );
    parent.append(this.root);

    // ------------------------------------------------------------- events
    const click = (b: HTMLElement, fn: () => void): void => {
      b.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        fn();
        if (b instanceof HTMLButtonElement) b.blur();
      });
    };
    click(this.prevBtn, () => this.handlers.onPrev?.());
    click(this.nextBtn, () => this.handlers.onNext?.());
    click(this.lectureBtn, () => this.handlers.onToggleLecture?.());
    click(this.motionBtn, () => this.handlers.onToggleReducedMotion?.());
    click(this.presenterBtn, () => this.handlers.onTogglePresenter?.());
    click(this.commandBtn, () => this.handlers.onToggleCommand?.());
    click(pClose, () => this.handlers.onTogglePresenter?.());
    click(cClose, () => this.handlers.onToggleCommand?.());
    click(this.musicBtn, () => this.handlers.onToggleMusic?.());
    click(this.sfxBtn, () => this.handlers.onToggleSfx?.());
    click(this.copyBtn, () => this.copyCommand());
    this.musicSlider.addEventListener('input', () => {
      this.handlers.onMusicVolume?.(Number(this.musicSlider.value));
    });
  }

  bind(handlers: Partial<HudHandlers>): void {
    this.handlers = { ...this.handlers, ...handlers };
  }

  // --------------------------------------------------------------------------- chapters & beats
  setChapters(chapters: HudChapter[]): void {
    this.chapters = chapters;
    this.pillNav.replaceChildren();
    this.pills = chapters.map((ch, i) => {
      const b = button('pill', '', `${ch.title} — ${ch.stationName}`);
      b.append(el('span', 'pill-label', ch.shortLabel), el('span', 'pill-progress'));
      b.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.handlers.onChapter?.(i);
        b.blur();
      });
      this.pillNav.append(b);
      return b;
    });
  }

  showBeat(view: HudBeatView): void {
    const ch = this.chapters[view.chapterIndex];
    this.pills.forEach((p, i) => {
      p.classList.toggle('active', i === view.chapterIndex);
      p.classList.toggle('done', i < view.chapterIndex);
      const progress = i < view.chapterIndex ? 1 : i === view.chapterIndex ? (view.beatIndex + 1) / Math.max(view.beatCount, 1) : 0;
      p.style.setProperty('--p', progress.toFixed(3));
      if (i === view.chapterIndex) p.setAttribute('aria-current', 'step');
      else p.removeAttribute('aria-current');
    });
    this.stationBadge.textContent = view.stationName;

    const label = ch ? ch.shortLabel : '';
    this.eyebrow.textContent = `${view.stationName} · ${label} · ${view.chapterTitle}`;
    this.title.textContent = view.title;
    this.subtitle.textContent = view.subtitle ?? '';
    this.subtitle.hidden = !view.subtitle;
    this.body.innerHTML = view.bodyHtml;

    this.dots.replaceChildren();
    for (let i = 0; i < view.beatCount; i++) {
      const d = button(`beat-dot${i === view.beatIndex ? ' active' : ''}${i < view.beatIndex ? ' done' : ''}`, '', `Passo ${i + 1}`);
      d.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.handlers.onBeat?.(i);
        d.blur();
      });
      this.dots.append(d);
    }
    this.dots.hidden = view.beatCount <= 1;

    const first = view.chapterIndex === 0 && view.beatIndex === 0;
    const last = view.chapterIndex === this.chapters.length - 1 && view.beatIndex === view.beatCount - 1;
    this.prevBtn.disabled = first;
    this.nextBtn.disabled = last;

    // drawers
    if (view.presenterNote) {
      this.presenterBody.textContent = view.presenterNote;
      this.presenterBody.classList.remove('empty');
    } else {
      this.presenterBody.textContent = 'Nessun suggerimento per questo passo.';
      this.presenterBody.classList.add('empty');
    }
    this.commandText = view.bombinaCmd ?? '';
    this.commandCode.textContent = this.commandText || '# Nessun comando per questo passo';
    this.copyBtn.disabled = !this.commandText;
    this.commandBtn.classList.toggle('has-content', Boolean(this.commandText));
    this.presenterBtn.classList.toggle('has-content', Boolean(view.presenterNote));
  }

  setNavBusy(busy: boolean): void {
    this.root.classList.toggle('nav-busy', busy);
  }

  /** Lightspeed jump in progress: fade out the story card, docks and drawers (banner stays). */
  setWarping(on: boolean): void {
    this.root.classList.toggle('warping', on);
  }

  clearSlots(): void {
    this.mathSlot.replaceChildren();
    this.controlsSlot.replaceChildren();
    this.rightSlot.replaceChildren();
    this.bottomSlot.replaceChildren();
  }

  // --------------------------------------------------------------------------- modes & drawers
  setLectureMode(on: boolean): void {
    this.lecture = on;
    document.body.classList.toggle('lecture-mode', on);
    this.lectureBtn.classList.toggle('on', on);
    this.lectureBtn.setAttribute('aria-pressed', String(on));
  }

  isLectureMode(): boolean {
    return this.lecture;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    document.body.classList.toggle('reduced-motion', on);
    this.motionBtn.classList.toggle('on', on);
    this.motionBtn.setAttribute('aria-pressed', String(on));
  }

  isReducedMotion(): boolean {
    return this.reducedMotion;
  }

  togglePresenter(force?: boolean): boolean {
    this.presenterOpen = force ?? !this.presenterOpen;
    this.presenterDrawer.classList.toggle('open', this.presenterOpen);
    this.presenterBtn.classList.toggle('on', this.presenterOpen);
    return this.presenterOpen;
  }

  toggleCommand(force?: boolean): boolean {
    this.commandOpen = force ?? !this.commandOpen;
    this.commandDrawer.classList.toggle('open', this.commandOpen);
    this.commandBtn.classList.toggle('on', this.commandOpen);
    return this.commandOpen;
  }

  private copyCommand(): void {
    const text = this.commandText;
    if (!text) return;
    const done = (ok: boolean): void => {
      this.copyBtn.textContent = ok ? 'Copiato ✓' : 'Copia non riuscita';
      this.copyBtn.classList.toggle('copied', ok);
      window.clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => {
        this.copyBtn.textContent = 'Copia negli appunti';
        this.copyBtn.classList.remove('copied');
      }, 1600);
    };
    const fallback = (): void => {
      const ta = el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
      done(ok);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        () => done(true),
        () => fallback(),
      );
    } else {
      fallback();
    }
  }

  // --------------------------------------------------------------------------- audio
  setAudioState(state: HudAudioView): void {
    this.musicBtn.classList.toggle('on', state.musicEnabled);
    this.musicBtn.setAttribute('aria-pressed', String(state.musicEnabled));
    this.sfxBtn.classList.toggle('on', state.sfxEnabled);
    this.sfxBtn.setAttribute('aria-pressed', String(state.sfxEnabled));
    this.musicSlider.disabled = !state.musicEnabled;
    if (document.activeElement !== this.musicSlider) this.musicSlider.value = String(state.musicVolume);
  }

  // --------------------------------------------------------------------------- warp
  showWarp(reverse: boolean): void {
    this.warpRange.textContent = reverse
      ? `5.00 → 0.00 ns · 2${THIN}500${THIN}000 passi`
      : `0.00 → 5.00 ns · 2${THIN}500${THIN}000 passi`;
    this.warpBanner.classList.toggle('reverse', reverse);
    this.setWarpProgress(0, reverse);
    this.warpBanner.classList.add('visible');
  }

  setWarpProgress(p: number, reverse: boolean): void {
    const clamped = Math.min(Math.max(p, 0), 1);
    const eased = clamped * clamped * (3 - 2 * clamped);
    const frac = reverse ? 1 - eased : eased;
    this.warpTime.textContent = `${(frac * WARP_NS).toFixed(2)} ns`;
    this.warpSteps.textContent = `${groupThousands(frac * WARP_STEPS)} passi`;
    this.warpBar.style.transform = `scaleX(${frac.toFixed(4)})`;
  }

  hideWarp(): void {
    this.warpBanner.classList.remove('visible');
  }
}
