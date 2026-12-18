/**
 * @module audio/patches/strike
 * Battle sound effects (docs/02 §10, docs/08 M3), synthesised like the other
 * patches: pure DSP over a seeded noise source, each peaking at 0.9.
 *
 *   clang   a parry: steel on steel, inharmonic bell partials and a bright tick
 *   qi      a Qi burst: a falling sub thump under a swelling breath of noise
 *   ignite  a talisman: a paper crackle and a rising whistle as the ink catches
 *   impact  a landed blow: a short pitched thud and a cloth-and-skin slap
 *   drum    the score's war drum: a low tom with a pitch drop (the tension pulse)
 */
import { noise } from './guzheng.ts';

export type StrikePatch = 'clang' | 'qi' | 'ignite' | 'impact' | 'drum';

export interface StrikeOptions {
  readonly patch: StrikePatch;
  readonly sampleRate: number;
  /** Pitch scale (1 = the patch's own pitch). */
  readonly pitch?: number;
  readonly seed?: number;
}

/** Seconds rendered per patch. */
export const STRIKE_SECONDS: Readonly<Record<StrikePatch, number>> = { clang: 1.1, qi: 0.9, ignite: 0.8, impact: 0.35, drum: 0.7 };

const TAU = 2 * Math.PI;

function normalise(out: Float32Array): Float32Array {
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const g = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) * g;
  return out;
}

/** One-pole low-pass state. */
function lowpass(cut: number, sr: number): (x: number) => number {
  const a = 1 - Math.exp((-TAU * cut) / sr);
  let y = 0;
  return (x) => (y += a * (x - y));
}

export function renderStrike(o: StrikeOptions): Float32Array {
  const sr = o.sampleRate;
  const p = o.pitch ?? 1;
  const n = Math.round(STRIKE_SECONDS[o.patch] * sr);
  const out = new Float32Array(n);
  const rand = noise(o.seed ?? 0x51ce);
  switch (o.patch) {
    case 'clang': {
      const f0 = 820 * p;
      const partials = [
        [1, 1, 0.5],
        [2.76, 0.6, 0.3],
        [5.4, 0.4, 0.18],
        [8.93, 0.25, 0.09],
        [13.3, 0.15, 0.05],
      ] as const;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let s = 0;
        for (const [r, l, d] of partials) if (f0 * r < sr / 2) s += l * Math.exp(-t / d) * Math.sin(TAU * f0 * r * t + r);
        s += rand() * Math.exp(-t / 0.006) * 0.9;
        out[i] = s;
      }
      break;
    }
    case 'qi': {
      const lp = lowpass(900, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = (55 + 70 * Math.exp(-t / 0.12)) * p;
        phase += (TAU * f) / sr;
        const swell = Math.min(1, t / 0.08) * Math.exp(-t / 0.32);
        out[i] = Math.sin(phase) * Math.exp(-t / 0.35) * 0.9 + lp(rand()) * swell * 1.6;
      }
      break;
    }
    case 'ignite': {
      const lp = lowpass(3200, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const crackle = rand() > 0.985 - 0.01 * Math.exp(-t / 0.2) ? rand() : 0;
        const f = (320 + 900 * Math.min(1, t / 0.5)) * p;
        phase += (TAU * f) / sr;
        const whistle = Math.sin(phase) * Math.min(1, t / 0.15) * Math.exp(-t / 0.3) * 0.35;
        out[i] = lp(crackle) * 3 * Math.exp(-t / 0.32) + whistle + rand() * 0.05 * Math.exp(-t / 0.3);
      }
      break;
    }
    case 'impact': {
      const lp = lowpass(1800, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = (48 + 90 * Math.exp(-t / 0.03)) * p;
        phase += (TAU * f) / sr;
        out[i] = Math.sin(phase) * Math.exp(-t / 0.09) + lp(rand()) * Math.exp(-t / 0.02) * 1.4;
      }
      break;
    }
    case 'drum': {
      const lp = lowpass(500, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const f = (62 + 40 * Math.exp(-t / 0.05)) * p;
        phase += (TAU * f) / sr;
        out[i] = Math.sin(phase) * Math.exp(-t / 0.22) + lp(rand()) * Math.exp(-t / 0.04) * 0.6;
      }
      break;
    }
  }
  // A 2 ms fade-in keeps the first sample from clicking.
  const fade = Math.min(n, Math.round(0.002 * sr));
  for (let i = 0; i < fade; i++) out[i] = (out[i] ?? 0) * (i / fade);
  return normalise(out);
}
