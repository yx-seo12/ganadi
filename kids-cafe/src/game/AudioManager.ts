import * as THREE from 'three';

/**
 * Fully procedural sound engine built on the Web Audio API.
 * Optional sample files listed in public/audio/manifest.json override
 * the generated sounds of the same name, but nothing is required.
 */

export type Sfx =
  | 'step_soft' | 'step_hard' | 'step_balls' | 'step_metal' | 'land' | 'door_open' | 'door_locked' | 'unlock'
  | 'shutter' | 'squeak' | 'click' | 'pickup' | 'sting' | 'scare' | 'growl' | 'giggle' | 'whisper'
  | 'pop' | 'slide' | 'car' | 'generator' | 'error' | 'success' | 'beep' | 'paper' | 'breaker'
  | 'alarm' | 'thud' | 'creak' | 'mstep_a' | 'mstep_b' | 'rustle' | 'roar' | 'slam' | 'bell' | 'static';

const NOTE: Record<string, number> = {};
(() => {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let o = 2; o <= 7; o++) names.forEach((n, i) => { NOTE[n + o] = 440 * Math.pow(2, (o - 4) + (i - 9) / 12); });
})();

/** "반짝반짝 작은 별" – public domain melody (Twinkle Twinkle Little Star) */
const TWINKLE = ['C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5-', 'F5', 'F5', 'E5', 'E5', 'D5', 'D5', 'C5-',
  'G5', 'G5', 'F5', 'F5', 'E5', 'E5', 'D5-', 'G5', 'G5', 'F5', 'F5', 'E5', 'E5', 'D5-',
  'C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5-', 'F5', 'F5', 'E5', 'E5', 'D5', 'D5', 'C5-'];

export interface LoopHandle { stop(fade?: number): void; setPos?(p: THREE.Vector3): void }

export class AudioManager {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private samples = new Map<string, AudioBuffer>();
  private vol = { master: 0.8, sfx: 0.9, music: 0.7 };
  private ambNodes: AudioNode[] = [];
  private ambGain: GainNode | null = null;
  private ambTimer = 0;
  private chaseTimer = 0;
  private chaseGain: GainNode | null = null;
  private chaseOn = false;
  private musicHandles: LoopHandle[] = [];
  private heartGain: GainNode | null = null;
  private heartTimer = 0;
  heartRate = 0;
  listenerPos = new THREE.Vector3();

  init(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.connect(this.master);
    // white noise buffer
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    this.loadManifest();
    this.startHeart();
  }

  private async loadManifest(): Promise<void> {
    try {
      const res = await fetch('audio/manifest.json');
      if (!res.ok) return;
      const m = await res.json() as { sounds?: { name: string; file: string }[] };
      for (const s of m.sounds ?? []) {
        try {
          const r = await fetch('audio/' + s.file);
          if (!r.ok) continue;
          const buf = await this.ctx!.decodeAudioData(await r.arrayBuffer());
          this.samples.set(s.name, buf);
        } catch { /* fall back to procedural */ }
      }
    } catch { /* no manifest – procedural only */ }
  }

