/**
 * The integer sine table (core/math/lut.ts, docs/01 §3.3): pinned against
 * Math.sin here (tests may use transcendental Math; core may not), symmetric,
 * and exact integer arithmetic for interpolated samples.
 */
import { describe, expect, it } from 'vitest';
import { cosTurn, icos, isin, LUT_STEPS, SIN_LUT, SIN_ONE, sinTurn } from '../../../src/core/math/lut';

describe('integer sine LUT', () => {
  it('has 256 Q12 entries within one unit of Math.sin', () => {
    expect(SIN_LUT).toHaveLength(LUT_STEPS);
    SIN_LUT.forEach((v, i) => {
      expect(Number.isInteger(v)).toBe(true);
      expect(Math.abs(v - Math.round(SIN_ONE * Math.sin((2 * Math.PI * i) / LUT_STEPS)))).toBeLessThanOrEqual(1);
    });
  });

  it('pins the cardinal points and golden values', () => {
    expect([isin(0), isin(64), isin(128), isin(192)]).toEqual([0, 4096, 0, -4096]);
    expect([icos(0), icos(64), icos(128)]).toEqual([4096, 0, -4096]);
    expect([isin(32), isin(-32), isin(256 + 32)]).toEqual([2896, -2896, 2896]);
  });

  it('is odd and wraps every turn', () => {
    for (let i = -300; i <= 300; i++) {
      expect(isin(-i)).toBe(-isin(i) || 0);
      expect(isin(i + LUT_STEPS)).toBe(isin(i));
    }
  });

  it('interpolates fractions of a turn in exact integers', () => {
    for (const den of [7, 60, 90, 113, 240]) {
      for (let num = 0; num <= den * 2; num++) {
        const s = sinTurn(num, den);
        expect(Number.isInteger(s)).toBe(true);
        expect(Math.abs(s - SIN_ONE * Math.sin((2 * Math.PI * num) / den))).toBeLessThanOrEqual(4);
        expect(Math.abs(cosTurn(num, den) - SIN_ONE * Math.cos((2 * Math.PI * num) / den))).toBeLessThanOrEqual(4);
      }
    }
    expect([sinTurn(1, 4), sinTurn(1, 2), sinTurn(3, 4), cosTurn(0, 9)]).toEqual([4096, 0, -4096, 4096]);
  });
});
