/**
 * @module core/schema/primitives
 * Shared vocabulary for every system: namespaced IDs, closed enums (const tuples
 * plus derived unions) and small value types. Types and literal tuples only.
 * Spec: docs/07-data-schemas.md §2 (this file is mirrored there verbatim).
 */

// ── Namespaced string IDs ────────────────────────────────────────────────────
// Convention: `<namespace>.<snake_case_name>`. Template-literal types keep data
// files cast-free while still rejecting an ID from the wrong namespace.
export type OriginId = `origin.${string}`;
export type SpiritRootId = `root.${string}`;
export type TraitId = `trait.${string}`;
export type FateTagId = `fate.${string}`;
export type EchoId = `echo.${string}`;
export type KnowledgeId = `know.${string}`;
export type ItemId = `item.${string}`;
export type ItemInstanceId = `ii.${number}`;
export type RecipeId = `recipe.${string}`;
export type ManualId = `manual.${string}`;
export type TechniqueId = `tech.${string}`;
export type IntentId = `intent.${string}`;
export type EnemyId = `enemy.${string}`;
export type EncounterId = `enc.${string}`;
export type ArenaId = `arena.${string}`;
export type NpcId = `npc.${string}`;
export type ZoneId = `zone.${string}`;
export type InteractableId = `obj.${string}`;
export type DialogueId = `dlg.${string}`;
export type QuestId = `quest.${string}`;
export type ClueId = `clue.${string}`;
export type QiyuId = `qiyu.${string}`;
export type FlagId = `flag.${string}`;
export type ExpeditionId = `exp.${string}`;
export type ChoreId = `chore.${string}`;
export type SpriteId = `sprite.${string}`;
export type CombatantId = `c.${string}`;

// ── Closed enums ─────────────────────────────────────────────────────────────
export const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'] as const;
export type Element = (typeof ELEMENTS)[number];

/** Mutated elements. Each has a Wu Xing parent (see core/wuxing.ts). */
export const VARIANT_ELEMENTS = ['lightning', 'ice', 'venom'] as const;
export type VariantElement = (typeof VARIANT_ELEMENTS)[number];

export type AnyElement = Element | VariantElement;
/** Element tag on techniques/weapons/intents. 'none' = raw force, ignores Wu Xing. */
export type ElementTag = AnyElement | 'none';

export const TIME_SLOTS = ['dawn', 'morning', 'afternoon', 'night'] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

export const WEATHERS = ['clear', 'overcast', 'mist', 'drizzle', 'thunderstorm'] as const;
export type Weather = (typeof WEATHERS)[number];

export const MOON_PHASES = [
  'new',
  'waxing_crescent',
  'first_quarter',
  'waxing_gibbous',
  'full',
  'waning_gibbous',
  'last_quarter',
  'waning_crescent',
] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];

export const ATTRIBUTES = ['constitution', 'agility', 'spirit', 'comprehension', 'willpower'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];

export const SKILLS = [
  'alchemy',
  'scripture_insight',
  'martial_insight',
  'social_perception',
  'talismancy',
  'subterfuge',
] as const;
export type Skill = (typeof SKILLS)[number];

export const DERIVED_STATS = [
  'max_hp',
  'max_qi',
  'max_posture',
  'speed',
  'attack',
  'defense',
  'qi_attack',
  'qi_defense',
] as const;
export type DerivedStat = (typeof DERIVED_STATS)[number];

export const STANCES = ['sword', 'guard', 'evade', 'disrupt'] as const;
export type Stance = (typeof STANCES)[number];

/** 'strike' is the untelegraphed basic attack; the other four are counterable telegraphs. */
export const INTENT_CLASSES = ['heavy', 'feint', 'qi', 'chant', 'strike'] as const;
export type IntentClass = (typeof INTENT_CLASSES)[number];
export const TELEGRAPHED_INTENT_CLASSES = ['heavy', 'feint', 'qi', 'chant'] as const;
export type TelegraphedIntentClass = (typeof TELEGRAPHED_INTENT_CLASSES)[number];

export const COUNTER_OUTCOMES = ['counter', 'mitigate', 'neutral', 'exposed'] as const;
export type CounterOutcome = (typeof COUNTER_OUTCOMES)[number];

export const STATUS_IDS = [
  'bleed',
  'poison',
  'burn',
  'chill',
  'shock',
  'stagger',
  'sealed',
  'guarded',
  'focused',
  'slowed',
] as const;
export type StatusId = (typeof STATUS_IDS)[number];

export const QUALITY_TIERS = ['cracked', 'mortal', 'low_spirit', 'mid_spirit', 'peak_spirit'] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export const WEAPON_KINDS = ['sword', 'sabre', 'dagger', 'staff'] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

