/**
 * M8 gate (docs/08 M8, docs/02 §5 row 5): the code-only 3D LUT generator. A
 * 16³ RGBA8 table in the `(r + g·size + b·size²)·4` layout, the identity grade
 * reproduces its input within one step, warm moods push red over blue, night
 * lifts the blues, every zone and battle arena has a mood, and a refill writes
 * into the same buffer (no shader rebuilds in the post stack).
 */
import { describe, expect, it } from 'vitest';
import { TIME_SLOTS } from '../../src/core/schema/primitives';
import { buildContentDB } from '../../src/data/contentDb';
import { MANIFEST } from '../../src/engine/assets/manifest';
import {
  ARENA_GRADES,
  IDENTITY_GRADE,
  LUT_SIZE,
  ZONE_GRADES,
  generateLut,
  gradeColor,
  lutMood,
  mixGrades,
  sameGrade,
  type LutGrade,
} from '../../src/engine/postfx/lut';

const db = buildContentDB();
const N = LUT_SIZE - 1;
const at = (lut: Uint8Array, r: number, g: number, b: number) => {
  const i = (r + g * LUT_SIZE + b * LUT_SIZE * LUT_SIZE) * 4;
  return [lut[i]!, lut[i + 1]!, lut[i + 2]!, lut[i + 3]!] as const;
};
/** Mean red − blue over the whole table (a white-balance read). */
const warmthOf = (lut: Uint8Array) => {
  let sum = 0;
  for (let i = 0; i < lut.length; i += 4) sum += lut[i]! - lut[i + 2]!;
  return sum / (lut.length / 4);
};

describe('3D LUT generator', () => {
  it('builds a 16³ RGBA8 table: opaque, in range, in the LookupTexture layout', () => {
    const lut = generateLut(lutMood('zone.outer_courtyard', 'afternoon'));
    expect(LUT_SIZE).toBe(16);
    expect(lut).toBeInstanceOf(Uint8Array);
    expect(lut.length).toBe(16 * 16 * 16 * 4);
    for (let i = 3; i < lut.length; i += 4) expect(lut[i]).toBe(255);
    // Red runs fastest, blue slowest: corners land where the layout says.
    const id = generateLut(IDENTITY_GRADE);
    expect(at(id, N, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(id, 0, N, 0)).toEqual([0, 255, 0, 255]);
    expect(at(id, 0, 0, N)).toEqual([0, 0, 255, 255]);
  });

  it('the identity grade reproduces its input within one 8-bit step', () => {
    const id = generateLut(IDENTITY_GRADE);
    for (let b = 0; b < LUT_SIZE; b++)
      for (let g = 0; g < LUT_SIZE; g++)
        for (let r = 0; r < LUT_SIZE; r++) {
          const [lr, lg, lb] = at(id, r, g, b);
          expect(Math.abs(lr - (r / N) * 255)).toBeLessThanOrEqual(1);
          expect(Math.abs(lg - (g / N) * 255)).toBeLessThanOrEqual(1);
          expect(Math.abs(lb - (b / N) * 255)).toBeLessThanOrEqual(1);
        }
  });

  it('every mood stays monotonic along each axis on the grey ramp (no banding inversions)', () => {
    for (const place of [...Object.keys(ZONE_GRADES), ...Object.keys(ARENA_GRADES)]) {
      for (const slot of TIME_SLOTS) {
        const lut = generateLut(lutMood(place, slot));
        let prev = -1;
        for (let v = 0; v < LUT_SIZE; v++) {
          const [r, g, b] = at(lut, v, v, v);
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          expect(lum, `${place} ${slot} grey ${v}`).toBeGreaterThanOrEqual(prev);
          prev = lum;
        }
        // Black is never crushed past the paper's fade, white never blown into a cast.
        const [wr, wg, wb] = at(lut, N, N, N);
        expect(Math.min(wr, wg, wb), `${place} ${slot} white`).toBeGreaterThan(200);
      }
    }
  });

  it('a warm grade raises red over blue; a cold one the reverse', () => {
    const neutral = warmthOf(generateLut(IDENTITY_GRADE));
    const warm: LutGrade = { ...IDENTITY_GRADE, warmth: 0.6 };
    const cold: LutGrade = { ...IDENTITY_GRADE, warmth: -0.6 };
    expect(warmthOf(generateLut(warm))).toBeGreaterThan(neutral + 2);
    expect(warmthOf(generateLut(cold))).toBeLessThan(neutral - 2);
    // The Black Market's lantern amber is warmer than the Mountain Gate's mist.
    expect(warmthOf(generateLut(lutMood('zone.black_market', 'morning')))).toBeGreaterThan(
      warmthOf(generateLut(lutMood('zone.mountain_gate', 'morning'))),
    );
  });

  it('afternoon warms and night cools a mood (the slot light bends the grade)', () => {
    const afternoon = warmthOf(generateLut(lutMood('zone.outer_courtyard', 'afternoon')));
    const morning = warmthOf(generateLut(lutMood('zone.outer_courtyard', 'morning')));
    const night = warmthOf(generateLut(lutMood('zone.outer_courtyard', 'night')));
    expect(afternoon).toBeGreaterThan(morning);
    expect(night).toBeLessThan(morning);
    // Night lifts the shadows toward blue ink.
    const [r0, , b0] = at(generateLut(lutMood('zone.outer_courtyard', 'night')), 0, 0, 0);
    expect(b0).toBeGreaterThan(r0);
  });

  it('is deterministic and refills the same buffer in place', () => {
    const mood = lutMood('arena.moon_pool', 'night');
    const a = generateLut(mood);
    expect(generateLut(mood)).toEqual(a);
    const buf = generateLut(IDENTITY_GRADE);
    const same = generateLut(mood, LUT_SIZE, buf);
    expect(same).toBe(buf);
    expect(same).toEqual(a);
    // A wrong-sized buffer is never written past its end: a new table comes back.
    const small = new Uint8Array(16);
    expect(generateLut(mood, LUT_SIZE, small)).not.toBe(small);
  });

  it('every zone and every battle arena has its own mood; unknown places grade neutral', () => {
    for (const zone of db.zones.all) expect(ZONE_GRADES[zone.id], zone.id).toBeDefined();
    for (const id of Object.keys(MANIFEST.arenas)) expect(ARENA_GRADES[id], id).toBeDefined();
    expect(sameGrade(lutMood('place.nowhere', 'morning'), IDENTITY_GRADE)).toBe(true);
    expect(sameGrade(lutMood(null, 'morning'), IDENTITY_GRADE)).toBe(true);
  });

  it('mixes moods linearly for the 600 ms slot lerp', () => {
    const a = lutMood('zone.herb_garden', 'morning');
    const b = lutMood('zone.herb_garden', 'night');
    expect(sameGrade(mixGrades(a, b, 0), a)).toBe(true);
    expect(sameGrade(mixGrades(a, b, 1), b)).toBe(true);
    expect(sameGrade(mixGrades(a, b, 2), b)).toBe(true);
    const half = mixGrades(a, b, 0.5);
    expect(half.warmth).toBeCloseTo((a.warmth + b.warmth) / 2, 9);
    expect(half.lift[2]).toBeCloseTo((a.lift[2] + b.lift[2]) / 2, 9);
    const c = gradeColor(half, 0.5, 0.5, 0.5);
    expect(c.every((v) => v >= 0 && v <= 1)).toBe(true);
  });
});
