/**
 * @module audio/patches/craft
 * The minigames' sound effects (docs/02 §10, docs/08 M4), synthesised like the
 * battle strikes: pure DSP over a seeded noise source, each peaking at 0.9.
 *
 *   crackle  the cauldron fire: Poisson-timed sparks, denser as the pitch
 *            (the heat) rises (docs/02 §10.2)
 *   hiss     a herb hitting the cauldron, or heat over the band: a swell of
 *            high-passed steam noise (its gain is the overshoot)
 *   blowout  the cauldron (or the qi) bursting: a low boom, debris crackle
 *            and a second of ringing
 *   chime    a harmonious breath, a sealed reading: a small bronze bell
 *   tick     bamboo under the brush or the beat: a short hollow knock
 */
import { noise } from './guzheng.ts';

export type CraftPatch = 'crackle' | 'hiss' | 'blowout' | 'chime' | 'tick';
export const CRAFT_PATCHES: readonly CraftPatch[] = ['crackle', 'hiss', 'blowout', 'chime', 'tick'];

export interface CraftOptions {
  readonly patch: CraftPatch;
  readonly sampleRate: number;
  /** Pitch scale (1 = the patch's own pitch). */
  readonly pitch?: number;
  readonly seed?: number;
}

export const CRAFT_SECONDS: Readonly<Record<CraftPatch, number>> = { crackle: 0.6, hiss: 0.9, blowout: 1.6, chime: 1.8, tick: 0.14 };

const TAU = 2 * Math.PI;

function normalise(out: Float32Array): Float32Array {
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const g = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) * g;
  return out;
}

function lowpass(cut: number, sr: number): (x: number) => number {
  const a = 1 - Math.exp((-TAU * cut) / sr);
  let y = 0;
  return (x) => (y += a * (x - y));
}

export function renderCraft(o: CraftOptions): Float32Array {
  const sr = o.sampleRate;
  const p = o.pitch ?? 1;
  const n = Math.round(CRAFT_SECONDS[o.patch] * sr);
  const out = new Float32Array(n);
  const rand = noise(o.seed ?? 0xc4af);
  switch (o.patch) {
    case 'crackle': {
      // Poisson arrivals: exponential gaps at a rate that grows with the heat.
      const rate = 26 * p * p;
      const lp = lowpass(2600 * p, sr);
      // rand() is in [-1, 1): map it to a uniform u in [0, 1) for −ln(1 − u) / rate.
      const gap = () => Math.max(1, Math.round((-Math.log(1 - (rand() * 0.5 + 0.5) * 0.999) / rate) * sr));
      let next = gap();
      let spark = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        if (i >= next) {
          spark = rand() * 0.6 + 0.4;
          next = i + gap();
        }
        spark *= 0.985;
        out[i] = lp(spark * (rand() * 0.5 + 0.5)) * Math.exp(-t / 0.35) + rand() * 0.02 * Math.exp(-t / 0.2);
      }
      break;
    }
    case 'hiss': {
      // High-passed noise (the difference of a low-pass) swelling, then fading.
      const lp = lowpass(1800 * p, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const x = rand();
        const env = Math.min(1, t / 0.06) * Math.exp(-t / 0.28);
        out[i] = (x - lp(x)) * env;
      }
      break;
    }
    case 'blowout': {
      const lp = lowpass(700, sr);
      const debris = lowpass(3000, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = (38 + 80 * Math.exp(-t / 0.09)) * p;
        phase += (TAU * f) / sr;
        const boom = Math.sin(phase) * Math.exp(-t / 0.4) * 1.2 + lp(rand()) * Math.exp(-t / 0.55) * 2.2;
        const bits = t > 0.05 && rand() > 0.993 + 0.004 * Math.min(1, t) ? debris(rand()) * 4 : debris(0) * 0.9;
        // The cauldron rings for a second after (two bronze partials).
        const ring = (Math.sin(TAU * 311 * p * t) + 0.5 * Math.sin(TAU * 311 * 2.71 * p * t)) * 0.12 * Math.min(1, t / 0.02) * Math.exp(-t / 0.45);
        out[i] = boom + bits * Math.exp(-t / 0.5) + ring + rand() * 0.25 * Math.exp(-t / 0.05);
      }
      break;
    }
    case 'chime': {
      const f0 = 1320 * p;
      const partials = [
        [1, 1, 0.9],
        [2.02, 0.45, 0.5],
        [3.01, 0.22, 0.3],
        [4.24, 0.12, 0.18],
      ] as const;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let s = 0;
        for (const [r, l, d] of partials) if (f0 * r < sr / 2) s += l * Math.exp(-t / d) * Math.sin(TAU * f0 * r * t);
        out[i] = s + rand() * 0.2 * Math.exp(-t / 0.004);
      }
      break;
    }
    case 'tick': {
      const f0 = 1050 * p;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        out[i] = Math.sin(TAU * f0 * t) * Math.exp(-t / 0.018) + 0.5 * Math.sin(TAU * f0 * 2.37 * t) * Math.exp(-t / 0.009) + rand() * Math.exp(-t / 0.002) * 0.6;
      }
      break;
    }
  }
  const fade = Math.min(n, Math.round(0.002 * sr));
  for (let i = 0; i < fade; i++) out[i] = (out[i] ?? 0) * (i / fade);
  return normalise(out);
}
