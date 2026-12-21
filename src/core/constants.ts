/**
 * @module core/constants
 * Campaign-wide numbers referenced across docs and systems. Changing one here
 * is a design change: update the doc that cites it (grep the constant name).
 */

// ── Calendar (docs/03 §1) ────────────────────────────────────────────────────
export const CAMPAIGN_DAYS = 30;
export const SLOTS_PER_DAY = 4;
export const TOTAL_SLOTS = CAMPAIGN_DAYS * SLOTS_PER_DAY; // 120
/** Day 30 is consumed by the Inner Sect Assessment (docs/06 §7). */
export const ASSESSMENT_DAY = CAMPAIGN_DAYS;
/** Slots the player can commit: Days 1–29. */
export const PLAYABLE_SLOTS = (ASSESSMENT_DAY - 1) * SLOTS_PER_DAY; // 116
export const ASSESSMENT_FIRST_SLOT = PLAYABLE_SLOTS; // index 116 = Day 30 Dawn

// ── Real-time sims (docs/04 §3) ──────────────────────────────────────────────
export const TICKS_PER_SECOND = 60;

// ── Afflictions (docs/04 §6) ─────────────────────────────────────────────────
export const QI_DEVIATION_FATAL = 4;
export const HEART_DEMON_MAX = 5;
export const HEART_DEMON_PHANTOM_THRESHOLD = 3;
export const TOXICITY_MAX = 100;
export const INJURY_MAX = 3;

// ── Combat (docs/05 §3) ──────────────────────────────────────────────────────
/**
 * Timeline delay = round(TIMELINE_BASE × delayMult / speed). At speed 20 a turn
 * is 500 ticks, so hasten/delay effects of 100–150 ticks shift roughly a quarter turn.
 */
export const TIMELINE_BASE = 10_000;
export const FORMATION_SLOTS = { allies: 4, enemies: 6 } as const;
export const FREE_STANCE_SHIFTS_PER_TURN = 1;
export const EXTRA_SHIFT_QI_COST = 8;

// ── Character creation (docs/06 §2) ──────────────────────────────────────────
export const ATTRIBUTE_BASE = 8;
export const ATTRIBUTE_POINTS = 10;
export const ATTRIBUTE_CREATION_MAX = 14;
export const ATTRIBUTE_MAX = 20;
export const TRAIT_POINTS = 3;
export const SKILL_MAX = 100;

// ── Assessment & Samsara (docs/06 §7–8) ──────────────────────────────────────
export const INNER_SECT_SEATS = 3;
export const ASSESSMENT_MIN_LAYER = 4;
export const ECHO_CARRY_SLOTS = 3;
export const META_HISTORY_CAP = 50;

// ── Persistence (docs/01 §5) ─────────────────────────────────────────────────
export const RUN_SCHEMA_VERSION = 5;
export const META_SCHEMA_VERSION = 1;
export const STORAGE_KEYS = {
  run: 'bojs.run.v1',
  meta: 'bojs.meta.v1',
  settings: 'bojs.settings.v1',
} as const;
