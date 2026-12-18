/**
 * @module engine/feel/trauma
 * Trauma-based camera shake (docs/08 M3 "feel v1"). Blows add trauma (0–1);
 * it bleeds away linearly; the shake is trauma² so small taps barely move the
 * frame while a posture break rattles it. The motion comes from smooth hashed
 * value noise on the scaled presentation clock, so a hit-stop also freezes
 * the shake and the same timeline shakes the same way twice.
 */

/** Trauma lost per second. */
export const TRAUMA_DECAY = 1.5;
export const SHAKE_MAX = { offset: 0.16, roll: 0.022 } as const;
const SHAKE_HZ = 18;

export function addTrauma(trauma: number, amount: number): number {
  return Math.min(1, Math.max(0, trauma + amount));
}

export function decayTrauma(trauma: number, seconds: number): number {
  return Math.max(0, trauma - TRAUMA_DECAY * Math.max(0, seconds));
}

/** Integer hash → [0, 1). */
function hash01(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 1D value noise in [−1, 1] on channel `ch`. */
export function shakeNoise(t: number, ch: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const a = hash01(i * 3 + ch * 7919);
  const b = hash01((i + 1) * 3 + ch * 7919);
  const s = f * f * (3 - 2 * f);
  return (a + (b - a) * s) * 2 - 1;
}

export interface Shake {
  readonly x: number;
  readonly y: number;
  readonly roll: number;
}

export function shake(trauma: number, time: number): Shake {
  const s = trauma * trauma;
  if (s <= 0) return { x: 0, y: 0, roll: 0 };
  const t = time * SHAKE_HZ;
  return {
    x: SHAKE_MAX.offset * s * shakeNoise(t, 1),
    y: SHAKE_MAX.offset * s * shakeNoise(t, 2),
    roll: SHAKE_MAX.roll * s * shakeNoise(t, 3),
  };
}
