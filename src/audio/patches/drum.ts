/**
 * @module audio/patches/drum
 * The tanggu (堂鼓) hall drum (docs/02 §10.1): a sine whose pitch drops from
 * 180 to 50 Hz as the head settles, over a short noise click for the stick.
 * It keeps the score's beats from tension 2 (on 1 and 3) and the battle
 * patterns (docs/02 §10.3). Pure DSP; peaks at 0.9.
 */
import { fadeIn, lowpass, normalise, TAU } from './dsp.ts';
import { noise } from './guzheng.ts';

export interface DrumOptions {
  readonly sampleRate: number;
  /** Pitch scale (1 = the 180 → 50 Hz drop). */
  readonly pitch?: number;
  readonly seconds?: number;
  /** Stick click level, 0–1. */
  readonly click?: number;
  readonly seed?: number;
}

export const DRUM_FROM_HZ = 180;
export const DRUM_TO_HZ = 50;
export const DRUM_SECONDS = 0.7;

export function renderDrum(o: DrumOptions): Float32Array {
  const sr = o.sampleRate;
  const p = o.pitch ?? 1;
  const n = Math.max(0, Math.round((o.seconds ?? DRUM_SECONDS) * sr));
  const out = new Float32Array(n);
  const rand = noise(o.seed ?? 0xd2a1);
  const lp = lowpass(2400, sr);
  const click = Math.min(1, Math.max(0, o.click ?? 0.55));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = (DRUM_TO_HZ + (DRUM_FROM_HZ - DRUM_TO_HZ) * Math.exp(-t / 0.045)) * p;
    phase += (TAU * f) / sr;
    out[i] = Math.sin(phase) * Math.exp(-t / 0.24) + lp(rand()) * Math.exp(-t / 0.012) * click * 2;
  }
  return normalise(fadeIn(out, sr));
}
