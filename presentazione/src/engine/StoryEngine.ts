/**
 * Chapter / beat navigation with a cubic-eased Catmull-Rom camera rail,
 * lightspeed warp transitions, global keyboard shortcuts and URL-hash sync.
 */
import * as THREE from 'three';
import type { SpaceScene, StationMood } from './SpaceScene';
import type { AudioEngine } from './AudioEngine';
import type { HudShell } from '../ui/HudShell';
import { closePlotLightbox } from '../math3b1b/PlotCanvas';

export interface CameraPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface AppContext {
  space: SpaceScene;
  audio: AudioEngine;
  hud: HudShell;
  setPlayPauseHandler: (fn: (() => void) | null) => void;
  /** Smooth eased camera flight to `pose` (optional duration override, seconds). */
  flyTo: (pose: CameraPose, durationSec?: number) => void;
  /** Advance to the next beat / chapter (same as `→`; triggers warp when crossing `warpBefore`). */
  next: () => void;
}

export interface BeatDef {
  id: string;
  title: string;
  subtitle?: string;
  bodyHtml: string;
  presenterNote?: string;
  bombinaCmd?: string;
  camera: CameraPose;
  onEnter?: (ctx: AppContext) => void;
  onExit?: (ctx: AppContext) => void;
}

export interface ChapterDef {
  id: string;
  shortLabel: string;
  title: string;
  stationName: string;
  mood: StationMood;
  warpBefore?: boolean;
  beats: BeatDef[];
  mount?: (ctx: AppContext) => void;
  unmount?: (ctx: AppContext) => void;
  update?: (dt: number, elapsed: number, ctx: AppContext) => void;
}

interface Flight {
  curve: THREE.CatmullRomCurve3;
  target0: THREE.Vector3;
  target1: THREE.Vector3;
  fov0: number;
  fov1: number;
  t: number;
  duration: number;
}

const DEFAULT_FOV = 46;
const WARP_SEC = 2.5;
/** Gentle space-travel warp used when reduced motion is active (never skipped). */
const CALM_WARP_SEC = 1.2;

