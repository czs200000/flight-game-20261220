// All sound is synthesised with WebAudio: a puttering engine whose pitch
// follows the throttle, wind rush that follows airspeed, and little chimes
// for rings, landings and mishaps. No audio files, nothing to download.

export class CourierAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    // Engine: two detuned saws through a low-pass, amplitude-chopped by an
    // LFO so it putters like a small radial instead of humming like a synth.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 31;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    const putter = ctx.createOscillator();
    putter.type = "sine";
    putter.frequency.value = 13;
    const putterDepth = ctx.createGain();
    putterDepth.gain.value = 0.35;
    putter.connect(putterDepth);
    putterDepth.connect(this.engineGain.gain);
    this.engineOsc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    sub.start();
    putter.start();
    this.subOsc = sub;
    this.putter = putter;

    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 900;
    band.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    noise.start();
  }

  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = this.muted || !flying ? 0 : 0.05 + throttle * 0.085;
    this.engineGain.gain.setTargetAtTime(level, t, 0.12);
    const rpm = 52 + throttle * 74;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.1);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.1);
    this.putter.frequency.setTargetAtTime(9 + throttle * 15, t, 0.1);
    const rush = this.muted || !flying ? 0 : Math.min(0.11, Math.max(0, (speed - 24) / 420));
    this.windGain.gain.setTargetAtTime(rush, t, 0.25);
  }

  blip(freq, when, dur, gain, type = "sine") {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  ringChime(combo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 660 * Math.pow(1.059, Math.min(combo, 8));
    this.blip(base, t, 0.5, 0.16, "triangle");
    this.blip(base * 1.5, t + 0.09, 0.55, 0.13, "triangle");
    this.blip(base * 2, t + 0.18, 0.6, 0.09, "sine");
  }

  thud(hard) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.blip(hard ? 58 : 84, t, hard ? 0.7 : 0.35, hard ? 0.3 : 0.16, "sine");
    if (hard) this.blip(41, t + 0.05, 0.9, 0.26, "triangle");
  }

  fanfare() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.blip(f, t + i * 0.14, 0.7, 0.14, "triangle");
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
