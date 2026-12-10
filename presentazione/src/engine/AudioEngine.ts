/**
 * 100% procedural Web Audio engine: a peaceful floating deep-space pad with
 * algorithmic reverb and crystalline bell pings, plus scientific sci-fi SFX.
 * No audio files, no network requests — safe on file://.
 */
import type { StationMood } from './SpaceScene';

export interface AudioState {
  unlocked: boolean;
  running: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  mood: StationMood;
}

interface MoodProfile {
  /** centre of the breathing low-pass filter, Hz */
  filterCenter: number;
  /** LFO depth, Hz */
  filterDepth: number;
  /** preferred chord index in CHORDS */
  chord: number;
}

interface PadVoice {
  oscs: OscillatorNode[];
  gain: GainNode;
}

const CHORDS: { name: string; midi: number[] }[] = [
  { name: 'Dmaj9', midi: [50, 57, 61, 64, 66] },
  { name: 'Asus2', midi: [45, 52, 57, 59, 64] },
  { name: 'Bm9', midi: [47, 54, 57, 61, 62] },
  { name: 'Gmaj9', midi: [43, 50, 54, 57, 59] },
];

const MOODS: Record<StationMood, MoodProfile> = {
  bridge: { filterCenter: 615, filterDepth: 235, chord: 0 },
  scanner: { filterCenter: 640, filterDepth: 210, chord: 1 },
  topology: { filterCenter: 600, filterDepth: 220, chord: 3 },
  forge: { filterCenter: 540, filterDepth: 160, chord: 2 },
  hologram: { filterCenter: 680, filterDepth: 170, chord: 0 },
  energy: { filterCenter: 650, filterDepth: 200, chord: 1 },
  thermal: { filterCenter: 520, filterDepth: 140, chord: 3 },
  warp: { filterCenter: 700, filterDepth: 150, chord: 2 },
  observatory: { filterCenter: 600, filterDepth: 235, chord: 3 },
  dome: { filterCenter: 630, filterDepth: 220, chord: 0 },
};

