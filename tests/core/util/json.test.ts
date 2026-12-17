/** core/util/json (docs/01 §7.2): clone, canonical form and the replay hash. */
import { describe, expect, it } from 'vitest';
import { canonicalJson, cloneJson, jsonEqual, stateHash } from '../../../src/core/util/json';

describe('cloneJson', () => {
  it('deep-copies and drops undefined like JSON.stringify', () => {
    const src = { a: [1, { b: 'x' }], c: undefined, d: null, e: { f: true } };
    const copy = cloneJson(src);
    expect(copy).toEqual({ a: [1, { b: 'x' }], d: null, e: { f: true } });
    expect(copy.a).not.toBe(src.a);
    expect(copy.e).not.toBe(src.e);
    expect('c' in copy).toBe(false);
  });
});

describe('canonicalJson', () => {
  it('ignores key insertion order', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, 'x'] } })).toBe('{"a":{"c":[3,"x"],"d":2},"b":1}');
    expect(jsonEqual({ x: 1, y: 2 }, { y: 2, x: 1 })).toBe(true);
    expect(jsonEqual({ x: 1 }, { x: 2 })).toBe(false);
  });

  it('matches JSON for non-finite numbers and undefined', () => {
    expect(canonicalJson([Number.NaN, Infinity, undefined])).toBe('[null,null,null]');
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});

describe('stateHash', () => {
  it('is stable, 8 hex chars, and order-insensitive (golden)', () => {
    expect(stateHash({ seed: 'jade-0001', slot: 0 })).toMatch(/^[0-9a-f]{8}$/);
    expect(stateHash({ slot: 0, seed: 'jade-0001' })).toBe(stateHash({ seed: 'jade-0001', slot: 0 }));
    expect(stateHash({ seed: 'jade-0001', slot: 1 })).not.toBe(stateHash({ seed: 'jade-0001', slot: 0 }));
  });
});
