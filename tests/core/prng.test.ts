import { describe, expect, it } from 'vitest';
import {
  Rng,
  createStreams,
  cyrb128,
  deriveState,
  fnv1a32,
  hashHex,
  isValidRngState,
  stateFromSeed,
  withStream,
} from '../../src/core';
import { RNG_STREAMS } from '../../src/core/schema';

describe('xoshiro128** known-answer vectors', () => {
  // Reference values produced by Vigna's C implementation (xoshiro128starstar.c).
  it('matches the C reference for state [1,2,3,4]', () => {
    const rng = Rng.fromState([1, 2, 3, 4]);
    const out = Array.from({ length: 6 }, () => rng.nextU32());
    expect(out).toEqual([11520, 0, 5927040, 70819200, 2031721883, 1637235492]);
  });

  it('matches the C reference for a high-entropy state', () => {
    const rng = Rng.fromState([0xdeadbeef, 0x01234567, 0x89abcdef, 0xfeedface]);
    const out = Array.from({ length: 4 }, () => rng.nextU32());
    expect(out).toEqual([2576977298, 1162350735, 3441682048, 1347432117]);
  });
});

describe('seeding', () => {
  it('cyrb128 is stable (golden)', () => {
    expect(cyrb128('jade-0001')).toEqual([3678318785, 3700984349, 3404061284, 1580314794]);
  });

  it('string seeds produce a golden sequence', () => {
    const rng = Rng.fromSeed('jade-0001');
    expect(Array.from({ length: 5 }, () => rng.nextU32())).toEqual([
      1747160543, 2000694281, 1688365522, 162510794, 831810775,
    ]);
    const d20 = Rng.fromSeed('jade-0001');
    expect(Array.from({ length: 8 }, () => d20.int(1, 20))).toEqual([4, 2, 3, 15, 16, 8, 20, 7]);
  });

  it('same seed → identical sequences; different seeds diverge', () => {
    const a = Rng.fromSeed('same');
    const b = Rng.fromSeed('same');
    const c = Rng.fromSeed('other');
    const seqA = Array.from({ length: 50 }, () => a.nextU32());
    const seqB = Array.from({ length: 50 }, () => b.nextU32());
    const seqC = Array.from({ length: 50 }, () => c.nextU32());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('never yields the all-zero state, even for the zero vector', () => {
    expect(isValidRngState(stateFromSeed(''))).toBe(true);
    const rng = Rng.fromState([0, 0, 0, 0]);
    expect(isValidRngState(rng.state())).toBe(true);
    expect(rng.nextU32()).not.toBe(rng.nextU32());
  });

  it('deriveState is stable per (seed, label) and label-sensitive', () => {
    expect(deriveState('jade-0001', 'stream:weather')).toEqual([1578807136, 497071315, 1533997816, 285260526]);
    expect(deriveState('jade-0001', 'a')).not.toEqual(deriveState('jade-0001', 'b'));
  });
});

describe('state round-trip', () => {
  it('fromState(state()) continues the exact sequence', () => {
    const rng = Rng.fromSeed('roundtrip');
    for (let i = 0; i < 17; i++) rng.nextU32();
    const resumed = Rng.fromState(rng.state());
    expect(Array.from({ length: 20 }, () => resumed.nextU32())).toEqual(
      Array.from({ length: 20 }, () => rng.nextU32()),
    );
  });

  it('state survives JSON serialisation (save files)', () => {
    const rng = Rng.fromSeed('json');
    rng.nextU32();
    const restored = Rng.fromState(JSON.parse(JSON.stringify(rng.state())));
    expect(restored.nextU32()).toBe(rng.nextU32());
  });

  it('clone() is independent of the original', () => {
    const rng = Rng.fromSeed('clone');
    const copy = rng.clone();
    const first = rng.nextU32();
    expect(copy.nextU32()).toBe(first);
    rng.nextU32();
    expect(copy.state()).not.toEqual(rng.state());
  });
});

describe('distributions & bounds', () => {
  it('float() stays in [0, 1)', () => {
    const rng = Rng.fromSeed('float');
    for (let i = 0; i < 10_000; i++) {
      const f = rng.float();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
  });

  it('int() is inclusive and roughly uniform (d6 chi-square sanity)', () => {
    const rng = Rng.fromSeed('dice');
    const counts = [0, 0, 0, 0, 0, 0];
    const n = 60_000;
    for (let i = 0; i < n; i++) {
      const roll = rng.int(1, 6);
      expect(roll).toBeGreaterThanOrEqual(1);
      expect(roll).toBeLessThanOrEqual(6);
      counts[roll - 1]! += 1;
    }
    const expected = n / 6;
    const chi2 = counts.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
    // df = 5; p = 0.001 critical value ≈ 20.5. Deterministic seed, so this never flakes.
    expect(chi2).toBeLessThan(20.5);
  });

  it('int() handles degenerate and large spans', () => {
    const rng = Rng.fromSeed('spans');
    expect(rng.int(7, 7)).toBe(7);
    const big = rng.int(0, 0xffffffff);
    expect(big).toBeGreaterThanOrEqual(0);
    expect(big).toBeLessThanOrEqual(0xffffffff);
    expect(rng.int(-5, -3)).toBeLessThanOrEqual(-3);
  });

  it('int() rejects bad arguments', () => {
    const rng = Rng.fromSeed('bad');
    expect(() => rng.int(3, 1)).toThrow(RangeError);
    expect(() => rng.int(0.5, 2)).toThrow(RangeError);
  });

  it('chance() respects the extremes', () => {
    const rng = Rng.fromSeed('chance');
    for (let i = 0; i < 100; i++) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  it('weightedIndex() never picks zero-weight entries and tracks proportions', () => {
    const rng = Rng.fromSeed('weights');
    const counts = [0, 0, 0];
    for (let i = 0; i < 30_000; i++) counts[rng.weightedIndex([1, 0, 3])]! += 1;
    expect(counts[1]).toBe(0);
    const ratio = counts[2]! / counts[0]!;
    expect(ratio).toBeGreaterThan(2.8);
    expect(ratio).toBeLessThan(3.2);
    expect(() => rng.weightedIndex([0, 0])).toThrow(RangeError);
    expect(() => rng.weightedIndex([1, -1])).toThrow(RangeError);
  });

  it('pick() and shuffle() never mutate input and keep all elements', () => {
    const rng = Rng.fromSeed('shuffle');
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
    const out = rng.shuffle(input);
    expect([...out].sort((a, b) => a - b)).toEqual([...input]);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(input).toContain(rng.pick(input));
    expect(() => rng.pick([])).toThrow(RangeError);
  });
});

describe('fork & streams', () => {
  it('fork() does not advance the parent and is label-stable', () => {
    const rng = Rng.fromSeed('fork');
    const before = rng.state();
    const a = rng.fork('loot');
    const b = rng.fork('loot');
    const c = rng.fork('weather');
    expect(rng.state()).toEqual(before);
    expect(a.nextU32()).toBe(b.nextU32());
    expect(a.state()).not.toEqual(c.state());
  });

  it('createStreams builds one independent state per stream', () => {
    const streams = createStreams('jade-0001');
    expect(Object.keys(streams).sort()).toEqual([...RNG_STREAMS].sort());
    const unique = new Set(Object.values(streams).map((s) => s.join(':')));
    expect(unique.size).toBe(RNG_STREAMS.length);
    expect(createStreams('jade-0001')).toEqual(streams);
  });

  it('rolling one stream never perturbs another (stable-stream guarantee)', () => {
    const streams = createStreams('isolation');
    const { result, streams: after } = withStream(streams, 'combat', (rng) => rng.int(1, 100));
    expect(result).toBeGreaterThanOrEqual(1);
    expect(after.combat).not.toEqual(streams.combat);
    for (const name of RNG_STREAMS) if (name !== 'combat') expect(after[name]).toEqual(streams[name]);
    // Input object untouched (reducers stay pure).
    expect(streams.combat).toEqual(createStreams('isolation').combat);
  });
});

describe('hashes', () => {
  it('fnv1a32 golden values', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(hashHex('a')).toBe('e40c292c');
  });
});
