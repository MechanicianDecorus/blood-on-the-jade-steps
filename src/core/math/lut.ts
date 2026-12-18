/**
 * @module core/math/lut
 * The 256-entry integer sine table (docs/01 §3.3, docs/04 §3.1). Every wave,
 * pulse and curve in core reads this table instead of `Math.sin`/`Math.cos`,
 * which are not guaranteed bit-identical across JS engines (risk R2, docs/08).
 *
 * Units: a full turn is 256 steps; amplitude is Q12 (`SIN_ONE` = 4096 = 1.0).
 * The quarter wave below is `round(4096 · sin(π·i/128))` for i = 0..64, the
 * rest of the turn follows by symmetry. `tests/core/math/lut.test.ts` pins it
 * against Math.sin (tests may use transcendental Math; core may not).
 *
 * `sinTurn(num, den)` samples a fraction num/den of a turn with linear
 * interpolation between table steps, in pure integer arithmetic (every
 * intermediate stays far below 2^53, so the result is exact and portable).
 */

/** Q12 one: the table's amplitude. */
export const SIN_ONE = 4096;
/** Table steps per full turn. */
export const LUT_STEPS = 256;

const QUARTER: readonly number[] = [
  0, 101, 201, 301, 401, 501, 601, 700, 799, 897, 995, 1092, 1189, 1285, 1380, 1474, 1567, 1660, 1751, 1842, 1931, 2019,
  2106, 2191, 2276, 2359, 2440, 2520, 2598, 2675, 2751, 2824, 2896, 2967, 3035, 3102, 3166, 3229, 3290, 3349, 3406, 3461,
  3513, 3564, 3612, 3659, 3703, 3745, 3784, 3822, 3857, 3889, 3920, 3948, 3973, 3996, 4017, 4036, 4052, 4065, 4076, 4085,
  4091, 4095, 4096,
];

function buildTable(): readonly number[] {
  const out: number[] = [];
  for (let i = 0; i < LUT_STEPS; i++) {
    const q = i & 63;
    const quadrant = i >> 6;
    const v =
      quadrant === 0 ? QUARTER[q] : quadrant === 1 ? QUARTER[64 - q] : quadrant === 2 ? -(QUARTER[q] ?? 0) : -(QUARTER[64 - q] ?? 0);
    out.push((v ?? 0) | 0); // `| 0` folds −0 (from −QUARTER[0]) into 0
  }
  return out;
}

/** sin(2π·i/256) in Q12, i = 0..255. */
export const SIN_LUT: readonly number[] = buildTable();

/** Integer sine of a table phase (any integer; wraps every 256). Q12. */
export function isin(phase: number): number {
  return SIN_LUT[((phase % LUT_STEPS) + LUT_STEPS) % LUT_STEPS] ?? 0;
}

/** Integer cosine of a table phase. Q12. */
export function icos(phase: number): number {
  return isin(phase + LUT_STEPS / 4);
}

/**
 * sin(2π · num/den) in Q12 with linear interpolation between table steps.
 * `num` and `den` are integers, den > 0 (e.g. ticks into a pulse / its period).
 */
export function sinTurn(num: number, den: number): number {
  const scaled = num * LUT_STEPS;
  const step = Math.floor(scaled / den);
  const rem = scaled - step * den;
  const a = isin(step);
  const b = isin(step + 1);
  return a + Math.round(((b - a) * rem) / den);
}

/** cos(2π · num/den) in Q12 (see sinTurn). */
export function cosTurn(num: number, den: number): number {
  return sinTurn(num * 4 + den, den * 4);
}