/** D-major pentatonic chime ladder: D5, E5, F#5, A5, B5, D6 */
const PENTA_MIDI = [74, 76, 78, 81, 83, 86];
const BELL_MIDI = [86, 88, 90, 93, 95, 98];
const CHORD_PERIOD_SEC = 18;
const CROSSFADE_SEC = 6;
const RAMP = 0.08;

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;
  private musicReverbIn: GainNode | null = null;
  private sfxReverbIn: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private voices: PadVoice[] = [];
  private chordIndex = 0;
  private chordTimer: number | undefined;
  private bellTimer: number | undefined;
  private stopTimer: number | undefined;
  private musicRunning = false;

  private hum: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;
  private humStopTimer: number | undefined;

  private musicEnabled = true;
  private sfxEnabled = true;
  private musicVolume = 0.55;
  private sfxVolume = 0.7;
  private mood: StationMood = 'bridge';

  // --------------------------------------------------------------------------- lifecycle
  /** Create / resume the AudioContext. Call from a user gesture. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
      } catch {
        this.ctx = null;
        return;
      }
      this.buildGraph(this.ctx);
    }
    const ctx = this.ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().then(
        () => this.afterUnlock(),
        () => undefined,
      );
    } else {
      this.afterUnlock();
    }
  }

  private afterUnlock(): void {
    if (this.musicEnabled) this.startMusic();
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    master.connect(comp).connect(ctx.destination);
    this.master = master;

    const impulse = this.buildImpulse(ctx, 3.8);

    // music bus
    const musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(master);
    this.musicGain = musicGain;
    const musicReverb = ctx.createConvolver();
    musicReverb.buffer = impulse;
    const musicReverbIn = ctx.createGain();
    musicReverbIn.gain.value = 0.85;
    musicReverbIn.connect(musicReverb).connect(musicGain);
    this.musicReverbIn = musicReverbIn;

    // sfx bus
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
    sfxGain.connect(master);
    this.sfxGain = sfxGain;
    const sfxReverb = ctx.createConvolver();
    sfxReverb.buffer = impulse;
    const sfxReverbIn = ctx.createGain();
    sfxReverbIn.gain.value = 0.6;
    sfxReverbIn.connect(sfxReverb).connect(sfxGain);
    this.sfxReverbIn = sfxReverbIn;

    // pad chain: voices → padBus → breathing low-pass → dry + reverb
    const padBus = ctx.createGain();
    padBus.gain.value = 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    const profile = MOODS[this.mood];
    filter.frequency.value = profile.filterCenter;
    padBus.connect(filter);
    const dry = ctx.createGain();
    dry.gain.value = 0.45;
    filter.connect(dry).connect(musicGain);
    filter.connect(musicReverbIn);
    this.padBus = padBus;
    this.padFilter = filter;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.045;
    const depth = ctx.createGain();
    depth.gain.value = profile.filterDepth;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    this.lfo = lfo;
    this.lfoDepth = depth;

    // shared white-noise buffer (2 s)
    const len = Math.floor(ctx.sampleRate * 2);
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = noise;
  }

  /** Algorithmic stereo impulse response with a soft exponential tail. */
  private buildImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.6) * Math.exp(-t * 2.2);
        const white = Math.random() * 2 - 1;
        lp = lp + 0.35 * (white - lp); // gentle darkening of the tail
        const early = i < rate * 0.012 ? 0 : 1;
        d[i] = lp * env * early * 0.9;
      }
    }
    return buf;
  }

  private ready(): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return null;
    return ctx;
  }

  // --------------------------------------------------------------------------- music
  private startMusic(): void {
    const ctx = this.ready();
    if (!ctx || !this.musicGain) return;
    window.clearTimeout(this.stopTimer);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, ctx.currentTime, 1.2);
    if (this.musicRunning) return;
    this.musicRunning = true;
    this.chordIndex = MOODS[this.mood].chord;
    this.playChord(this.chordIndex);
    this.scheduleChord();
    this.scheduleBell();
  }

  private stopMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    this.musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.35);
    window.clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => {
      if (this.musicEnabled) return;
      this.musicRunning = false;
      window.clearTimeout(this.chordTimer);
      window.clearTimeout(this.bellTimer);
      const now = ctx.currentTime;
      for (const v of this.voices) this.releaseVoice(v, now, 0.2);
      this.voices = [];
    }, 2000);
  }

  private scheduleChord(): void {
    window.clearTimeout(this.chordTimer);
    this.chordTimer = window.setTimeout(() => {
      if (!this.musicRunning) return;
      this.chordIndex = (this.chordIndex + 1) % CHORDS.length;
      this.playChord(this.chordIndex);
      this.scheduleChord();
    }, CHORD_PERIOD_SEC * 1000);
  }

  private scheduleBell(): void {
    window.clearTimeout(this.bellTimer);
    const delay = 7000 + Math.random() * 5000;
    this.bellTimer = window.setTimeout(() => {
      if (!this.musicRunning) return;
      this.ambientBell();
      this.scheduleBell();
    }, delay);
  }

  private playChord(index: number): void {
    const ctx = this.ready();
    if (!ctx || !this.padBus) return;
    const now = ctx.currentTime;
    for (const v of this.voices) this.releaseVoice(v, now, CROSSFADE_SEC / 3);
    this.voices = [];
    const chord = CHORDS[index % CHORDS.length];
    chord.midi.forEach((m, i) => {
      const f = mtof(m);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const level = (i === 0 ? 0.11 : 0.075) * (1 - i * 0.06);
      gain.gain.setTargetAtTime(level, now, CROSSFADE_SEC / 3);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (i / (chord.midi.length - 1)) * 1.2 - 0.6;
      gain.connect(pan).connect(this.padBus as GainNode);
      const a = ctx.createOscillator();
      a.type = 'sine';
      a.frequency.value = f;
      a.detune.value = -6 + Math.random() * 3;
      const b = ctx.createOscillator();
      b.type = 'triangle';
      b.frequency.value = f;
      b.detune.value = 5 + Math.random() * 3;
      const bGain = ctx.createGain();
      bGain.gain.value = 0.45;
      a.connect(gain);
      b.connect(bGain).connect(gain);
      a.start(now);
      b.start(now);
      this.voices.push({ oscs: [a, b], gain });
    });
  }

  private releaseVoice(v: PadVoice, now: number, tau: number): void {
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setValueAtTime(v.gain.gain.value, now);
    v.gain.gain.setTargetAtTime(0, now, tau);
    for (const o of v.oscs) {
      try {
        o.stop(now + tau * 6 + 0.1);
      } catch {
        /* already stopped */
      }
    }
  }

  private ambientBell(): void {
    const ctx = this.ready();
    if (!ctx || !this.musicGain || !this.musicReverbIn) return;
    const m = BELL_MIDI[Math.floor(Math.random() * BELL_MIDI.length)];
    this.bell(ctx, mtof(m), ctx.currentTime, 0.03, 4.5, this.musicGain, this.musicReverbIn, Math.random() * 1.4 - 0.7);
  }

  /** Crystalline bell: fundamental + inharmonic partials, long soft decay. */
  private bell(
    ctx: AudioContext,
    freq: number,
    t: number,
    level: number,
    decay: number,
    dryDest: AudioNode,
    wetDest: AudioNode,
    panValue = 0,
  ): void {
    const out = ctx.createGain();
    out.gain.value = 1;
    const pan = ctx.createStereoPanner();
    pan.pan.value = panValue;
    out.connect(pan);
    const dry = ctx.createGain();
    dry.gain.value = 0.35;
    pan.connect(dry).connect(dryDest);
    pan.connect(wetDest);
    const partials: [number, number][] = [
      [1, 1],
      [2.76, 0.32],
      [5.4, 0.12],
    ];
    for (const [ratio, amp] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * amp, t + 0.012);
      g.gain.setTargetAtTime(0, t + 0.012, (decay / ratio) / 4);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + decay + 0.5);
    }
  }

  setMood(mood: StationMood): void {
    const changed = mood !== this.mood;
    this.mood = mood;
    const ctx = this.ctx;
    if (!ctx || !this.padFilter || !this.lfoDepth) return;
    const p = MOODS[mood];
    const now = ctx.currentTime;
    this.padFilter.frequency.setTargetAtTime(p.filterCenter, now, 1.5);
    this.lfoDepth.gain.setTargetAtTime(p.filterDepth, now, 1.5);
    if (changed && this.musicRunning && p.chord !== this.chordIndex) {
      this.chordIndex = p.chord;
      this.playChord(this.chordIndex);
      this.scheduleChord();
    }
  }

  // --------------------------------------------------------------------------- SFX helpers
  private sfx(): { ctx: AudioContext; out: GainNode; wet: GainNode } | null {
    if (!this.sfxEnabled) return null;
    const ctx = this.ready();
    if (!ctx || !this.sfxGain || !this.sfxReverbIn) return null;
    return { ctx, out: this.sfxGain, wet: this.sfxReverbIn };
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    f0: number,
    f1: number,
    t: number,
    dur: number,
    level: number,
    attack = 0.01,
  ): void {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + attack, Math.max(dur / 4, 0.01));
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.6);
  }

  private noise(
    ctx: AudioContext,
    dest: AudioNode,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    q: number,
    t: number,
    dur: number,
    level: number,
    attack: number,
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + attack, Math.max((dur - attack) / 3, 0.01));
    src.connect(filter).connect(g).connect(dest);
    src.start(t);
    src.stop(t + dur + 0.8);
  }

  // --------------------------------------------------------------------------- SFX
  playNav(dir: 1 | -1): void {
    const s = this.sfx();
    if (!s) return;
    const t = s.ctx.currentTime;
    const [a, b] = dir === 1 ? [520, 780] : [780, 520];
    this.tone(s.ctx, s.wet, 'sine', a, b, t, 0.35, 0.07, 0.03);
    this.tone(s.ctx, s.out, 'sine', a * 1.5, b * 1.5, t + 0.03, 0.3, 0.025, 0.03);
    this.noise(s.ctx, s.out, 'bandpass', dir === 1 ? 900 : 2600, dir === 1 ? 2600 : 900, 1.2, t, 0.4, 0.035, 0.12);
  }

  playClick(): void {
    const s = this.sfx();
    if (!s) return;
    const t = s.ctx.currentTime;
    this.tone(s.ctx, s.out, 'triangle', 1800, 1500, t, 0.05, 0.05, 0.002);
    this.noise(s.ctx, s.out, 'highpass', 5000, 6000, 0.7, t, 0.03, 0.025, 0.001);
  }

  playAtomSelect(stepIndex: number): void {
    const s = this.sfx();
    if (!s) return;
    const n = PENTA_MIDI.length;
    const idx = ((Math.floor(stepIndex) % n) + n) % n;
    this.bell(s.ctx, mtof(PENTA_MIDI[idx]), s.ctx.currentTime, 0.09, 1.6, s.out, s.wet, (idx / (n - 1)) * 0.8 - 0.4);
  }

  playChordSuccess(): void {
    const s = this.sfx();
    if (!s) return;
    const t = s.ctx.currentTime;
    [74, 78, 81, 86].forEach((m, i) => {
      const f = mtof(m);
      this.tone(s.ctx, s.wet, 'sine', f, f, t + i * 0.045, 2.2, 0.06, 0.02);
      this.tone(s.ctx, s.out, 'triangle', f, f, t + i * 0.045, 1.4, 0.022, 0.02);
    });
    this.bell(s.ctx, mtof(98), t + 0.2, 0.025, 2.4, s.out, s.wet, 0.3);
  }

  playWarning(): void {
    const s = this.sfx();
    if (!s) return;
    const ctx = s.ctx;
    const t = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.connect(s.out);
    for (let k = 0; k < 2; k++) {
      const tk = t + k * 0.32;
      this.tone(ctx, lp, 'triangle', 110, 104, tk, 0.26, 0.14, 0.02);
      this.tone(ctx, lp, 'sine', 165, 158, tk, 0.26, 0.06, 0.02);
    }
  }

  playHologramHum(active: boolean): void {
    const ctx = this.ctx;
    if (!active) {
      if (!this.hum || !ctx) return;
      const hum = this.hum;
      hum.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      window.clearTimeout(this.humStopTimer);
      this.humStopTimer = window.setTimeout(() => {
        if (this.hum !== hum) return;
        for (const n of hum.nodes) {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        }
        hum.gain.disconnect();
        this.hum = null;
      }, 2000);
      return;
    }
    const s = this.sfx();
    if (!s) return;
    window.clearTimeout(this.humStopTimer);
    const now = s.ctx.currentTime;
    if (this.hum) {
      this.hum.gain.gain.setTargetAtTime(0.035, now, 0.4);
      return;
    }
    const gain = s.ctx.createGain();
    gain.gain.value = 0;
    const nodes: AudioScheduledSourceNode[] = [];
    for (const [f, lvl, type] of [
      [220, 0.5, 'sine'],
      [330.6, 0.3, 'sine'],
      [441.2, 0.12, 'triangle'],
    ] as [number, number, OscillatorType][]) {
      const o = s.ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = s.ctx.createGain();
      g.gain.value = lvl;
      o.connect(g).connect(gain);
      o.start(now);
      nodes.push(o);
    }
    // shimmering airy band
    if (this.noiseBuffer) {
      const src = s.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = s.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 6;
      const ng = s.ctx.createGain();
      ng.gain.value = 0.12;
      src.connect(bp).connect(ng).connect(gain);
      src.start(now);
      nodes.push(src);
    }
    const shimmer = s.ctx.createOscillator();
    shimmer.frequency.value = 0.7;
    const shimmerDepth = s.ctx.createGain();
    shimmerDepth.gain.value = 0.25;
    const am = s.ctx.createGain();
    am.gain.value = 0.75;
    shimmer.connect(shimmerDepth).connect(am.gain);
    gain.connect(am);
    am.connect(s.out);
    am.connect(s.wet);
    shimmer.start(now);
    nodes.push(shimmer);
    gain.gain.setTargetAtTime(0.035, now, 0.4);
    this.hum = { nodes, gain };
  }

  playWarp(reverse = false): void {
    const s = this.sfx();
    if (!s) return;
    const ctx = s.ctx;
    const t = ctx.currentTime;
    const dur = 2.5;

    // rising (or falling) sub-bass
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    const [f0, f1] = reverse ? [92, 36] : [36, 92];
    sub.frequency.setValueAtTime(f0, t);
    sub.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0, t);
    subG.gain.linearRampToValueAtTime(0.26, t + dur * 0.45);
    subG.gain.setTargetAtTime(0, t + dur * 0.62, 0.25);
    sub.connect(subG).connect(s.out);
    sub.start(t);
    sub.stop(t + dur + 1.2);

    const sub2 = ctx.createOscillator();
    sub2.type = 'triangle';
    sub2.frequency.setValueAtTime(f0 * 2, t);
    sub2.frequency.exponentialRampToValueAtTime(f1 * 2, t + dur * 0.8);
    const sub2G = ctx.createGain();
    sub2G.gain.setValueAtTime(0, t);
    sub2G.gain.linearRampToValueAtTime(0.05, t + dur * 0.45);
    sub2G.gain.setTargetAtTime(0, t + dur * 0.62, 0.25);
    sub2.connect(sub2G).connect(s.out);
    sub2.start(t);
    sub2.stop(t + dur + 1.2);

    // filtered noise rush
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 0.9;
      const [n0, n1] = reverse ? [4200, 300] : [300, 4200];
      bp.frequency.setValueAtTime(n0, t);
      bp.frequency.exponentialRampToValueAtTime(n1, t + dur * 0.72);
      bp.frequency.exponentialRampToValueAtTime(n0 * 1.4, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + dur * 0.5);
      g.gain.linearRampToValueAtTime(0.11, t + dur * 0.72);
      g.gain.setTargetAtTime(0, t + dur * 0.74, 0.18);
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(-0.4, t);
      pan.pan.linearRampToValueAtTime(0.4, t + dur);
      src.connect(bp).connect(g).connect(pan);
      pan.connect(s.out);
      pan.connect(s.wet);
      src.start(t);
      src.stop(t + dur + 1);
    }

    // crystalline arrival bell
    const arrival = t + dur * 0.92;
    this.bell(ctx, mtof(86), arrival, 0.07, 3.2, s.out, s.wet, -0.2);
    this.bell(ctx, mtof(93), arrival + 0.06, 0.045, 3.0, s.out, s.wet, 0.25);
  }

  // --------------------------------------------------------------------------- controls
  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (on) this.startMusic();
    else this.stopMusic();
  }

  setSfxEnabled(on: boolean): void {
    this.sfxEnabled = on;
    const ctx = this.ctx;
    if (ctx && this.sfxGain) this.sfxGain.gain.setTargetAtTime(on ? this.sfxVolume : 0, ctx.currentTime, RAMP);
    if (!on) this.playHologramHum(false);
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.min(Math.max(v, 0), 1);
    const ctx = this.ctx;
    if (ctx && this.musicGain && this.musicEnabled && this.musicRunning) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, ctx.currentTime, RAMP);
    }
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.min(Math.max(v, 0), 1);
    const ctx = this.ctx;
    if (ctx && this.sfxGain && this.sfxEnabled) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, ctx.currentTime, RAMP);
    }
  }

  getState(): AudioState {
    return {
      unlocked: this.ctx !== null,
      running: this.ctx?.state === 'running',
      musicEnabled: this.musicEnabled,
      sfxEnabled: this.sfxEnabled,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      mood: this.mood,
    };
  }

  dispose(): void {
    window.clearTimeout(this.chordTimer);
    window.clearTimeout(this.bellTimer);
    window.clearTimeout(this.stopTimer);
    window.clearTimeout(this.humStopTimer);
    this.musicRunning = false;
    try {
      this.lfo?.stop();
    } catch {
      /* noop */
    }
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }
}
