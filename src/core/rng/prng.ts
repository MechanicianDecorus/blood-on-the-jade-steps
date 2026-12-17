/**
 * @module core/rng/prng
 * Deterministic seeded PRNG: xoshiro128** (Blackman & Vigna, public domain)
 * seeded via cyrb128. 32-bit integer ops only, so identical across JS engines.
 *
 * Rules (docs/01 §3.3):
 *  - Core code never calls Math.random. Every roll goes through an Rng drawn
 *    from a named stream in RunSaveState.rng and written back afterwards.
 *  - Rng state is a plain RngState tuple, so it serialises into saves verbatim.
 */
import type { IntRange, Ratio, RngState } from '../schema/primitives.ts';
import { cyrb128 } from './hash.ts';

const TWO_POW_32 = 0x1_0000_0000;
/** Substituted for the (astronomically unlikely) all-zero seed, which is a fixed point. */
const ZERO_GUARD: RngState = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x76543210];

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}

function normalize(state: readonly number[]): RngState {
  const a = (state[0] ?? 0) >>> 0;
  const b = (state[1] ?? 0) >>> 0;
  const c = (state[2] ?? 0) >>> 0;
  const d = (state[3] ?? 0) >>> 0;
  if ((a | b | c | d) === 0) return ZERO_GUARD;
  return [a, b, c, d];
}

/** Hash an arbitrary seed string into a valid xoshiro128** state. */
export function stateFromSeed(seed: string): RngState {
  return normalize(cyrb128(seed));
}

/** Stable child state for (seed, label): independent of how many rolls happened elsewhere. */
export function deriveState(seed: string, label: string): RngState {
  return stateFromSeed(`${seed}\u241f${label}`);
}

export function isValidRngState(value: unknown): value is RngState {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((w) => Number.isInteger(w) && w >= 0 && w < TWO_POW_32) &&
    value.some((w) => w !== 0)
  );
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  private constructor(state: RngState) {
    const s = normalize(state);
    this.a = s[0];
    this.b = s[1];
    this.c = s[2];
    this.d = s[3];
  }

  static fromSeed(seed: string): Rng {
    return new Rng(stateFromSeed(seed));
  }

  static fromState(state: RngState): Rng {
    return new Rng(state);
  }

  /** Snapshot for persistence. Rng.fromState(rng.state()) continues the exact sequence. */
  state(): RngState {
    return normalize([this.a, this.b, this.c, this.d]);
  }

  clone(): Rng {
    return new Rng(this.state());
  }

  /** Next uint32 in [0, 2^32). */
  nextU32(): number {
    const result = Math.imul(rotl(Math.imul(this.b, 5), 7), 9) >>> 0;
    const t = this.b << 9;
    this.c ^= this.a;
    this.d ^= this.b;
    this.b ^= this.c;
    this.a ^= this.d;
    this.c ^= t;
    this.d = rotl(this.d, 11);
    return result;
  }

  /** Uniform float in [0, 1) with 32 bits of resolution. */
  float(): number {
    return this.nextU32() / TWO_POW_32;
  }

  /** Uniform integer in [min, max] (inclusive), without modulo bias. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new RangeError(`Rng.int expects integers, got [${min}, ${max}]`);
    }
    if (max < min) throw new RangeError(`Rng.int: max (${max}) < min (${min})`);
    const span = max - min + 1;
    if (span > TWO_POW_32) throw new RangeError(`Rng.int: span ${span} exceeds 2^32`);
    const limit = Math.floor(TWO_POW_32 / span) * span;
    let x = this.nextU32();
    while (x >= limit) x = this.nextU32();
    return min + (x % span);
  }

  range(r: IntRange): number {
    return this.int(r[0], r[1]);
  }

  /** true with probability p (p ≤ 0 never, p ≥ 1 always — still consumes one draw). */
  chance(p: Ratio): boolean {
    return this.float() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('Rng.pick: empty array');
    return items[this.int(0, items.length - 1)] as T;
  }

  /** Index drawn proportionally to non-negative finite weights. */
  weightedIndex(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) {
      if (!Number.isFinite(w) || w < 0) throw new RangeError(`Rng.weightedIndex: bad weight ${w}`);
      total += w;
    }
    if (total <= 0) throw new RangeError('Rng.weightedIndex: weights sum to 0');
    let r = this.float() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i] as number;
      if (r < 0) return i;
    }
    // Floating-point tail: fall back to the last positive weight.
    for (let i = weights.length - 1; i >= 0; i--) if ((weights[i] as number) > 0) return i;
    return weights.length - 1;
  }

  weighted<T>(items: readonly T[], weightOf: (item: T) => number): T {
    const index = this.weightedIndex(items.map(weightOf));
    return items[index] as T;
  }

  /** Fisher–Yates shuffle of a copy; the input is never mutated. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      const tmp = out[i] as T;
      out[i] = out[j] as T;
      out[j] = tmp;
    }
    return out;
  }

  /**
   * Child generator derived from the current state and a label, WITHOUT
   * advancing this generator. Same state + same label → same child.
   */
  fork(label: string): Rng {
    const s = this.state();
    return Rng.fromSeed(`${s[0]}:${s[1]}:${s[2]}:${s[3]}\u241f${label}`);
  }
}
