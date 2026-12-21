/**
 * @module engine/postfx/lut
 * Code-only colour grading (docs/02 §5 row 5, docs/08 M8): a 16³ 3D lookup
 * table generated from a handful of grade parameters, never loaded from a
 * file. Each zone (and battle arena) has a mood, bent by the time slot's
 * `LightingPreset.grade.warmth`; `PostFX` lerps between moods with the 600 ms
 * slot light and rewrites the one texture's data in place (no shader
 * rebuilds). Pure: Uint8Array RGBA, index `(r + g·size + b·size²)·4`, the
 * layout `LookupTexture` (postprocessing) samples. Inputs and outputs are
 * display (sRGB-encoded) values in 0–1.
 */
import type { TimeSlot, ZoneId } from '../../core/schema/primitives.ts';
import { LIGHTING } from '../assets/lighting.ts';

export const LUT_SIZE = 16;

type Rgb = readonly [number, number, number];

export interface LutGrade {
  /** −1 (blue) … 1 (amber): white balance. */
  readonly warmth: number;
  /** Shadow tint, added where luminance is low (−0.1…0.1 per channel). */
  readonly lift: Rgb;
  /** Highlight tint, multiplied where luminance is high (≈ 0.9…1.1). */
  readonly gain: Rgb;
  /** Extra saturation −1…1. */
  readonly saturation: number;
  /** S-curve strength 0…0.6 around mid-grey. */
  readonly contrast: number;
  /** Lifted black point 0…0.12 (rice-paper ink wash). */
  readonly fade: number;
}

export const IDENTITY_GRADE: LutGrade = { warmth: 0, lift: [0, 0, 0], gain: [1, 1, 1], saturation: 0, contrast: 0, fade: 0 };

const MARTIAL: LutGrade = { warmth: 0.06, lift: [0.012, 0.004, 0], gain: [1.03, 1, 0.96], saturation: 0, contrast: 0.2, fade: 0.01 };
const MARKET: LutGrade = { warmth: 0.18, lift: [0.025, 0.008, -0.004], gain: [1.05, 0.99, 0.92], saturation: 0.08, contrast: 0.22, fade: 0.01 };

/** Each zone's mood (docs/02 §3): the slot's warmth is added on top. */
export const ZONE_GRADES: Readonly<Record<ZoneId, LutGrade>> = {
  'zone.outer_courtyard': { warmth: 0.05, lift: [0.01, 0.005, 0], gain: [1.02, 1, 0.97], saturation: 0.04, contrast: 0.12, fade: 0.02 },
  'zone.bamboo_dormitories': { warmth: -0.02, lift: [0, 0.012, 0.004], gain: [0.98, 1.03, 0.97], saturation: 0.06, contrast: 0.1, fade: 0.025 },
  'zone.contribution_hall': { warmth: 0.12, lift: [0.015, 0.008, 0], gain: [1.04, 1.01, 0.94], saturation: 0.02, contrast: 0.16, fade: 0.015 },
  'zone.herb_garden': { warmth: 0.02, lift: [0, 0.015, 0.006], gain: [0.98, 1.04, 0.96], saturation: 0.12, contrast: 0.08, fade: 0.02 },
  'zone.martial_grounds': MARTIAL,
  'zone.scripture_pavilion': { warmth: 0.1, lift: [0.014, 0.01, 0.002], gain: [1.03, 1.01, 0.95], saturation: -0.06, contrast: 0.1, fade: 0.04 },
  'zone.black_market': MARKET,
  'zone.mountain_gate': { warmth: -0.06, lift: [0, 0.004, 0.012], gain: [0.98, 1.01, 1.04], saturation: 0.02, contrast: 0.14, fade: 0.03 },
};

/** Battle arenas grade like the place they stand in (arena ids are presentation keys). */
export const ARENA_GRADES: Readonly<Record<string, LutGrade>> = {
  'arena.stone_ring': MARTIAL,
  'arena.forest_clearing': { warmth: -0.04, lift: [0, 0.014, 0.008], gain: [0.97, 1.03, 0.99], saturation: 0.04, contrast: 0.2, fade: 0.015 },
  'arena.back_alley': MARKET,
  'arena.jade_summit': { warmth: 0.04, lift: [0, 0.01, 0.008], gain: [1.01, 1.04, 1.0], saturation: 0.1, contrast: 0.22, fade: 0.01 },
  'arena.moon_pool': { warmth: -0.2, lift: [0, 0.006, 0.02], gain: [0.95, 1.0, 1.06], saturation: -0.05, contrast: 0.16, fade: 0.035 },
};

