// audio.js — all sound is generated with WebAudio: an engine hum whose
// pitch follows speed, a skid hiss when drifting, countdown beeps and a
// short finish jingle. No audio files, no network. Everything is guarded
// so a browser without audio (or a headless one) simply stays silent.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
    this.started = false;
  }

  /** Call from a user gesture (or any time; failure is silent). */
  start() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.started = true;
      // Engine: two detuned sawtooths through a low-pass filter.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 60;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.value = 91;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(filter);
      osc2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      osc2.start();
      this.engineOsc2 = osc2;
      // Skid: looped white noise through a band-pass, gain driven by drift.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      noise.start();
    } catch {
      this.ctx = null;
    }
  }

  /** Continuous engine/skid update, called every frame. */
  update(speedNorm, drifting, racing) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const target = racing ? 0.05 + speedNorm * 0.06 : 0.0;
      this.engineGain.gain.setTargetAtTime(target, t, 0.08);
      const freq = 55 + speedNorm * 190;
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, t, 0.05);
      this.skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.05);
    } catch { /* audio is best-effort */ }
  }

  beep(final) {
    if (!this.ctx || this.muted) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = final ? 880 : 440;
      g.gain.value = 0.18;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      o.stop(this.ctx.currentTime + (final ? 0.5 : 0.18));
    } catch { /* best-effort */ }
  }

  jingle() {
    if (!this.ctx || this.muted) return;
    try {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        const t0 = this.ctx.currentTime + i * 0.14;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.32);
      });
    } catch { /* best-effort */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      try {
        this.engineGain.gain.value = 0;
        this.skidGain.gain.value = 0;
      } catch { /* best-effort */ }
    }
    return this.muted;
  }
}