  setVolumes(master: number, sfx: number, music: number): void {
    this.vol = { master, sfx, music };
    this.applyVolumes();
  }
  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(this.vol.sfx * 0.9, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.05);
  }

  updateListener(cam: THREE.Camera): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const p = cam.getWorldPosition(_v1);
    this.listenerPos.copy(p);
    const f = cam.getWorldDirection(_v2);
    const u = _v3.set(0, 1, 0).applyQuaternion(cam.quaternion);
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(p.x, t, 0.02); l.positionY.setTargetAtTime(p.y, t, 0.02); l.positionZ.setTargetAtTime(p.z, t, 0.02);
      l.forwardX.setTargetAtTime(f.x, t, 0.02); l.forwardY.setTargetAtTime(f.y, t, 0.02); l.forwardZ.setTargetAtTime(f.z, t, 0.02);
      l.upX.setTargetAtTime(u.x, t, 0.02); l.upY.setTargetAtTime(u.y, t, 0.02); l.upZ.setTargetAtTime(u.z, t, 0.02);
    } else {
      // legacy API
      (l as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(p.x, p.y, p.z);
      (l as unknown as { setOrientation: (a: number, b: number, c: number, d: number, e: number, f: number) => void }).setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }

  /** returns a destination node; positional if pos given */
  private dest(pos?: THREE.Vector3, ref = 2, bus?: GainNode): AudioNode {
    const c = this.ctx!;
    const out = bus ?? this.sfxBus;
    if (!pos) return out;
    const p = c.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.3;
    p.maxDistance = 60;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else (p as unknown as { setPosition: (x: number, y: number, z: number) => void }).setPosition(pos.x, pos.y, pos.z);
    p.connect(out);
    return p;
  }

  private noise(dur: number, t: number, out: AudioNode, gainEnv: [number, number][], filter?: { type: BiquadFilterType; f: number; q?: number; fEnd?: number }): void {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    for (const [dt, v] of gainEnv) g.gain.linearRampToValueAtTime(v, t + dt);
    let node: AudioNode = src;
    if (filter) {
      const f = c.createBiquadFilter();
      f.type = filter.type; f.frequency.setValueAtTime(filter.f, t); f.Q.value = filter.q ?? 1;
      if (filter.fEnd) f.frequency.exponentialRampToValueAtTime(filter.fEnd, t + dur);
      src.connect(f); node = f;
    }
    node.connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, t: number, out: AudioNode, vol: number, attack = 0.005): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }

  play(name: Sfx, pos?: THREE.Vector3, vol = 1): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + 0.01;
    const sample = this.samples.get(name);
    const out = c.createGain();
    out.gain.value = vol;
    out.connect(this.dest(pos, name === 'growl' || name === 'roar' ? 4 : 2));
    if (sample) {
      const s = c.createBufferSource(); s.buffer = sample; s.connect(out); s.start(t);
      return;
    }
    const r = Math.random();
    switch (name) {
      case 'step_soft':
        this.noise(0.12, t, out, [[0.01, 0.35], [0.12, 0]], { type: 'lowpass', f: 500 + r * 200 });
        break;
      case 'step_hard':
        this.noise(0.09, t, out, [[0.004, 0.5], [0.09, 0]], { type: 'bandpass', f: 1500 + r * 600, q: 0.8 });
        this.tone('sine', 120, 60, 0.08, t, out, 0.25);
        break;
      case 'step_metal':
        this.noise(0.1, t, out, [[0.003, 0.4], [0.1, 0]], { type: 'bandpass', f: 2500, q: 3 });
        this.tone('triangle', 420 + r * 80, 380, 0.25, t, out, 0.08);
        break;
      case 'step_balls':
        for (let i = 0; i < 5; i++) this.tone('sine', 900 + Math.random() * 900, 600, 0.05, t + i * 0.025 + Math.random() * 0.02, out, 0.06);
        this.noise(0.2, t, out, [[0.02, 0.2], [0.2, 0]], { type: 'highpass', f: 2000 });
        break;
      case 'rustle':
        for (let i = 0; i < 12; i++) this.tone('sine', 700 + Math.random() * 1200, 500, 0.06, t + i * 0.04 + Math.random() * 0.03, out, 0.07);
        this.noise(0.6, t, out, [[0.1, 0.25], [0.6, 0]], { type: 'highpass', f: 1800 });
        break;
      case 'land':
        this.tone('sine', 140, 50, 0.18, t, out, 0.5);
        this.noise(0.15, t, out, [[0.005, 0.4], [0.15, 0]], { type: 'lowpass', f: 900 });
        break;
      case 'door_open':
      case 'creak': {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        const base = name === 'creak' ? 180 : 260;
        o.frequency.setValueAtTime(base, t);
        for (let i = 0; i < 10; i++) o.frequency.linearRampToValueAtTime(base + Math.sin(i * 1.7) * 60 + Math.random() * 40, t + i * 0.09);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 0.95);
        o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1);
        if (name === 'door_open') this.tone('sine', 90, 50, 0.3, t + 0.9, out, 0.4);
        break;
      }
      case 'slam':
        this.tone('sine', 90, 30, 0.6, t, out, 0.9);
        this.noise(0.5, t, out, [[0.005, 0.9], [0.5, 0]], { type: 'lowpass', f: 1200, fEnd: 200 });
        break;
      case 'door_locked':
        for (let i = 0; i < 3; i++) this.noise(0.06, t + i * 0.1, out, [[0.003, 0.5], [0.06, 0]], { type: 'bandpass', f: 1800, q: 2 });
        break;
      case 'unlock':
        this.noise(0.05, t, out, [[0.003, 0.6], [0.05, 0]], { type: 'bandpass', f: 3000, q: 4 });
        this.noise(0.08, t + 0.15, out, [[0.003, 0.6], [0.08, 0]], { type: 'bandpass', f: 2000, q: 3 });
        this.tone('triangle', 1400, 1400, 0.15, t + 0.15, out, 0.1);
        break;
      case 'shutter':
        this.noise(2.6, t, out, [[0.2, 0.5], [2.4, 0.4], [2.6, 0]], { type: 'bandpass', f: 600, q: 0.6 });
        for (let i = 0; i < 26; i++) this.noise(0.04, t + i * 0.1, out, [[0.002, 0.25], [0.04, 0]], { type: 'highpass', f: 2500 });
        break;
      case 'squeak':
        this.tone('square', 1200 + r * 400, 1900 + r * 300, 0.12, t, out, 0.12);
        this.tone('square', 1900, 1100, 0.15, t + 0.12, out, 0.1);
        break;
      case 'click':
        this.noise(0.03, t, out, [[0.002, 0.7], [0.03, 0]], { type: 'highpass', f: 3000 });
        this.tone('square', 2200, 1800, 0.02, t, out, 0.08);
        break;
      case 'pickup':
        this.tone('sine', NOTE.E6, NOTE.E6, 0.15, t, out, 0.2);
        this.tone('sine', NOTE.B6, NOTE.B6, 0.3, t + 0.08, out, 0.15);
        break;
      case 'paper':
        this.noise(0.35, t, out, [[0.05, 0.3], [0.15, 0.1], [0.25, 0.25], [0.35, 0]], { type: 'highpass', f: 3500 });
        break;
      case 'success':
        [NOTE.C6, NOTE.E6, NOTE.G6, NOTE.C7].forEach((f, i) => this.tone('triangle', f, f, 0.4, t + i * 0.09, out, 0.15));
        break;
      case 'error':
        this.tone('square', 180, 160, 0.25, t, out, 0.15);
        this.tone('square', 150, 130, 0.35, t + 0.18, out, 0.15);
        break;
      case 'beep':
        this.tone('square', 1300, 1300, 0.07, t, out, 0.1);
        break;
      case 'bell':
        this.tone('sine', 1760, 1760, 1.2, t, out, 0.25);
        this.tone('sine', 2637, 2637, 0.8, t, out, 0.1);
        break;
      case 'breaker':
        this.noise(0.08, t, out, [[0.002, 0.9], [0.08, 0]], { type: 'bandpass', f: 1200, q: 1 });
        this.tone('sine', 80, 40, 0.15, t, out, 0.5);
        break;
      case 'generator': {
        // engine start + hum
        this.tone('sawtooth', 30, 55, 1.5, t, out, 0.35, 0.3);
        this.noise(2.0, t, out, [[0.4, 0.4], [2, 0]], { type: 'lowpass', f: 300, fEnd: 800 });
        this.tone('sine', 60, 60, 3, t + 1, out, 0.3, 0.5);
        break;
      }
      case 'alarm':
        for (let i = 0; i < 6; i++) { this.tone('square', 880, 660, 0.4, t + i * 0.5, out, 0.12); }
        break;
      case 'pop':
        this.noise(0.12, t, out, [[0.001, 1], [0.12, 0]], { type: 'highpass', f: 800 });
        this.tone('sine', 300, 60, 0.1, t, out, 0.5);
        break;
      case 'slide':
        this.noise(1.6, t, out, [[0.1, 0.35], [1.4, 0.3], [1.6, 0]], { type: 'bandpass', f: 1500, q: 2, fEnd: 500 });
        break;
      case 'car': {
        // jingly toy car melody
        const mel = [NOTE.E6, NOTE.G6, NOTE.A6, NOTE.G6, NOTE.E6, NOTE.C6, NOTE.D6, NOTE.E6];
        mel.forEach((f, i) => this.tone('square', f * (0.97 + Math.random() * 0.02), f, 0.18, t + i * 0.2, out, 0.06));
        this.tone('sawtooth', 70, 75, 1.8, t, out, 0.08, 0.2);
        break;
      }
      case 'thud':
        this.tone('sine', 70, 35, 0.4, t, out, 0.8);
        this.noise(0.2, t, out, [[0.003, 0.5], [0.2, 0]], { type: 'lowpass', f: 400 });
        break;
      case 'mstep_a':
        this.tone('sine', 60, 35, 0.25, t, out, 0.6);
        this.noise(0.12, t, out, [[0.004, 0.35], [0.12, 0]], { type: 'lowpass', f: 600 });
        if (r < 0.3) this.creakBone(t + 0.05, out);
        break;
      case 'mstep_b':
        this.tone('sine', 90, 45, 0.3, t, out, 0.4);
        this.noise(0.25, t, out, [[0.02, 0.3], [0.25, 0]], { type: 'lowpass', f: 350 });
        break;
      case 'growl': {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(55, t); o.frequency.linearRampToValueAtTime(42, t + 1.6);
        const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(58, t);
        const lfo = c.createOscillator(); lfo.frequency.value = 9; const lg = c.createGain(); lg.gain.value = 0.4; lfo.connect(lg);
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 4;
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 1.7);
        lg.connect(g.gain);
        o.connect(f); o2.connect(f); f.connect(g).connect(out);
        o.start(t); o2.start(t); lfo.start(t); o.stop(t + 1.8); o2.stop(t + 1.8); lfo.stop(t + 1.8);
        this.noise(1.6, t, out, [[0.2, 0.15], [1.6, 0]], { type: 'bandpass', f: 300, q: 2 });
        break;
      }
      case 'roar': {
        this.tone('sawtooth', 160, 70, 1.4, t, out, 0.5, 0.05);
        this.tone('sawtooth', 167, 60, 1.4, t, out, 0.45, 0.05);
        this.tone('square', 320, 110, 1.0, t, out, 0.15, 0.05);
        this.noise(1.4, t, out, [[0.05, 0.7], [1.4, 0]], { type: 'bandpass', f: 900, q: 1.5, fEnd: 300 });
        break;
      }
      case 'giggle': {
        // distorted child giggle: formant-ish chirps
        const base = 520 + r * 120;
        for (let i = 0; i < 6; i++) {
          const tt = t + i * 0.13;
          this.tone('triangle', base * (1.1 - i * 0.04), base * 0.8, 0.1, tt, out, 0.12, 0.01);
          this.noise(0.08, tt, out, [[0.01, 0.08], [0.08, 0]], { type: 'bandpass', f: base * 3, q: 5 });
        }
        break;
      }
      case 'whisper':
        for (let i = 0; i < 4; i++) this.noise(0.35, t + i * 0.32, out, [[0.08, 0.4], [0.35, 0]], { type: 'bandpass', f: 2200 + Math.random() * 1600, q: 3 });
        break;
      case 'sting': {
        // dissonant cluster hit
        [NOTE.C3, NOTE['C#3'], NOTE.G3, NOTE['G#4'], NOTE.D5, NOTE['D#6']].forEach((f) => this.tone('sawtooth', f, f * 0.97, 1.8, t, out, 0.12, 0.005));
        this.noise(1.2, t, out, [[0.005, 0.6], [1.2, 0]], { type: 'highpass', f: 1500, fEnd: 6000 });
        this.tone('sine', 50, 30, 1.2, t, out, 0.9);
        break;
      }
      case 'scare': {
        this.tone('sawtooth', 900, 300, 1.2, t, out, 0.35, 0.002);
        this.tone('sawtooth', 950, 280, 1.2, t, out, 0.35, 0.002);
        this.tone('square', 1800, 600, 0.8, t, out, 0.2, 0.002);
        this.noise(1.3, t, out, [[0.003, 1], [1.3, 0]], { type: 'bandpass', f: 2500, q: 0.7 });
        this.tone('sine', 60, 25, 1.4, t, out, 1);
        break;
      }
      case 'static':
        this.noise(0.8, t, out, [[0.02, 0.3], [0.7, 0.25], [0.8, 0]], { type: 'highpass', f: 1200 });
        break;
    }
  }

  private creakBone(t: number, out: AudioNode): void {
    for (let i = 0; i < 4; i++) this.noise(0.02, t + i * 0.03, out, [[0.002, 0.4], [0.02, 0]], { type: 'bandpass', f: 3000 + Math.random() * 2000, q: 6 });
  }

  /* ----------------------------- music box ----------------------------- */

  /**
   * Plays the nursery rhyme as a slightly-broken music box. Positional if pos.
   * Loops until stopped.
   */
  musicBox(pos?: THREE.Vector3, opts: { tempo?: number; detune?: number; loop?: boolean; vol?: number; bus?: 'music' | 'sfx'; wrong?: number } = {}): LoopHandle {
    const c = this.ctx;
    if (!c) return { stop() {} };
    const bus = opts.bus === 'music' ? this.musicBus : this.sfxBus;
    const g = c.createGain();
    g.gain.value = opts.vol ?? 0.5;
    const panner = this.dest(pos, 3, bus);
    g.connect(panner);
    const beat = 60 / (opts.tempo ?? 80);
    let idx = 0;
    let next = c.currentTime + 0.1;
    let stopped = false;
    const wrong = opts.wrong ?? 0.08;
    let slow = 1;
    const tick = () => {
      if (stopped) return;
      while (next < c.currentTime + 0.3) {
        const n = TWINKLE[idx % TWINKLE.length];
        const long = n.endsWith('-');
        let f = NOTE[n.replace('-', '')];
        if (Math.random() < wrong) f *= Math.pow(2, (Math.random() < 0.5 ? -1 : 1) / 12);
        f *= Math.pow(2, (opts.detune ?? 0) / 1200);
        this.mbNote(f, next, g, long ? 1.6 : 0.9);
        next += beat * (long ? 2 : 1) * slow;
        idx++;
        if (idx % TWINKLE.length === 0) {
          if (!opts.loop) { stopped = true; break; }
          next += beat * 2;
          slow = 1 + Math.random() * 0.25; // winding down feel
        }
      }
      if (!stopped) setTimeout(tick, 100);
    };
    tick();
    const h: LoopHandle = {
      stop: (fade = 0.5) => {
        stopped = true;
        g.gain.setTargetAtTime(0, c.currentTime, fade / 3);
        setTimeout(() => g.disconnect(), fade * 1000 + 200);
      },
      setPos: (p: THREE.Vector3) => {
        const pn = panner as PannerNode;
        if (pn.positionX) { pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; }
      },
    };
    return h;
  }

  private mbNote(f: number, t: number, out: AudioNode, dur: number): void {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    for (const [mul, v] of [[1, 1], [2.01, 0.35], [4.2, 0.12], [6.8, 0.05]] as [number, number][]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
      const og = c.createGain(); og.gain.value = v;
      o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  /* ----------------------------- ambience ----------------------------- */

  startAmbience(kind: 'cafe' | 'basement' | 'menu'): void {
    const c = this.ctx;
    if (!c) return;
    this.stopAmbience(1.5);
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(1, c.currentTime, 1.2);
    g.connect(this.ambBus);
    this.ambGain = g;
    const nodes: AudioNode[] = [];
    // low drone
    const baseF = kind === 'basement' ? 41 : kind === 'menu' ? 55 : 49;
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = kind === 'basement' ? 160 : 220; filt.Q.value = 2;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lfoG = c.createGain(); lfoG.gain.value = 70; lfo.connect(lfoG).connect(filt.frequency); lfo.start();
    nodes.push(lfo);
    for (const det of [0, 7, -5]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = baseF; o.detune.value = det;
      const og = c.createGain(); og.gain.value = 0.07;
      o.connect(og).connect(filt); o.start(); nodes.push(o);
    }
    const fifth = c.createOscillator(); fifth.type = 'sine'; fifth.frequency.value = baseF * 1.5 * 1.03; // slightly sour fifth
    const fg = c.createGain(); fg.gain.value = 0.05; fifth.connect(fg).connect(filt); fifth.start(); nodes.push(fifth);
    filt.connect(g);
    // room tone noise
    const ns = c.createBufferSource(); ns.buffer = this.noiseBuf; ns.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = kind === 'basement' ? 300 : 500;
    const ng = c.createGain(); ng.gain.value = kind === 'basement' ? 0.12 : 0.06;
    ns.connect(nf).connect(ng).connect(g); ns.start(); nodes.push(ns);
    // fluorescent hum
    if (kind !== 'menu') {
      const hum = c.createOscillator(); hum.type = 'square'; hum.frequency.value = 120;
      const hf = c.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 240; hf.Q.value = 10;
      const hg = c.createGain(); hg.gain.value = 0.012;
      hum.connect(hf).connect(hg).connect(g); hum.start(); nodes.push(hum);
    }
    this.ambNodes = nodes;
    // random distant creaks / drips
    window.clearInterval(this.ambTimer);
    this.ambTimer = window.setInterval(() => {
      if (!this.ctx || Math.random() > 0.35) return;
      const a = Math.random() * Math.PI * 2;
      const p = this.listenerPos.clone().add(new THREE.Vector3(Math.cos(a) * 12, 1, Math.sin(a) * 12));
      const pick: Sfx[] = kind === 'basement' ? ['creak', 'thud', 'static'] : ['creak', 'squeak', 'thud', 'whisper'];
      this.play(pick[(Math.random() * pick.length) | 0], p, 0.25);
    }, 4000);
  }

  stopAmbience(fade = 1): void {
    if (!this.ctx || !this.ambGain) return;
    const g = this.ambGain, nodes = this.ambNodes;
    g.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    setTimeout(() => { for (const n of nodes) { try { (n as OscillatorNode).stop(); } catch { /* */ } } g.disconnect(); }, fade * 1000 + 300);
    this.ambGain = null; this.ambNodes = [];
    window.clearInterval(this.ambTimer);
  }

  /* ----------------------------- chase music ----------------------------- */

  setChase(on: boolean): void {
    const c = this.ctx;
    if (!c || on === this.chaseOn) return;
    this.chaseOn = on;
    if (on) {
      const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.9, c.currentTime, 0.2);
      g.connect(this.musicBus);
      this.chaseGain = g;
      const bpm = 156, step = 60 / bpm / 4;
      let next = c.currentTime + 0.05, i = 0;
      const bass = [NOTE.C2, NOTE.C2, NOTE['C#2'], NOTE.C2, NOTE.C2, NOTE.G2, NOTE['F#2'], NOTE.C2];
      window.clearInterval(this.chaseTimer);
      this.chaseTimer = window.setInterval(() => {
        if (!this.chaseGain) return;
        while (next < c.currentTime + 0.25) {
          const s16 = i % 16;
          if (s16 % 4 === 0) { this.tone('sine', 120, 40, 0.25, next, g, 0.8); }
          if (s16 === 4 || s16 === 12) this.noise(0.12, next, g, [[0.002, 0.35], [0.12, 0]], { type: 'bandpass', f: 1800 });
          this.noise(0.03, next, g, [[0.001, 0.08], [0.03, 0]], { type: 'highpass', f: 7000 });
          const bn = bass[Math.floor(i / 2) % bass.length];
          this.tone('sawtooth', bn, bn, step * 0.9, next, g, 0.12);
          if (s16 === 0 && (i / 16) % 2 === 0) {
            this.tone('sawtooth', NOTE['D#5'], NOTE.D5, 1.2, next, g, 0.05, 0.3);
            this.tone('sawtooth', NOTE.A5, NOTE['G#5'], 1.2, next, g, 0.04, 0.3);
          }
          next += step; i++;
        }
      }, 50);
    } else {
      const g = this.chaseGain;
      this.chaseGain = null;
      window.clearInterval(this.chaseTimer);
      if (g) { g.gain.setTargetAtTime(0, c.currentTime, 0.8); setTimeout(() => g.disconnect(), 3500); }
    }
  }

  /* ----------------------------- heartbeat ----------------------------- */

  private startHeart(): void {
    const c = this.ctx!;
    this.heartGain = c.createGain(); this.heartGain.gain.value = 0.7; this.heartGain.connect(this.sfxBus);
    let next = c.currentTime;
    window.clearInterval(this.heartTimer);
    this.heartTimer = window.setInterval(() => {
      if (this.heartRate <= 0.02) { next = c.currentTime + 0.1; return; }
      while (next < c.currentTime + 0.2) {
        const v = this.heartRate * 0.9;
        this.tone('sine', 65, 40, 0.15, next, this.heartGain!, v);
        this.tone('sine', 60, 38, 0.15, next + 0.18, this.heartGain!, v * 0.7);
        next += 60 / (70 + this.heartRate * 80);
      }
    }, 60);
  }

  /* ----------------------------- ending / menu music ----------------------------- */

  stopMusic(fade = 1): void {
    for (const h of this.musicHandles) h.stop(fade);
    this.musicHandles = [];
  }

  menuMusic(): void {
    this.stopMusic(0.5);
    this.musicHandles.push(this.musicBox(undefined, { tempo: 66, loop: true, vol: 0.35, bus: 'music', wrong: 0.12, detune: -30 }));
  }

  endingMusic(kind: 'normal' | 'true' | 'bad'): void {
    const c = this.ctx;
    if (!c) return;
    this.stopMusic(0.5);
    this.setChase(false);
    const g = c.createGain(); g.gain.value = 0.8; g.connect(this.musicBus);
    let stopped = false;
    const chords: number[][] = kind === 'true'
      ? [[NOTE.C4, NOTE.E4, NOTE.G4], [NOTE.A3, NOTE.C4, NOTE.E4], [NOTE.F3, NOTE.A3, NOTE.C4], [NOTE.G3, NOTE.B3, NOTE.D4]]
      : kind === 'normal'
        ? [[NOTE.A3, NOTE.C4, NOTE.E4], [NOTE.F3, NOTE.A3, NOTE.C4], [NOTE.D3, NOTE.F3, NOTE.A3], [NOTE.E3, NOTE['G#3'], NOTE.B3]]
        : [[NOTE.C3, NOTE['C#3'], NOTE.G3], [NOTE.B2, NOTE.C3, NOTE['F#3']], [NOTE.C3, NOTE['D#3'], NOTE.A3], [NOTE['A#2'], NOTE.B2, NOTE.F3]];
    let i = 0;
    const playChord = () => {
      if (stopped) return;
      const t = c.currentTime + 0.05;
      const ch = chords[i % chords.length];
      for (const f of ch) {
        const o = c.createOscillator(); o.type = kind === 'bad' ? 'sawtooth' : 'triangle'; o.frequency.value = f;
        const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 1.003;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'bad' ? 500 : 1400;
        const eg = c.createGain(); eg.gain.setValueAtTime(0, t); eg.gain.linearRampToValueAtTime(0.06, t + 1); eg.gain.linearRampToValueAtTime(0, t + 4.2);
        o.connect(lp); o2.connect(lp); lp.connect(eg).connect(g);
        o.start(t); o2.start(t); o.stop(t + 4.3); o2.stop(t + 4.3);
      }
      if (kind !== 'bad') {
        // gentle arpeggio on music box
        ch.forEach((f, k) => { this.mbNote(f * 2, t + 0.5 + k * 0.5, g, 1.5); this.mbNote(f * 4, t + 2 + k * 0.4, g, 1.2); });
      } else {
        this.noise(4, t, g, [[2, 0.08], [4, 0]], { type: 'bandpass', f: 400, q: 1 });
        if (i % 2 === 1) this.musicBoxBroken(t + 1, g);
      }
      i++;
      setTimeout(playChord, 4000);
    };
    playChord();
    this.musicHandles.push({ stop: (fade = 1) => { stopped = true; g.gain.setTargetAtTime(0, c.currentTime, fade / 3); setTimeout(() => g.disconnect(), fade * 1000 + 4500); } });
  }

  private musicBoxBroken(t: number, out: AudioNode): void {
    const seq = ['C5', 'C5', 'G5', 'G5', 'A5', 'A5', 'G5'];
    seq.forEach((n, k) => this.mbNote(NOTE[n] * Math.pow(2, -k * 0.4 / 12), t + k * (0.4 + k * 0.08), out, 1.2));
  }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