/** Night pulls every mood toward a blue, low-key ink. */
const NIGHT_LIFT: Rgb = [0, 0.004, 0.018];

/** The mood for a place at a time slot (zone or arena id; unknown places grade neutral). */
export function lutMood(place: string | null, slot: TimeSlot): LutGrade {
  const base = (place && (ZONE_GRADES[place as ZoneId] ?? ARENA_GRADES[place])) || IDENTITY_GRADE;
  const warmth = base.warmth + LIGHTING[slot].grade.warmth;
  const night = slot === 'night';
  return {
    ...base,
    warmth: Math.max(-1, Math.min(1, warmth)),
    lift: night ? [base.lift[0] + NIGHT_LIFT[0], base.lift[1] + NIGHT_LIFT[1], base.lift[2] + NIGHT_LIFT[2]] : base.lift,
    contrast: base.contrast + (night ? 0.05 : 0),
  };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export function mixGrades(a: LutGrade, b: LutGrade, t: number): LutGrade {
  const k = Math.min(1, Math.max(0, t));
  return {
    warmth: mix(a.warmth, b.warmth, k),
    lift: mixRgb(a.lift, b.lift, k),
    gain: mixRgb(a.gain, b.gain, k),
    saturation: mix(a.saturation, b.saturation, k),
    contrast: mix(a.contrast, b.contrast, k),
    fade: mix(a.fade, b.fade, k),
  };
}

export function sameGrade(a: LutGrade, b: LutGrade): boolean {
  const eq = (x: number, y: number) => Math.abs(x - y) < 1e-4;
  return (
    eq(a.warmth, b.warmth) &&
    eq(a.saturation, b.saturation) &&
    eq(a.contrast, b.contrast) &&
    eq(a.fade, b.fade) &&
    a.lift.every((v, i) => eq(v, b.lift[i] ?? 0)) &&
    a.gain.every((v, i) => eq(v, b.gain[i] ?? 0))
  );
}

/** One graded colour (display values 0–1). */
export function gradeColor(g: LutGrade, r: number, gr: number, b: number): [number, number, number] {
  // White balance: amber pushes red up and blue down, blue the reverse.
  const w = g.warmth * 0.06;
  let c: [number, number, number] = [r * (1 + w), gr * (1 + w * 0.2), b * (1 - w)];
  // Lift the shadows, tint the highlights (weighted by luminance).
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const shadow = (1 - lum) * (1 - lum);
  const high = lum * lum;
  c = [0, 1, 2].map((i) => {
    const v = c[i as 0 | 1 | 2];
    return v + (g.lift[i] ?? 0) * shadow + v * ((g.gain[i] ?? 1) - 1) * high;
  }) as [number, number, number];
  // Saturation around the new luminance.
  const l2 = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const s = 1 + g.saturation;
  c = [l2 + (c[0] - l2) * s, l2 + (c[1] - l2) * s, l2 + (c[2] - l2) * s];
  // A smooth S-curve about mid-grey, then the paper's lifted black.
  c = c.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    const curved = x + g.contrast * (x * x * (3 - 2 * x) - x);
    return g.fade + curved * (1 - g.fade);
  }) as [number, number, number];
  return c;
}

/** Generates (or refills `out` with) a size³ RGBA8 LUT for a grade. */
export function generateLut(g: LutGrade, size: number = LUT_SIZE, out?: Uint8Array): Uint8Array {
  const data = out && out.length === size * size * size * 4 ? out : new Uint8Array(size * size * size * 4);
  const n = size - 1;
  let i = 0;
  for (let b = 0; b < size; b++) {
    for (let gr = 0; gr < size; gr++) {
      for (let r = 0; r < size; r++) {
        const c = gradeColor(g, r / n, gr / n, b / n);
        data[i++] = Math.round(Math.min(1, Math.max(0, c[0])) * 255);
        data[i++] = Math.round(Math.min(1, Math.max(0, c[1])) * 255);
        data[i++] = Math.round(Math.min(1, Math.max(0, c[2])) * 255);
        data[i++] = 255;
      }
    }
  }
  return data;
}
