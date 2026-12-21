/**
 * @module audio/patches/drone
 * The drone (docs/02 §10.1): two slightly detuned sawtooths through a 400 Hz
 * low-pass whose cutoff breathes on a slow LFO. It sits under the score from
 * tension 2 and under danger and boss battles (docs/02 §10.3).
 *
 * Rendered as a seamless loop: every partial and the LFO complete a whole
 * number of cycles in `seconds`, and the filter runs one loop of pre-roll so
 * its state at the seam matches. The engine loops the buffer.
 */
import { normalise, TAU } from './dsp.ts';

export interface DroneOptions {
  readonly freq: number;
  readonly sampleRate: number;
  /** Loop length; whole cycles of everything fit in it. */
  readonly seconds?: number;
  /** Beat between the two saws in Hz (rounded to whole cycles per loop). */
  readonly beatHz?: number;
  readonly cutoffHz?: number;
  /** Cutoff swing of the LFO, as a fraction of the cutoff. */
  readonly lfoDepth?: number;
}

export const DRONE_SECONDS = 6;
export const DRONE_CUTOFF_HZ = 400;

/**
 * A band-limited sawtooth: the harmonics below `limit` Hz, sin(kθ) by the
 * Chebyshev recurrence (one sin and one cos per sample).
 */
function saw(phase: number, freq: number, limit: number): number {
  const c = 2 * Math.cos(phase);
  let prev = 0;
  let cur = Math.sin(phase);
  let s = 0;
  for (let k = 1; k * freq < limit && k <= 24; k++) {
    s += cur / k;
    const next = c * cur - prev;
    prev = cur;
    cur = next;
  }
  return s;
}

export function renderDrone(o: DroneOptions): Float32Array {
  const sr = o.sampleRate;
  const seconds = o.seconds ?? DRONE_SECONDS;
  const n = Math.max(0, Math.round(seconds * sr));
  const out = new Float32Array(n);
  if (n === 0 || !(o.freq > 0)) return out;
  // Whole cycles per loop keep the seam silent.
  const f1 = Math.max(1, Math.round(o.freq * seconds)) / seconds;
  const f2 = f1 + Math.max(1, Math.round((o.beatHz ?? 0.25) * seconds)) / seconds;
  const lfoHz = 1 / seconds;
  const cutoff = o.cutoffHz ?? DRONE_CUTOFF_HZ;
  const depth = o.lfoDepth ?? 0.45;
  const limit = Math.min(sr * 0.45, cutoff * 5);
  // A two-pole low-pass (two one-poles) with a moving cutoff, pre-rolled over
  // the loop's last 50 ms so the filter state at the seam is the loop's own.
  let y1 = 0;
  let y2 = 0;
  const pre = Math.min(n, Math.round(0.05 * sr));
  for (let j = n - pre; j < n + n; j++) {
    const i = j % n;
    const t = i / sr;
    const fc = cutoff * (1 + depth * Math.sin(TAU * lfoHz * t));
    const a = 1 - Math.exp((-TAU * fc) / sr);
    const x = 0.5 * (saw(TAU * f1 * t, f1, limit) + saw(TAU * f2 * t + 1.3, f2, limit));
    y1 += a * (x - y1);
    y2 += a * (y1 - y2);
    if (j >= n) out[i] = y2;
  }
  return normalise(out, 0.8);
}
