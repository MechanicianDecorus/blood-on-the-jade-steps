/**
 * @module audio/patches/dizi
 * The dizi flute (docs/02 §10.1): a sine with its 2nd and 3rd harmonics, a
 * breath of noise through a band-pass at the note, a slow 5 Hz ±12-cent
 * vibrato that blooms after the attack, and the membrane's buzz as a slight
 * saturation. It answers the guzheng every other phrase from tension 1
 * (docs/02 §10.3). Pure DSP like the other patches; peaks at 0.9.
 */
import { bandpass, fadeIn, fadeOut, normalise, saturate, TAU } from './dsp.ts';
import { noise } from './guzheng.ts';

export interface DiziOptions {
  readonly freq: number;
  readonly sampleRate: number;
  readonly seconds: number;
  /** Vibrato depth in cents (docs/02 §10.1: ±12). */
  readonly vibratoCents?: number;
  /** Breath noise level relative to the tone, 0–1. */
  readonly breath?: number;
  /** Membrane buzz: the saturation drive (1 = clean). */
  readonly buzz?: number;
  readonly seed?: number;
}

export const DIZI_VIBRATO_HZ = 5;
/** Harmonic levels: fundamental, 2nd, 3rd. */
export const DIZI_HARMONICS = [1, 0.42, 0.22] as const;

export function renderDizi(o: DiziOptions): Float32Array {
  const sr = o.sampleRate;
  const n = Math.max(0, Math.round(o.seconds * sr));
  const out = new Float32Array(n);
  if (n === 0 || !(o.freq > 0)) return out;
  const cents = (o.vibratoCents ?? 12) / 1200;
  const breath = Math.min(1, Math.max(0, o.breath ?? 0.35));
  const drive = Math.max(1, o.buzz ?? 1.8);
  const rand = noise(o.seed ?? 0xd121);
  const band = bandpass(o.freq, 6, sr);
  const attack = 0.07;
  const release = Math.min(0.25, o.seconds * 0.3);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    // Tongue, swell, hold, release.
    const env = Math.min(1, t / attack) * Math.min(1, (o.seconds - t) / release) * (0.85 + 0.15 * Math.min(1, t / 0.4));
    const bloom = Math.min(1, Math.max(0, (t - 0.25) / 0.5));
    const f = o.freq * (1 + cents * bloom * Math.sin(TAU * DIZI_VIBRATO_HZ * t));
    phase += (TAU * f) / sr;
    let tone = 0;
    for (const [k, level] of DIZI_HARMONICS.entries()) tone += level * Math.sin(phase * (k + 1));
    // A chiff of breath at the attack, then a steady breath under the tone.
    const air = band(rand(), f) * (breath * 2.2 + 3 * Math.exp(-t / 0.03));
    out[i] = saturate((tone * 0.6 + air) * Math.max(0, env), drive);
  }
  return normalise(fadeOut(fadeIn(out, sr), sr, 0.02));
}
