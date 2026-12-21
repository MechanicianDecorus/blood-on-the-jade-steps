/**
 * @module audio/patches/strike
 * Battle sound effects (docs/02 §10.2, docs/08 M3/M8), synthesised like the
 * other patches: pure DSP over a seeded noise source, each peaking at 0.9.
 *
 *   clang   a parry: three inharmonic partials (1, 2.4, 5.9 × 1.8 kHz) over a
 *           25 ms noise transient, a 350 ms decay and a slight downward drift
 *   qi      a Qi burst: noise through a band-pass sweeping 200 → 2,400 Hz,
 *           swelling, over a sub thump
 *   ignite  a talisman: a crackle of sparse impulses, then a rising whoosh (600 ms)
 *   impact  a landed blow: a short pitched thud and a cloth-and-skin slap
 *   drum    the tanggu (patches/drum.ts): a 180 → 50 Hz drop and a stick click
 */
import { bandpass, fadeIn, lowpass, normalise, TAU } from './dsp.ts';
import { renderDrum } from './drum.ts';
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
export const STRIKE_SECONDS: Readonly<Record<StrikePatch, number>> = { clang: 1.1, qi: 0.9, ignite: 0.6, impact: 0.35, drum: 0.7 };

/** The parry's partials (ratio, level, decay s) over 1.8 kHz (docs/02 §10.2). */
export const CLANG_PARTIALS = [
  [1, 1, 0.35],
  [2.4, 0.55, 0.22],
  [5.9, 0.3, 0.12],
] as const;
export const CLANG_HZ = 1800;

export function renderStrike(o: StrikeOptions): Float32Array {
  const sr = o.sampleRate;
  const p = o.pitch ?? 1;
  const n = Math.round(STRIKE_SECONDS[o.patch] * sr);
  const out = new Float32Array(n);
  const rand = noise(o.seed ?? 0x51ce);
  switch (o.patch) {
    case 'clang': {
      const phases = CLANG_PARTIALS.map((_, k) => k * 0.9);
      const hp = bandpass(4000, 0.7, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        // The blade settles: a slight downward drift (about 10 cents).
        const f0 = CLANG_HZ * p * (1 - 0.006 * (1 - Math.exp(-t / 0.3)));
        let s = 0;
        for (const [k, [r, l, d]] of CLANG_PARTIALS.entries()) {
          const f = f0 * r;
          if (f >= sr / 2) continue;
          phases[k] = (phases[k] ?? 0) + (TAU * f) / sr;
          s += l * Math.exp(-t / d) * Math.sin(phases[k] ?? 0);
        }
        const transient = t < 0.025 ? hp(rand()) * (1 - t / 0.025) * 1.6 : 0;
        out[i] = s + transient;
      }
      break;
    }
    case 'qi': {
      const band = bandpass(200, 2.2, sr);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const sweep = 200 * (2400 / 200) ** Math.min(1, t / 0.55);
        const swell = Math.min(1, t / 0.12) * Math.exp(-Math.max(0, t - 0.12) / 0.3);
        const f = (50 + 60 * Math.exp(-t / 0.1)) * p;
        phase += (TAU * f) / sr;
        out[i] = band(rand(), sweep * p) * swell * 3.2 + Math.sin(phase) * Math.exp(-t / 0.28) * 0.9;
      }
      break;
    }
    case 'ignite': {
      const lp = lowpass(3200, sr);
      const whoosh = bandpass(600, 1.4, sr);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        // Sparse impulses while the paper catches, thinning out.
        const crackle = t < 0.3 && rand() > 0.982 + 0.06 * t ? rand() : 0;
        // The ink catches: the whoosh rises in pitch and blooms, then burns out by 600 ms.
        const rise = Math.min(1, Math.max(0, (t - 0.06) / 0.16));
        const air = whoosh(rand(), (600 + 2600 * rise) * p) * rise * Math.exp(-Math.max(0, t - 0.22) / 0.09) * 1.8;
        out[i] = lp(crackle) * 3 * Math.exp(-t / 0.25) + air;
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
    case 'drum':
      out.set(renderDrum({ sampleRate: sr, pitch: p, seconds: STRIKE_SECONDS.drum, seed: o.seed ?? 0x51ce }).subarray(0, n));
      break;
  }
  return normalise(fadeIn(out, sr));
}
