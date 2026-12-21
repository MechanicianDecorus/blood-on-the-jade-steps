/**
 * @module audio/patches/dsp
 * Small shared DSP for the rendered patches (docs/02 §10.1–10.2): one-pole
 * and biquad filters as per-sample closures, peak normalisation, a click-free
 * fade and buffer reversal (the inheritance arena's reversed guzheng and the
 * Heart Demon's reversed bell are "sample-free, using buffer reverse on a
 * rendered pluck", docs/02 §10.3). Pure functions on Float32Arrays.
 */

export const TAU = 2 * Math.PI;

/** Scales a buffer so its peak is `to` (0.9 by default); silence stays silent. */
export function normalise(out: Float32Array, to = 0.9): Float32Array {
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const g = peak > 0 ? to / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) * g;
  return out;
}

/** A one-pole low-pass. */
export function lowpass(cut: number, sr: number): (x: number) => number {
  const a = 1 - Math.exp((-TAU * cut) / sr);
  let y = 0;
  return (x) => (y += a * (x - y));
}

/** A one-pole high-pass (the input minus its low-pass). */
export function highpass(cut: number, sr: number): (x: number) => number {
  const lp = lowpass(cut, sr);
  return (x) => x - lp(x);
}

/**
 * A biquad band-pass (RBJ cookbook, constant 0 dB peak gain) whose centre may
 * move per sample: `f(x, hz)`; `hz` defaults to the initial centre.
 */
export function bandpass(hz: number, q: number, sr: number): (x: number, at?: number) => number {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let last = -1;
  let b0 = 0;
  let a1 = 0;
  let a2 = 0;
  let a0 = 1;
  const coeffs = (f: number) => {
    const w = (TAU * Math.min(f, sr * 0.45)) / sr;
    const alpha = Math.sin(w) / (2 * q);
    a0 = 1 + alpha;
    b0 = alpha;
    a1 = -2 * Math.cos(w);
    a2 = 1 - alpha;
    last = f;
  };
  coeffs(hz);
  return (x, at = hz) => {
    if (Math.abs(at - last) > 0.5) coeffs(at);
    const y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Linear fade-in over `seconds` (2 ms keeps a buffer's first sample from clicking). */
export function fadeIn(out: Float32Array, sr: number, seconds = 0.002): Float32Array {
  const n = Math.min(out.length, Math.round(seconds * sr));
  for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * (i / n);
  return out;
}

/** Linear fade-out over the last `seconds`. */
export function fadeOut(out: Float32Array, sr: number, seconds = 0.01): Float32Array {
  const n = Math.min(out.length, Math.round(seconds * sr));
  for (let i = 0; i < n; i++) {
    const k = out.length - 1 - i;
    out[k] = (out[k] ?? 0) * (i / n);
  }
  return out;
}

/** A reversed copy: a decaying strike becomes a swell that cuts off. */
export function reversed(samples: Float32Array): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[samples.length - 1 - i] ?? 0;
  return out;
}

/** Soft saturation (the dizi's membrane buzz). */
export function saturate(x: number, drive: number): number {
  return Math.tanh(x * drive) / Math.tanh(drive);
}
