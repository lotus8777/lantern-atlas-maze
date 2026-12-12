// Synthesised sound: every cue is a small WebAudio figure, so the game ships
// no audio files and stays silent until the keeper first interacts.

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.ambientNodes = null;
  }

  ensureStarted() {
    if (this.context || typeof window === "undefined") return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, { at = 0, length = 0.18, type = "sine", gain = 0.16, slide = 0 } = {}) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + at;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + length);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  step(sprinting) {
    this.tone(sprinting ? 150 : 118, { length: 0.07, type: "triangle", gain: 0.045, slide: -35 });
  }

  bump() {
    this.tone(84, { length: 0.11, type: "square", gain: 0.05, slide: -22 });
  }

  firefly() {
    this.tone(1318, { length: 0.16, gain: 0.1 });
    this.tone(1975, { at: 0.07, length: 0.22, gain: 0.08 });
  }

  shard(found, needed) {
    const base = 523 * Math.pow(1.122, found);
    this.tone(base, { length: 0.34, type: "triangle", gain: 0.16 });
    this.tone(base * 1.5, { at: 0.1, length: 0.4, gain: 0.12 });
    if (found >= needed) this.gateOpens();
  }

  gateOpens() {
    [392, 523, 659, 784].forEach((freq, i) =>
      this.tone(freq, { at: 0.22 + i * 0.11, length: 0.5, type: "triangle", gain: 0.14 }));
  }

  flask() {
    this.tone(440, { length: 0.2, type: "sine", gain: 0.12, slide: 220 });
  }

  thorn() {
    this.tone(220, { length: 0.16, type: "sawtooth", gain: 0.07, slide: -140 });
  }

  chalk() {
    this.tone(880, { length: 0.06, type: "square", gain: 0.035, slide: -300 });
  }

  locked() {
    this.tone(196, { length: 0.22, type: "triangle", gain: 0.13 });
    this.tone(185, { at: 0.16, length: 0.3, type: "triangle", gain: 0.13 });
  }

  floorClear() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) =>
      this.tone(freq, { at: i * 0.13, length: 0.55, type: "triangle", gain: 0.15 }));
  }

  startAmbient() {
    if (!this.context || this.ambientNodes) return;
    const gain = this.context.createGain();
    gain.gain.value = 0.028;
    const filter = this.context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    const oscillators = [110, 164.8, 220].map((freq) => {
      const osc = this.context.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    const lfo = this.context.createOscillator();
    const lfoGain = this.context.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    filter.connect(gain).connect(this.master);
    this.ambientNodes = { gain, oscillators, lfo };
  }
}
