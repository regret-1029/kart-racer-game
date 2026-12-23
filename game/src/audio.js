// All sound is synthesised with WebAudio — no audio files. A little
// two-stroke engine whose pitch follows the player's speed, plus blips for
// pickups, boosts, shells, spins and the countdown lights.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.03);
    }
  }

  startEngine() {
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 31;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    filter.Q.value = 2.2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const g2 = ctx.createGain();
    g2.gain.value = 0.55;
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(g2);
    g2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  // speedRatio 0..1.15, throttle 0..1, drifting adds a tyre-squeal wobble.
  engine(speedRatio, throttle, drifting, running) {
    if (!this.ctx || !this.engineOsc) return;
    if (!Number.isFinite(speedRatio) || !Number.isFinite(throttle)) return;
    const t = this.ctx.currentTime;
    const base = 58 + speedRatio * 196 + throttle * 26;
    const wobble = drifting ? Math.sin(t * 47) * 9 : 0;
    this.engineOsc.frequency.setTargetAtTime(base + wobble, t, 0.045);
    this.engineOsc2.frequency.setTargetAtTime((base + wobble) / 2, t, 0.045);
    const gain = running ? 0.05 + throttle * 0.045 + speedRatio * 0.03 : 0.012;
    this.engineGain.gain.setTargetAtTime(gain, t, 0.08);
  }

  tone(freq, dur, { type = 'sine', gain = 0.18, slide = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.2, freq = 900, q = 0.8, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  countdownBeep(final) {
    if (final) {
      this.tone(880, 0.5, { type: 'square', gain: 0.14 });
      this.tone(1320, 0.5, { type: 'sine', gain: 0.12 });
    } else {
      this.tone(440, 0.18, { type: 'square', gain: 0.11 });
    }
  }

  pickup() {
    this.tone(660, 0.09, { type: 'triangle', gain: 0.16 });
    this.tone(990, 0.12, { type: 'triangle', gain: 0.16, delay: 0.07 });
  }

  rouletteTick() {
    this.tone(1200, 0.03, { type: 'square', gain: 0.05 });
  }

  boost() {
    this.noise(0.55, { gain: 0.22, freq: 1400, q: 0.6 });
    this.tone(320, 0.5, { type: 'sawtooth', gain: 0.07, slide: 940 });
  }

  driftTurbo(superTurbo) {
    this.noise(0.4, { gain: 0.18, freq: superTurbo ? 1900 : 1500, q: 0.7 });
    this.tone(superTurbo ? 520 : 420, 0.38, { type: 'triangle', gain: 0.12, slide: 1180 });
  }

  shellFire() {
    this.tone(900, 0.28, { type: 'sawtooth', gain: 0.08, slide: 240 });
    this.noise(0.2, { gain: 0.1, freq: 2200 });
  }

  bananaDrop() {
    this.tone(520, 0.16, { type: 'sine', gain: 0.12, slide: 210 });
  }

  spinOut() {
    this.tone(760, 0.55, { type: 'square', gain: 0.09, slide: 140 });
    this.noise(0.4, { gain: 0.12, freq: 700 });
  }

  bump() {
    this.noise(0.12, { gain: 0.16, freq: 320, q: 1.4 });
    this.tone(120, 0.12, { type: 'sine', gain: 0.16, slide: 60 });
  }

  star() {
    const notes = [784, 988, 1175, 1568, 1175, 1568];
    notes.forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', gain: 0.13, delay: i * 0.09 }));
  }

  lap(finalLap) {
    this.tone(659, 0.14, { type: 'triangle', gain: 0.15 });
    this.tone(880, 0.2, { type: 'triangle', gain: 0.15, delay: 0.12 });
    if (finalLap) this.tone(1175, 0.3, { type: 'triangle', gain: 0.16, delay: 0.26 });
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 440, 523, 440];
    notes.forEach((f, i) => {
      this.tone(f, 0.34, { type: 'triangle', gain: 0.16, delay: i * 0.16 });
      this.tone(f / 2, 0.34, { type: 'sine', gain: 0.08, delay: i * 0.16 });
    });
  }
}
