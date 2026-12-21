/**
 * @module audio/patches/guzheng
 * The guzheng voice (docs/02 §10.2): a Karplus–Strong plucked string rendered
 * to a sample buffer. The delay line is read at a fractional, time-varying
 * position, so the patch can do the instrument's signature left-hand press
 * bend (按音) and a gentle vibrato (揉弦) after the attack. Pure DSP on
 * Float32Arrays: no Web Audio here, so it is unit-tested headlessly and
 * `audio/engine.ts` only wraps the result in an AudioBuffer.
 *
 * `renderTremolo` is the battle ostinato's 轮指 (docs/02 §10.3): the four
 * fingers rolling over one string, about 12 plucks a second.
 */

export interface PluckOptions {
  readonly freq: number;
  readonly sampleRate: number;
  readonly seconds: number;
  /** Press bend in semitones (docs/02 §10.1: +2 over 120 ms), starting `bendAt` s after the pluck. */
  readonly bend?: number;
  readonly bendAt?: number;
  /** Vibrato depth in cents, faded in after the attack. */
  readonly vibratoCents?: number;
  /** 0 (dark, nylon) … 1 (bright, steel): the excitation's low-pass. */
  readonly brightness?: number;
  /** Per-period loop gain; closer to 1 rings longer. */
  readonly sustain?: number;
  /** Excitation noise seed: the same seed renders the same samples. */
  readonly seed?: number;
}

/** Small deterministic PRNG for excitation noise (mulberry32). */
export function noise(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** The press bend's ramp time. */
export const BEND_SECONDS = 0.12;

const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Renders one pluck. The result peaks at 0.9 (or is silent for a zero length). */
export function renderPluck(o: PluckOptions): Float32Array {
  const sr = o.sampleRate;
  const n = Math.max(0, Math.round(o.seconds * sr));
  const out = new Float32Array(n);
  if (n === 0 || !(o.freq > 0)) return out;
  const bend = o.bend ?? 0;
  const bendAt = o.bendAt ?? 0.18;
  const vib = (o.vibratoCents ?? 12) / 1200;
  const bright = Math.min(1, Math.max(0, o.brightness ?? 0.7));
  const sustain = Math.min(0.9999, Math.max(0.9, o.sustain ?? 0.996));
  const rand = noise(o.seed ?? 1);

  // The delay line must hold the longest period the bend and vibrato can reach.
  const lowest = o.freq * 2 ** (Math.min(0, bend) / 12) * (1 - vib * 2);
  let size = 64;
  while (size < sr / lowest + 4) size *= 2;
  const mask = size - 1;
  const line = new Float32Array(size);
  // Excitation: noise through a one-pole low-pass (brightness), plucked off-centre.
  const a = 0.15 + 0.8 * bright;
  let lp = 0;
  for (let i = 0; i < size; i++) {
    lp += a * (rand() - lp);
    line[i] = lp;
  }
  let mean = 0;
  for (let i = 0; i < size; i++) mean += line[i] ?? 0;
  mean /= size;
  for (let i = 0; i < size; i++) line[i] = (line[i] ?? 0) - mean;

  // Loop filter: a two-tap average (string damping) scaled so the decay rate
  // per second does not depend on pitch.
  const perSample = sustain ** (o.freq / 440);
  const attack = Math.max(1, Math.round(0.002 * sr));
  let write = 0;
  let prev = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = smooth((t - 0.08) / 0.4);
    const semis = bend * smooth((t - bendAt) / BEND_SECONDS);
    const wobble = 1 + vib * env * Math.sin(2 * Math.PI * 5.2 * t);
    // The two-tap average adds half a sample to the loop; take it off the read.
    const delay = sr / (o.freq * 2 ** (semis / 12) * wobble) - 0.5;
    const pos = write - delay;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const s0 = line[i0 & mask] ?? 0;
    const s1 = line[(i0 + 1) & mask] ?? 0;
    const y = s0 + (s1 - s0) * frac;
    line[write & mask] = perSample * (0.5 * y + 0.5 * prev);
    prev = y;
    write++;
    // A 2 ms soft attack removes the click of the raw noise burst.
    const v = i < attack ? (y * i) / attack : y;
    out[i] = v;
    const m = Math.abs(v);
    if (m > peak) peak = m;
  }
  const gain = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * gain;
  return out;
}

export interface TremoloOptions extends PluckOptions {
  /** Plucks per second (the four-finger roll). */
  readonly rate?: number;
}

export const TREMOLO_RATE = 12;

/** A 轮指 tremolo: alternating short plucks at `rate`, the index finger leaning in, swelling then easing. */
export function renderTremolo(o: TremoloOptions): Float32Array {
  const sr = o.sampleRate;
  const n = Math.max(0, Math.round(o.seconds * sr));
  const out = new Float32Array(n);
  if (n === 0 || !(o.freq > 0)) return out;
  const short = Math.min(o.seconds, 0.5);
  const fingers = [0, 1].map((k) => renderPluck({ ...o, seconds: short, bend: 0, sustain: 0.99, brightness: (o.brightness ?? 0.7) - 0.15 * k, seed: (o.seed ?? 1) + k }));
  const step = sr / (o.rate ?? TREMOLO_RATE);
  for (let k = 0; ; k++) {
    const at = Math.round(k * step);
    if (at >= n) break;
    const pluck = fingers[k % 2] ?? fingers[0];
    if (!pluck) break;
    const x = at / n;
    const gain = (k % 4 === 0 ? 1 : 0.7) * (0.75 + 0.25 * Math.min(1, x * 4)) * (1 - 0.35 * x);
    for (let i = 0; i < pluck.length && at + i < n; i++) out[at + i] = (out[at + i] ?? 0) + (pluck[i] ?? 0) * gain;
  }
  // Ease the last 30 ms: the roll stops on a damped string, not a cut.
  const ease = Math.min(n, Math.round(0.03 * sr));
  for (let i = 0; i < ease; i++) out[n - 1 - i] = (out[n - 1 - i] ?? 0) * (i / ease);
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * g;
  return out;
}