export const MINIGAME_KINDS = [
  'qi_gathering',
  'body_tempering',
  'pill_refining',
  'meridian_circulation',
  'scripture_study',
] as const;
export type MinigameKind = (typeof MINIGAME_KINDS)[number];
/** The bespoke Qiyu trial is deliberately NOT one of the five daily minigames. */
export type TrialKind = 'inheritance_trial';

export const GRADES = ['F', 'C', 'B', 'A', 'S'] as const;
export type Grade = (typeof GRADES)[number];

export const SETBACK_KINDS = [
  'qi_deviation',
  'meridian_damage',
  'pill_toxicity',
  'impure_foundation',
  'heart_demon',
  'injury',
] as const;
export type SetbackKind = (typeof SETBACK_KINDS)[number];

export const ARM_MERIDIANS = [
  'lung',
  'large_intestine',
  'heart',
  'small_intestine',
  'pericardium',
  'triple_burner',
] as const;
export const LEG_MERIDIANS = ['stomach', 'spleen', 'bladder', 'kidney', 'gallbladder', 'liver'] as const;
export const MERIDIANS = [...ARM_MERIDIANS, ...LEG_MERIDIANS] as const;
export type Meridian = (typeof MERIDIANS)[number];

export const MERIDIAN_CONDITIONS = ['open', 'strained', 'blocked', 'fractured'] as const;
export type MeridianCondition = (typeof MERIDIAN_CONDITIONS)[number];

export const FACTIONS = [
  'stewardry',
  'martial_hall',
  'pill_pavilion',
  'scripture_pavilion',
  'gutter_lantern',
] as const;
export type Faction = (typeof FACTIONS)[number];

export const SCRUTINY_DOMAINS = ['alchemical', 'scriptural', 'martial', 'social', 'talismanic'] as const;
export type ScrutinyDomain = (typeof SCRUTINY_DOMAINS)[number];

export const SCRUTINY_OUTCOMES = ['revealed', 'suspicion', 'deceived'] as const;
export type ScrutinyOutcome = (typeof SCRUTINY_OUTCOMES)[number];

export const HIDDEN_FLAW_KINDS = [
  'heavy_metal',
  'rotten_binder',
  'fire_poison',
  'adulterant',
  'inverted_meridian',
  'missing_verse',
  'tampered_line',
  'poison_needle',
  'weakened_blade',
  'cursed_seal',
  'forged_seal',
  'falsified_entry',
] as const;
export type HiddenFlawKind = (typeof HIDDEN_FLAW_KINDS)[number];

export const ROOT_GRADES = ['single', 'dual', 'tri', 'mottled', 'variant'] as const;
export type RootGrade = (typeof ROOT_GRADES)[number];

export const REALMS = ['mortal', 'qi_condensation', 'foundation_establishment'] as const;
export type Realm = (typeof REALMS)[number];

/** Slot-consuming endeavours. Free-roam actions never appear here. */
export const SLOT_ACTIVITIES = [
  'cultivate',
  'refine_pill',
  'study_scripture',
  'sect_chore',
  'expedition',
  'formal_spar',
  'rest',
  'treatment',
  'stakeout',
] as const;
export type SlotActivity = (typeof SLOT_ACTIVITIES)[number];

/**
 * Hidden marks a life leaves for the Wheel to read at its end (core/samsara/triggers.ts):
 * what happened, never shown during the run (docs/06 §8.4).
 */
export const DEEDS = ['toxic_death', 'storm_breakthrough', 'cinnabar', 'azure_errata', 'ambush_death'] as const;
export type Deed = (typeof DEEDS)[number];

export const RUN_END_KINDS = [
  'promoted',
  'missed_cutoff',
  'killed',
  'crippled',
  'expelled',
  'abandoned',
] as const;
export type RunEndKind = (typeof RUN_END_KINDS)[number];

export const FACINGS = ['n', 'e', 's', 'w'] as const;
export type Facing = (typeof FACINGS)[number];

/** Independent seeded PRNG streams persisted in RunSaveState.rng. */
export const RNG_STREAMS = [
  'world',
  'weather',
  'rivals',
  'combat',
  'loot',
  'minigame',
  'scrutiny',
  'npc',
] as const;
export type RngStream = (typeof RNG_STREAMS)[number];

// ── Small value types ────────────────────────────────────────────────────────
export interface TilePos {
  readonly x: number;
  readonly y: number;
}
/** 0-based global slot index, 0..TOTAL_SLOTS-1. day = floor(i / 4) + 1. */
export type SlotIndex = number;
/** 1-based campaign day, 1..CAMPAIGN_DAYS. */
export type Day = number;
/** Fixed-timestep tick for real-time sims: TICKS_PER_SECOND ticks = 1 s. */
export type Tick = number;
/** Inclusive integer range [min, max]. */
export type IntRange = readonly [min: number, max: number];
/** Real number in [0, 1]. */
export type Ratio = number;
/** xoshiro128** state: four uint32 words. Never all zero. */
export type RngState = readonly [number, number, number, number];