const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class StoryEngine {
  readonly ctx: AppContext;
  private readonly chapters: ChapterDef[];
  private chIdx = -1;
  private beatIdx = 0;
  private flight: Flight | null = null;
  private busy = false;
  private playPause: (() => void) | null = null;
  private lastHash = '';
  private reducedMotion = false;

  private readonly onKey = (e: KeyboardEvent): void => this.handleKey(e);
  private readonly onHashChange = (): void => {
    const h = window.location.hash;
    if (h && h !== this.lastHash) this.goToHash(h);
  };
  private readonly onControlsStart = (): void => {
    this.flight = null;
  };

  constructor(space: SpaceScene, audio: AudioEngine, hud: HudShell, chapters: ChapterDef[]) {
    if (chapters.length === 0) throw new Error('StoryEngine: no chapters');
    this.chapters = chapters;
    this.ctx = {
      space,
      audio,
      hud,
      setPlayPauseHandler: (fn) => {
        this.playPause = fn;
      },
      flyTo: (pose, durationSec) => this.flyTo(pose, durationSec),
      next: () => this.next(),
    };

    hud.setChapters(chapters.map((c) => ({ id: c.id, shortLabel: c.shortLabel, title: c.title, stationName: c.stationName })));
    hud.bind({
      onNext: () => this.next(),
      onPrev: () => this.prev(),
      onChapter: (i) => void this.goTo(i, 0),
      onBeat: (i) => void this.goTo(this.chIdx, i),
      onToggleLecture: () => this.toggleLecture(),
      onToggleReducedMotion: () => this.toggleReducedMotion(),
      onTogglePresenter: () => this.ctx.hud.togglePresenter(),
      onToggleCommand: () => this.ctx.hud.toggleCommand(),
      onToggleMusic: () => this.toggleMusic(),
      onMusicVolume: (v) => {
        audio.setMusicVolume(v);
        this.syncAudioHud();
      },
      onToggleSfx: () => {
        audio.setSfxEnabled(!audio.getState().sfxEnabled);
        this.syncAudioHud();
      },
      onUiClick: () => audio.playClick(),
    });
    this.syncAudioHud();

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.setReducedMotion(reduced);

    space.controls.addEventListener('start', this.onControlsStart);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('hashchange', this.onHashChange);
  }

  // --------------------------------------------------------------------------- lifecycle
  /** Enter the chapter/beat encoded in the URL hash, or the first beat. */
  start(): void {
    if (!this.goToHash(window.location.hash)) void this.goTo(0, 0);
  }

  get chapterIndex(): number {
    return this.chIdx;
  }

  get beatIndex(): number {
    return this.beatIdx;
  }

  get currentChapter(): ChapterDef | null {
    return this.chapters[this.chIdx] ?? null;
  }

  get currentBeat(): BeatDef | null {
    return this.currentChapter?.beats[this.beatIdx] ?? null;
  }

  update(dt: number, elapsed: number): void {
    if (this.flight) this.stepFlight(dt);
    const ch = this.currentChapter;
    if (ch?.update && !this.busy) ch.update(dt, elapsed, this.ctx);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('hashchange', this.onHashChange);
    this.ctx.space.controls.removeEventListener('start', this.onControlsStart);
    const ch = this.currentChapter;
    this.currentBeat?.onExit?.(this.ctx);
    ch?.unmount?.(this.ctx);
  }

  // --------------------------------------------------------------------------- navigation
  next(): void {
    const ch = this.currentChapter;
    if (!ch) return;
    if (this.beatIdx < ch.beats.length - 1) void this.goTo(this.chIdx, this.beatIdx + 1);
    else if (this.chIdx < this.chapters.length - 1) void this.goTo(this.chIdx + 1, 0);
  }

  prev(): void {
    if (this.chIdx < 0) return;
    if (this.beatIdx > 0) void this.goTo(this.chIdx, this.beatIdx - 1);
    else if (this.chIdx > 0) {
      const prevCh = this.chapters[this.chIdx - 1];
      void this.goTo(this.chIdx - 1, prevCh.beats.length - 1);
    }
  }

  nextChapter(): void {
    if (this.chIdx < this.chapters.length - 1) void this.goTo(this.chIdx + 1, 0);
  }

  prevChapter(): void {
    if (this.chIdx > 0) void this.goTo(this.chIdx - 1, 0);
    else if (this.beatIdx > 0) void this.goTo(0, 0);
  }

  goToHash(hash: string): boolean {
    const m = /^#?(.+)-(\d+)$/.exec(hash.trim());
    const id = (m ? m[1] : hash.replace(/^#/, '')).toLowerCase();
    if (!id) return false;
    const ci = this.chapters.findIndex((c) => c.id.toLowerCase() === id);
    if (ci < 0) return false;
    const bi = m ? Number(m[2]) : 0;
    void this.goTo(ci, bi);
    return true;
  }

  async goTo(chIdx: number, beatIdx: number): Promise<void> {
    if (this.busy) return;
    if (chIdx < 0 || chIdx >= this.chapters.length) return;
    const dest = this.chapters[chIdx];
    const bi = Math.min(Math.max(Math.floor(beatIdx), 0), dest.beats.length - 1);
    if (chIdx === this.chIdx && bi === this.beatIdx) return;

    const from = this.chIdx;
    const { audio, hud, space } = this.ctx;
    const dir: 1 | -1 = chIdx > from || (chIdx === from && bi > this.beatIdx) ? 1 : -1;

    // an expanded plot belongs to the beat being left: collapse it instantly (no orphaned lightbox)
    closePlotLightbox(true);

    // leave the current beat
    this.currentBeat?.onExit?.(this.ctx);

    if (chIdx !== from) {
      const leaving = this.currentChapter;
      leaving?.unmount?.(this.ctx);

      const warp = from >= 0 && this.crossesWarp(from, chIdx);
      if (warp) {
        const reverse = chIdx < from;
        const pose = dest.beats[bi].camera;
        const calm = this.reducedMotion;
        this.busy = true;
        hud.setNavBusy(true);
        this.flight = null;
        audio.unlock();
        // clean cinematic viewport: no side HUD, no static protein / deck mid-jump
        const prevDeckVis = space.deckGroup.visible;
        space.stageGroup.visible = false;
        space.deckGroup.visible = false;
        space.controls.enabled = false;
        hud.setWarping(true);
        hud.showWarp(reverse);
        if (!calm) audio.playWarp(reverse);
        let snapped = false;
        await space.triggerWarp(
          calm ? CALM_WARP_SEC : WARP_SEC,
          reverse,
          (p) => {
            hud.setWarpProgress(p, reverse);
            if (!snapped && p >= 0.5) {
              snapped = true;
              this.snapTo(pose);
              space.setStationMood(dest.mood);
              space.controls.update();
            }
          },
          calm,
        );
        if (!snapped) this.snapTo(pose);
        hud.hideWarp();
        hud.setWarping(false);
        space.stageGroup.visible = true;
        space.deckGroup.visible = dest.id !== '04' ? true : prevDeckVis;
        space.controls.enabled = true;
        space.controls.update();
        this.busy = false;
        hud.setNavBusy(false);
      }

      this.chIdx = chIdx;
      this.beatIdx = bi;
      space.setStationMood(dest.mood);
      audio.setMood(dest.mood);
      dest.mount?.(this.ctx);
      this.enterBeat(warp ? 'none' : from < 0 ? 'snap' : 'fly');
      if (!warp && from >= 0) audio.playNav(dir);
      return;
    }

    this.beatIdx = bi;
    this.enterBeat('fly');
    audio.playNav(dir);
  }

  resetCamera(): void {
    const beat = this.currentBeat;
    if (beat) this.flyTo(beat.camera);
  }

  // --------------------------------------------------------------------------- modes
  toggleLecture(): void {
    const on = !this.ctx.hud.isLectureMode();
    this.ctx.hud.setLectureMode(on);
    this.ctx.space.setLectureMode(on);
  }

  toggleReducedMotion(): void {
    this.setReducedMotion(!this.reducedMotion);
  }

  private setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.ctx.hud.setReducedMotion(on);
    this.ctx.space.setAutoRotate(!on);
    if (on && this.flight) {
      const beat = this.currentBeat;
      this.flight = null;
      if (beat) this.snapTo(beat.camera);
    }
  }

  toggleMusic(): void {
    const { audio } = this.ctx;
    audio.unlock();
    audio.setMusicEnabled(!audio.getState().musicEnabled);
    this.syncAudioHud();
  }

  private syncAudioHud(): void {
    const s = this.ctx.audio.getState();
    this.ctx.hud.setAudioState({ musicEnabled: s.musicEnabled, sfxEnabled: s.sfxEnabled, musicVolume: s.musicVolume });
  }

  // --------------------------------------------------------------------------- internals
  private crossesWarp(a: number, b: number): boolean {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    for (let k = lo + 1; k <= hi; k++) if (this.chapters[k].warpBefore) return true;
    return false;
  }

  private enterBeat(camera: 'fly' | 'snap' | 'none'): void {
    const ch = this.chapters[this.chIdx];
    const beat = ch.beats[this.beatIdx];
    this.ctx.hud.showBeat({
      chapterIndex: this.chIdx,
      beatIndex: this.beatIdx,
      beatCount: ch.beats.length,
      stationName: ch.stationName,
      chapterTitle: ch.title,
      title: beat.title,
      subtitle: beat.subtitle,
      bodyHtml: beat.bodyHtml,
      presenterNote: beat.presenterNote,
      bombinaCmd: beat.bombinaCmd,
    });
    if (camera === 'fly') this.flyTo(beat.camera);
    else if (camera === 'snap') this.snapTo(beat.camera);
    beat.onEnter?.(this.ctx);
    this.syncHash(`${ch.id}-${this.beatIdx}`);
  }

  private syncHash(h: string): void {
    const hash = `#${h}`;
    this.lastHash = hash;
    if (window.location.hash === hash) return;
    try {
      window.history.replaceState(null, '', hash);
    } catch {
      try {
        window.location.replace(hash);
      } catch {
        /* hash sync unavailable */
      }
    }
  }

  private snapTo(pose: CameraPose): void {
    const { camera, controls } = this.ctx.space;
    this.flight = null;
    camera.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    this.ctx.space.setBaseFov(pose.fov ?? DEFAULT_FOV);
    camera.lookAt(controls.target);
  }

  /** Smooth eased camera flight along an outward-arcing Catmull-Rom rail. */
  flyTo(pose: CameraPose, durationSec?: number): void {
    if (this.reducedMotion) {
      this.snapTo(pose);
      return;
    }
    const { camera, controls } = this.ctx.space;
    const start = camera.position.clone();
    const end = new THREE.Vector3(pose.pos[0], pose.pos[1], pose.pos[2]);
    const target0 = controls.target.clone();
    const target1 = new THREE.Vector3(pose.target[0], pose.target[1], pose.target[2]);
    const dist = start.distanceTo(end);
    const targetDist = target0.distanceTo(target1);
    const fov0 = this.ctx.space.getBaseFov();
    const fov1 = pose.fov ?? DEFAULT_FOV;
    if (dist < 1e-3 && targetDist < 1e-3 && Math.abs(fov0 - fov1) < 1e-3) {
      this.flight = null;
      return;
    }

    // arc the midpoint outward so the rail swings around the specimen
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const radius = (start.length() + end.length()) / 2;
    const midLen = mid.length();
    if (midLen < radius * 0.92) {
      if (midLen < 1e-3) mid.set(0, 1, 0);
      mid.setLength(radius * 0.92);
    }
    mid.y += dist * 0.08;

    const points = dist < 1e-3 ? [start, end.clone().add(new THREE.Vector3(0, 1e-4, 0))] : [start, mid, end];
    this.flight = {
      curve: new THREE.CatmullRomCurve3(points, false, 'centripetal'),
      target0,
      target1,
      fov0,
      fov1,
      t: 0,
      duration:
        durationSec !== undefined && durationSec > 0 ? durationSec : Math.min(Math.max(0.9 + dist / 60, 1.0), 2.4),
    };
  }

  private stepFlight(dt: number): void {
    const f = this.flight;
    if (!f) return;
    f.t = Math.min(f.t + dt / f.duration, 1);
    const e = easeInOutCubic(f.t);
    const { camera, controls } = this.ctx.space;
    f.curve.getPoint(e, camera.position);
    controls.target.lerpVectors(f.target0, f.target1, e);
    this.ctx.space.setBaseFov(f.fov0 + (f.fov1 - f.fov0) * e);
    if (f.t >= 1) this.flight = null;
  }

  private handleKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t instanceof HTMLElement) {
      const tag = t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return;
    }
    const { hud, audio } = this.ctx;
    audio.unlock();
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault();
        if (e.shiftKey) this.nextChapter();
        else this.next();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (e.shiftKey) this.prevChapter();
        else this.prev();
        break;
      case ' ':
      case 'Spacebar':
        e.preventDefault();
        this.playPause?.();
        break;
      case 'r':
      case 'R':
        this.resetCamera();
        audio.playClick();
        break;
      case 'p':
      case 'P':
        hud.togglePresenter();
        audio.playClick();
        break;
      case 'c':
      case 'C':
        hud.toggleCommand();
        audio.playClick();
        break;
      case 'l':
      case 'L':
        this.toggleLecture();
        audio.playClick();
        break;
      case 'g':
      case 'G':
        this.toggleReducedMotion();
        audio.playClick();
        break;
      case 'm':
      case 'M':
        this.toggleMusic();
        break;
      default:
        break;
    }
  }
}
