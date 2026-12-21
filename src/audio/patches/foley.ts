/**
 * @module audio/patches/foley
 * The small sounds of the world and the interface (docs/02 §10.2, §10.4),
 * pure DSP like the other patches, each peaking at 0.9:
 *
 *   step       a footstep in free roam, by terrain: noise ticks, flagstone
 *              bright, packed earth dull, a wooden deck hollow (comb filter)
 *   click      the bamboo UI click: two short resonant pings (1.1, 2.3 kHz)
 *   unfurl     a scroll opening (a panel): low-passed noise sweeping up,
 *              with a paper flutter AM
 *   heartbeat  Qi Deviation's pulse: two sine thumps, 55 then 48 Hz
 *   whisper    the Heart Demon's drone: noise through two formants gliding
 *              a → o → u → a, a seamless loop the engine pans slowly
 */
import type { TerrainKind } from '../../core/schema/index.ts';
import { bandpass, fadeIn, fadeOut, highpass, lowpass, normalise, TAU } from './dsp.ts';
import { noise } from './guzheng.ts';

export type FoleyPatch = 'click' | 'unfurl' | 'heartbeat';

/** How a surface answers a foot. `comb` is the hollow resonance under a deck (Hz). */
export interface StepRecipe {
  /** Band-pass centre of the tick (Hz) and its Q. */
  readonly tone: number;
  readonly q: number;
  /** Tick decay (s). */
  readonly decay: number;
  /** A low body thump under the tick, 0–1. */
  readonly body: number;
  /** Comb filter frequency for hollow surfaces, or null. */
  readonly comb: number | null;
  /** A soft swish after the tick (grass, water), 0–1, and its length (s). */
  readonly swish: number;
  readonly swishSeconds: number;
  /** Level relative to the loudest surface. */
  readonly level: number;
}

/** Footstep recipes per terrain (docs/02 §10.2); null = no step (walls, the void). */
export const STEP_RECIPES: Readonly<Record<TerrainKind, StepRecipe | null>> = {
  void: null,
  wall: null,
  flagstone: { tone: 3400, q: 1.4, decay: 0.022, body: 0.3, comb: null, swish: 0, swishSeconds: 0, level: 1 },
  stairs: { tone: 2800, q: 1.3, decay: 0.026, body: 0.4, comb: null, swish: 0, swishSeconds: 0, level: 0.95 },
  rock: { tone: 2300, q: 2, decay: 0.02, body: 0.35, comb: null, swish: 0, swishSeconds: 0, level: 0.9 },
  packed_earth: { tone: 520, q: 0.8, decay: 0.045, body: 0.7, comb: null, swish: 0.15, swishSeconds: 0.05, level: 0.75 },
  moss: { tone: 800, q: 0.7, decay: 0.05, body: 0.4, comb: null, swish: 0.3, swishSeconds: 0.07, level: 0.5 },
  grass: { tone: 1500, q: 0.6, decay: 0.03, body: 0.25, comb: null, swish: 0.9, swishSeconds: 0.12, level: 0.6 },
  wood_deck: { tone: 1100, q: 1.2, decay: 0.03, body: 0.6, comb: 180, swish: 0, swishSeconds: 0, level: 0.9 },
  bamboo: { tone: 1700, q: 1.6, decay: 0.025, body: 0.35, comb: 310, swish: 0.2, swishSeconds: 0.06, level: 0.7 },
  water: { tone: 900, q: 0.9, decay: 0.06, body: 0.5, comb: null, swish: 1, swishSeconds: 0.22, level: 0.8 },
  shallow_water: { tone: 1300, q: 0.9, decay: 0.04, body: 0.3, comb: null, swish: 0.8, swishSeconds: 0.14, level: 0.7 },
};

export const STEP_SECONDS = 0.3;

/** One footstep on a surface; `seed` varies the foot (the director alternates two). */
export function renderStep(recipe: StepRecipe, sampleRate: number, seed = 1): Float32Array {
  const sr = sampleRate;
  const n = Math.round(STEP_SECONDS * sr);
  const out = new Float32Array(n);
  const rand = noise(0x57e9 + seed * 101);
  const tick = bandpass(recipe.tone * (1 + 0.04 * ((seed % 3) - 1)), recipe.q, sr);
  const swish = highpass(1800, sr);
  const thump = lowpass(160, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const heel = tick(rand()) * Math.exp(-t / recipe.decay) * 3;
    const body = thump(rand()) * Math.exp(-t / 0.03) * recipe.body * 8;
    const brush = recipe.swish > 0 ? swish(rand()) * recipe.swish * Math.min(1, t / 0.015) * Math.exp(-t / recipe.swishSeconds) * 0.8 : 0;
    out[i] = heel + body + brush;
  }
  if (recipe.comb) {
    // A hollow cavity: feedback comb at the deck's resonance.
    const d = Math.max(1, Math.round(sr / recipe.comb));
    for (let i = d; i < n; i++) out[i] = (out[i] ?? 0) + 0.72 * (out[i - d] ?? 0);
  }
  return normalise(fadeOut(fadeIn(out, sr, 0.001), sr, 0.03), 0.9 * recipe.level);
}

