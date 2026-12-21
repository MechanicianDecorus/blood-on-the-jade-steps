/**
 * @module audio/score/afflictions
 * The affliction soundscape (docs/02 §10.4, docs/08 M8) as pure data: which
 * layers the disciple's own afflictions (perceived: the disciple knows their
 * body) switch on, and how loud and fast they run.
 *
 *   Qi Deviation ≥ 1  a heartbeat: two sine thumps (55 / 48 Hz), 60 → 90 bpm
 *                     with the stage
 *   Qi Deviation ≥ 3  the music detunes up to ±25 cents in a slow random walk
 *   Heart Demon ≥ 1   a whisper drone: formant-filtered noise cycling a, o, u,
 *                     panned slowly across the field
 *   Heart Demon ≥ 3   the phantom tell is armed: a phantom telegraph rings a
 *                     quiet reversed bell (`score/battle.ts`; which telegraphs
 *                     are phantoms comes through the Perception Firewall)
 *   Toxicity ≥ 60     the master bus closes to 6 kHz; a 7.2 kHz tinnitus at −42 dB
 */
import { HEART_DEMON_PHANTOM_THRESHOLD } from '../../core/constants.ts';
import { TOXICITY_AUDIBLE } from './tension.ts';

export const AFFLICTION = {
  heartbeatHz: [55, 48] as const,
  /** Seconds between the two thumps of one beat. */
  heartbeatGap: 0.17,
  heartbeatBpm: [60, 90] as const,
  detuneFrom: 3,
  detuneCents: 25,
  /** The walk moves at most this many cents per step (one step per phrase or so). */
  detuneStepCents: 3,
  vowels: ['a', 'o', 'u'] as const,
  lowpassHz: 6000,
  tinnitusHz: 7200,
  tinnitusDb: -42,
} as const;

export interface AfflictionLayers {
  readonly heartbeat: { readonly bpm: number; readonly gain: number } | null;
  readonly detune: { readonly cents: number } | null;
  readonly whisper: { readonly gain: number; readonly vowels: readonly ('a' | 'o' | 'u')[] } | null;
  /** Heart Demon ≥ 3: phantom telegraphs ring the reversed bell. */
  readonly phantomTell: boolean;
  readonly toxicity: { readonly lowpassHz: number; readonly tinnitusHz: number; readonly tinnitusDb: number } | null;
}

export const NO_LAYERS: AfflictionLayers = { heartbeat: null, detune: null, whisper: null, phantomTell: false, toxicity: null };

/** Heartbeat tempo for a Qi Deviation stage: 60 bpm at stage 1, +10 per stage, 90 at stage 4. */
export function heartbeatBpm(stage: number): number {
  const [lo, hi] = AFFLICTION.heartbeatBpm;
  const s = Math.min(4, Math.max(1, Math.round(stage)));
  return lo + ((hi - lo) * (s - 1)) / 3;
}

export function afflictionLayers(a: { readonly qiDeviation: number; readonly heartDemon: number; readonly toxicity: number }): AfflictionLayers {
  const qd = a.qiDeviation;
  const hd = a.heartDemon;
  return {
    heartbeat: qd >= 1 ? { bpm: heartbeatBpm(qd), gain: 0.3 + 0.08 * (Math.min(4, qd) - 1) } : null,
    detune: qd >= AFFLICTION.detuneFrom ? { cents: AFFLICTION.detuneCents } : null,
    whisper: hd >= 1 ? { gain: 0.05 + 0.025 * (Math.min(5, hd) - 1), vowels: [...AFFLICTION.vowels] } : null,
    phantomTell: hd >= HEART_DEMON_PHANTOM_THRESHOLD,
    toxicity: a.toxicity >= TOXICITY_AUDIBLE ? { lowpassHz: AFFLICTION.lowpassHz, tinnitusHz: AFFLICTION.tinnitusHz, tinnitusDb: AFFLICTION.tinnitusDb } : null,
  };
}

/** One step of the detune random walk, reflected inside ±limit cents. */
export function detuneStep(cents: number, rand: () => number, limit: number = AFFLICTION.detuneCents): number {
  let next = cents + (rand() * 2 - 1) * AFFLICTION.detuneStepCents;
  if (next > limit) next = 2 * limit - next;
  if (next < -limit) next = -2 * limit - next;
  return Math.max(-limit, Math.min(limit, next));
}

/** Decibels to linear gain. */
export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}
