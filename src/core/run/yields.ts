/**
 * @module core/run/yields
 * Tables behind the M1 activity stubs (docs/03 §1.2–1.3, docs/04 §3–§7).
 * Only the per-session factors live here; root speed, toxicity and
 * `cultivation_gain` modifiers apply inside the `cultivation` effect.
 */
import type { Grade, MoonPhase, RootState, TimeSlot, Weather } from '../schema/index.ts';

/** Qi Gathering progress before multipliers (docs/04 §4.1). */
export const QI_GATHERING_BASE: Readonly<Record<Grade, number>> = { S: 60, A: 48, B: 38, C: 28, F: 8 };

/** Cultivation × by moon phase (docs/03 §1.2). Day 30's new moon is never cultivated. */
export const MOON_CULTIVATION: Readonly<Record<MoonPhase, number>> = {
  new: 0.85,
  waxing_crescent: 1,
  first_quarter: 1,
  waxing_gibbous: 1.15,
  full: 1.3,
  waning_gibbous: 1.15,
  last_quarter: 1,
  waning_crescent: 1,
};

/** "First breath of the day" (docs/03 §1.3). */
export const DAWN_CULTIVATION = 1.1;

export function weatherCultivation(weather: Weather, root: RootState): number {
  if (weather === 'mist') return 1.1;
  if (weather === 'thunderstorm' && (root.elements.includes('wood') || root.elements.includes('lightning'))) return 1.2;
  return 1;
}

export function slotCultivation(slot: TimeSlot): number {
  return slot === 'dawn' ? DAWN_CULTIVATION : 1;
}

/**
 * Qi Gathering Pill (item.pill_qi_gathering sets this flag): the next Qi
 * Gathering session yields ×1.4, then the flag clears. M4 replaces flags with
 * timed buffs.
 */
export const QI_PILL = { flag: 'flag.qi_pill_active', mult: 1.4 } as const;

/** Grade order, worst first, for "best grade" bookkeeping. */
export const GRADE_ORDER: readonly Grade[] = ['F', 'C', 'B', 'A', 'S'];

/**
 * M1 auto-resolve stand-in for the minigame sims (M4): a score drawn from the
 * session seed, slightly harder per tier. At tier 1: F ≈ 17%, C ≈ 33%, B 25%,
 * A ≈ 17%, S ≈ 8% with the MVP thresholds.
 */
export const STUB_SCORE = { floor: 0.4, spread: 0.6, perTier: 0.03 } as const;

/** Chance that an F in a stubbed Qi Gathering session was a greedy catastrophe (docs/04 §4.1). */
export const STUB_CATASTROPHE_CHANCE = 0.25;

/** Chance that a chore with `risk` effects goes wrong (ChoreDef.risk, M5 tunes per chore). */
export const CHORE_RISK_CHANCE = 0.1;

/** Failed breakthrough: progress −20% of the threshold (docs/04 §7). */
export const BREAKTHROUGH_FAIL_PROGRESS_LOSS = 0.2;
/** Grade-C breakthrough: "a rushed foundation", purity −10; grade S: purity +2. */
export const BREAKTHROUGH_PURITY = { rushed: 10, perfect: 2, crumblingBelow: 30 } as const;
