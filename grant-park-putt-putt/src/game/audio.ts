/** C major pentatonic, two octaves, for the Merit School chime ramp. */
const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

type AudioContextCtor = typeof AudioContext;

/** Procedural putt-putt sounds. Nothing is created until the first user gesture. */
export class SoundBoard {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastBounce = 0;
  muted = false;

  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor: AudioContextCtor | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
      const length = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  }

  private ready() {
    return this.ctx && this.master && !this.muted ? { ctx: this.ctx, out: this.master } : null;
  }

  private tone(
    freq: number,
    duration: number,
    {
      type = "sine",
      gain = 0.5,
      delay = 0,
      endFreq,
      attack = 0.004,
    }: { type?: OscillatorType; gain?: number; delay?: number; endFreq?: number; attack?: number } = {},
  ) {
    const r = this.ready();
    if (!r) return;
    const t0 = r.ctx.currentTime + delay;
    const osc = r.ctx.createOscillator();
    const amp = r.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp).connect(r.out);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  private hiss(
    duration: number,
    {
      gain = 0.3,
      delay = 0,
      filter = "bandpass",
      freq = 1200,
      endFreq,
      q = 1,
    }: { gain?: number; delay?: number; filter?: BiquadFilterType; freq?: number; endFreq?: number; q?: number } = {},
  ) {
    const r = this.ready();
    if (!r || !this.noise) return;
    const t0 = r.ctx.currentTime + delay;
    const src = r.ctx.createBufferSource();
    src.buffer = this.noise;
    const biquad = r.ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.Q.value = q;
    biquad.frequency.setValueAtTime(freq, t0);
    if (endFreq) biquad.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    const amp = r.ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(biquad).connect(amp).connect(r.out);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + duration + 0.05);
  }

  putt(power: number) {
    this.hiss(0.05, { gain: 0.25 + power * 0.35, freq: 2400, q: 0.8 });
    this.tone(180 + power * 120, 0.09, { gain: 0.35 + power * 0.3, endFreq: 90 });
  }

  bounce(speed: number, kind: "wall" | "ivy" | "steel" = "wall") {
    const r = this.ready();
    if (!r) return;
    const now = r.ctx.currentTime;
    if (now - this.lastBounce < 0.035) return;
    this.lastBounce = now;
    const k = Math.min(1, speed / 900);
    if (kind === "ivy") {
      this.hiss(0.12, { gain: 0.12 + k * 0.2, freq: 700, q: 0.6 });
      return;
    }
    const base = kind === "steel" ? 1250 : 520;
    this.tone(base + k * 200, kind === "steel" ? 0.22 : 0.08, {
      type: kind === "steel" ? "triangle" : "sine",
      gain: 0.08 + k * 0.32,
      endFreq: base * 0.6,
    });
    this.hiss(0.03, { gain: 0.06 + k * 0.18, freq: 3000 });
  }

  chime(index: number) {
    const freq = CHIME_NOTES[index % CHIME_NOTES.length];
    this.tone(freq, 0.9, { type: "triangle", gain: 0.32 });
    this.tone(freq * 2.76, 0.35, { gain: 0.06 });
  }

  cup() {
    this.tone(720, 0.12, { gain: 0.32, endFreq: 380 });
    this.tone(300, 0.18, { gain: 0.3, delay: 0.09, endFreq: 140 });
    this.hiss(0.04, { gain: 0.14, delay: 0.16, freq: 2200 });
    this.hiss(0.03, { gain: 0.1, delay: 0.24, freq: 2600 });
  }

  lip() {
    this.tone(880, 0.07, { gain: 0.25, endFreq: 640 });
    this.tone(660, 0.07, { gain: 0.18, delay: 0.06, endFreq: 500 });
  }

  splash() {
    this.hiss(0.55, { gain: 0.45, filter: "lowpass", freq: 2400, endFreq: 300, q: 0.4 });
    this.tone(220, 0.2, { gain: 0.18, endFreq: 70 });
  }

  outOfBounds() {
    this.tone(330, 0.18, { type: "triangle", gain: 0.22 });
    this.tone(247, 0.28, { type: "triangle", gain: 0.22, delay: 0.16 });
  }

  pop() {
    this.hiss(0.32, { gain: 0.32, filter: "highpass", freq: 900 });
    this.tone(400, 0.25, { type: "square", gain: 0.05, endFreq: 1400 });
    [0.08, 0.15, 0.21].forEach((delay) => this.hiss(0.05, { gain: 0.16, delay, freq: 3500 }));
  }

  swish() {
    this.hiss(0.35, { gain: 0.3, freq: 600, endFreq: 3600, q: 1.4 });
  }

  bridgeBell() {
    this.tone(1180, 0.5, { type: "triangle", gain: 0.12 });
  }

  fanfare(kind: "ace" | "good" | "par" | "meh") {
    const notes =
      kind === "ace"
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : kind === "good"
          ? [587.33, 739.99, 880]
          : kind === "par"
            ? [523.25, 659.25]
            : [392, 349.23];
    notes.forEach((freq, i) =>
      this.tone(freq, kind === "ace" ? 0.6 : 0.4, { type: "triangle", gain: 0.2, delay: i * 0.11 }),
    );
  }
}