/** Pings of the bamboo click (Hz) and the delay of the second (s). */
export const CLICK_HZ = [1100, 2300] as const;
export const CLICK_GAP = 0.018;

export const FOLEY_SECONDS: Readonly<Record<FoleyPatch, number>> = { click: 0.12, unfurl: 0.75, heartbeat: 0.5 };

/** The two thumps of a heartbeat (Hz) and the gap between them (s), docs/02 §10.4. */
export const HEARTBEAT_HZ = [55, 48] as const;
export const HEARTBEAT_GAP = 0.17;

export function renderFoley(patch: FoleyPatch, sampleRate: number, seed = 1): Float32Array {
  const sr = sampleRate;
  const n = Math.round(FOLEY_SECONDS[patch] * sr);
  const out = new Float32Array(n);
  const rand = noise(0xf01e + seed);
  switch (patch) {
    case 'click': {
      // A knuckle tap, rung through two narrow bamboo resonances, the second a beat later.
      CLICK_HZ.forEach((hz, k) => {
        const ring = bandpass(hz, 28, sr);
        const at = Math.round(k * CLICK_GAP * sr);
        for (let i = at; i < n; i++) {
          const t = (i - at) / sr;
          const exc = t < 0.002 ? rand() : 0;
          out[i] = (out[i] ?? 0) + ring(exc) * (k === 0 ? 1 : 0.7) * Math.exp(-t / 0.03) * 40;
        }
      });
      break;
    }
    case 'unfurl': {
      // Noise through a one-pole low-pass whose cutoff sweeps 300 → 2,500 Hz as the paper opens.
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const x = t / FOLEY_SECONDS.unfurl;
        const cut = 300 * (2500 / 300) ** Math.min(1, x * 1.4);
        y += (1 - Math.exp((-TAU * cut) / sr)) * (rand() - y);
        // Paper flutter: AM at ~24 Hz, slowing as the scroll comes to rest.
        const flutter = 0.6 + 0.4 * Math.sin(TAU * (24 - 8 * x) * t);
        const env = Math.min(1, t / 0.06) * Math.max(0, 1 - x) ** 1.5;
        out[i] = y * flutter * env;
      }
      break;
    }
    case 'heartbeat': {
      HEARTBEAT_HZ.forEach((hz, k) => {
        const at = Math.round(k * HEARTBEAT_GAP * sr);
        let phase = 0;
        for (let i = at; i < n; i++) {
          const t = (i - at) / sr;
          phase += (TAU * hz * (1 + 0.25 * Math.exp(-t / 0.03))) / sr;
          out[i] = (out[i] ?? 0) + Math.sin(phase) * Math.min(1, t / 0.006) * Math.exp(-t / (k === 0 ? 0.09 : 0.11)) * (k === 0 ? 1 : 0.75);
        }
      });
      break;
    }
  }
  return normalise(fadeOut(fadeIn(out, sr), sr, 0.01));
}

/** Formants (F1, F2 in Hz) of the whisper's vowels (docs/02 §10.4). */
export const VOWEL_FORMANTS: Readonly<Record<'a' | 'o' | 'u', readonly [number, number]>> = {
  a: [800, 1150],
  o: [450, 800],
  u: [325, 700],
};

export const WHISPER_SECONDS = 6;

/**
 * The whisper drone: breath noise through two formant band-passes gliding
 * a → o → u → a over the loop, murmuring in syllables. Loops seamlessly (the
 * glide and the syllables close on whole cycles).
 */
export function renderWhisper(sampleRate: number, seconds = WHISPER_SECONDS, seed = 7): Float32Array {
  const sr = sampleRate;
  const n = Math.max(0, Math.round(seconds * sr));
  const out = new Float32Array(n);
  const rand = noise(0x3415 + seed);
  const f1 = bandpass(800, 9, sr);
  const f2 = bandpass(1150, 11, sr);
  const vowels = (['a', 'o', 'u'] as const).map((v) => VOWEL_FORMANTS[v]);
  const syllables = Math.max(1, Math.round(seconds * 1.6));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const x = (t / seconds) * vowels.length;
    const k = Math.floor(x) % vowels.length;
    const from = vowels[k] ?? VOWEL_FORMANTS.a;
    const to = vowels[(k + 1) % vowels.length] ?? VOWEL_FORMANTS.a;
    const g = x - Math.floor(x);
    const ease = g * g * (3 - 2 * g);
    const a = from[0] + (to[0] - from[0]) * ease;
    const b = from[1] + (to[1] - from[1]) * ease;
    const murmur = 0.55 + 0.45 * Math.sin((TAU * syllables * t) / seconds) ** 2;
    const breath = rand();
    out[i] = (f1(breath, a) + 0.7 * f2(breath, b)) * murmur;
  }
  return normalise(out, 0.8);
}
