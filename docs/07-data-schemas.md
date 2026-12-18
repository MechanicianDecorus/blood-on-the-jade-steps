# 07 — Data Schemas & Registries

> The typed contract every system shares. **Each code block below is a verbatim mirror of a source file**
> (`<!-- mirror: path -->`). `npm run docs:sync` regenerates them, and `tests/docs/doc-mirrors.test.ts`
> fails if any block drifts or if a schema file is left out. Read the prose for intent and the code for
> truth. When they disagree, the code wins and the prose is a bug.

## 1. Conventions

| Convention | Rule |
|------------|------|
| **IDs** | namespaced template-literal strings: `item.pill_qi_gathering`, `npc.lan_qiuye`, `tech.rising_cut`. The type system rejects an `ItemId` where an `NpcId` is expected. `ItemInstanceId` is `ii.<n>`, `CombatantId` is `c.<…>`. |
| **Enumerations** | `as const` tuples + derived union types (`STANCES` → `Stance`). Tuples are iterable for tests and UI; no TS `enum` (`erasableSyntaxOnly`). |
| **Definitions vs state** | `*Def` types are immutable content (`readonly` everywhere). `*State` types are run state, mutable only *inside* the reducer, which copies on write. |
| **Discriminants** | content unions use `kind`; commands and events use `type`; battle sub-commands use `kind`. Every `switch` ends in `assertNever`. |
| **Units** | `Tick` = 1/60 s (minigames) or timeline ticks (combat; docs/05 §2). `Ratio` = 0..1. HP, Qi, merit and stones are integers. Heat is 0..1000. |
| **Content DSL** | `Modifier` (stat math: `(base + Σadd) × Πmul`), `Condition` (pure predicate), `Effect` (the **only** way content mutates a run). |
| **Presentation keys** | the sim refers to art and audio only through opaque keys (`SpriteId`, `ArenaId`, prop strings), resolved by the engine's `AssetManifest` (§13). |
| **Registries** | `Registry<Id, T>` (§12) is built once with `createRegistry`. It throws on duplicate ids at build time and descriptively on unknown ids at lookup. |

### 1.1 Schema map

| File | Section | Defines | Primary spec |
|------|---------|---------|--------------|
| `primitives.ts` | §2 | ids, const tuples, value types | all |
| `rules.ts` | §3 | Modifier, Condition, Effect | docs/01 §3.1 |
| `items.ts` | §4 | ItemDef union, HiddenFlaw, provenance, appraisal, PerceivedItem | docs/06 §4 |
| `combat.ts` | §5 | stances, matrix, techniques, manuals, intents, enemies, encounters, BattleState | docs/05 |
| `character.ts` | §6 | roots, origins, traits, fate tags, CharacterState, loadouts | docs/06 §2 |
| `cultivation.ts` | §7 | realm layers, minigame params/defs/results, recipes, setbacks | docs/04 |
| `world.ts` | §8 | calendar, zones, NPCs, schedules, merchants, rivals, expeditions, chores, Qiyu | docs/03, docs/04 §8 |
| `narrative.ts` | §9 | checks, dialogue, quests, factions, knowledge, echoes, Assessment | docs/06 |
| `state.ts` | §10 | RunSaveState, ReincarnationMetaState, CreationChoices | docs/01 §5, docs/06 §8 |
| `commands.ts` | §11 | GameCommand, DomainEvent, BattleEvent | docs/01 §4 |
| `content.ts` + `index.ts` | §12 | Registry, ContentDB, barrel | docs/01 §3.1 |
| `engine/assets/schema.ts` | §13 | AssetManifest (presentation only) | docs/02 §8 |
| `src/data/*` | §14 | registries (M0 tables, M2 zones, M3 combat content) + typed samples | this doc |

## 2. Primitives

These are the vocabulary of the game. When you add a value to a tuple (a new status or weather, say),
the compiler shows every `Record<…>` and `switch` that must handle it.

<!-- mirror: src/core/schema/primitives.ts -->
```ts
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
```

## 3. The Content DSL: Modifiers, Conditions, Effects

- **Modifiers** are collected from every active source: root, traits, fate tags, stance, passives, relics,
  setback stages and faction ranks. They are filtered by `when` and folded per target as
  `(base + Σadd) × Πmul`. Order-independent by construction.
- **Conditions** are pure predicates over `(run, content)`. They gate dialogue choices, schedules,
  interactables, quest transitions and AI.
- **Effects** are the single mutation path (`core/rules/effects.ts`). Notable variants:
  - `give_item` carries a `source` (provenance) and optional `flaws`.
  - `merit` carries `falsified` (the ledger truth).
  - `setback` and `cure` are the only affliction paths.
  - `learn_manual` carries `corrupted`.
  - `start_battle` nests a battle.
  - `end_run` is terminal.

<!-- mirror: src/core/schema/rules.ts -->
```ts
/**
 * @module core/schema/rules
 * The content DSL shared by every registry: Modifiers (stat math), Conditions
 * (pure predicates over run state) and Effects (the ONLY way content mutates a run).
 * Spec: docs/07-data-schemas.md §3.
 */
import type { HiddenFlaw, PillRefinement, ProvenanceSource } from './items.ts';
import type { RivalAction } from './world.ts';
import type {
  AnyElement,
  Attribute,
  ClueId,
  Day,
  DerivedStat,
  EchoId,
  EncounterId,
  Faction,
  FateTagId,
  FlagId,
  HiddenFlawKind,
  ItemId,
  ItemInstanceId,
  KnowledgeId,
  ManualId,
  Meridian,
  MinigameKind,
  MoonPhase,
  NpcId,
  OriginId,
  QuestId,
  RootGrade,
  RunEndKind,
  ScrutinyDomain,
  SetbackKind,
  Skill,
  Stance,
  TimeSlot,
  TraitId,
  Weather,
  ZoneId,
} from './primitives.ts';

// ── Modifiers ────────────────────────────────────────────────────────────────
export const MINIGAME_PARAMS = [
  'timing_window',
  'greed_tolerance',
  'heat_stability',
  'vessel_capacity',
  'hint_count',
  'yield',
] as const;
export type MinigameParam = (typeof MINIGAME_PARAMS)[number];

export type ModifierTarget =
  | { readonly kind: 'attribute'; readonly attribute: Attribute }
  | { readonly kind: 'skill'; readonly skill: Skill }
  | { readonly kind: 'derived'; readonly stat: DerivedStat }
  | { readonly kind: 'scrutiny'; readonly domain: ScrutinyDomain }
  | { readonly kind: 'element_power'; readonly element: AnyElement }
  | { readonly kind: 'stance_power'; readonly stance: Stance }
  | { readonly kind: 'counter_power'; readonly stance: Stance }
  | { readonly kind: 'minigame'; readonly minigame: MinigameKind; readonly param: MinigameParam }
  | { readonly kind: 'setback_gain'; readonly setback: SetbackKind }
  | { readonly kind: 'cultivation_gain' }
  | { readonly kind: 'merit_gain' }
  | { readonly kind: 'standing_gain'; readonly faction: Faction }
  | { readonly kind: 'price'; readonly market: 'hall' | 'black_market' };

/**
 * Stacking rule (core/rules/modifiers.ts): result = (base + Σ add) × Π mul.
 * Collection order is irrelevant; evaluation is deterministic.
 */
export interface Modifier {
  readonly target: ModifierTarget;
  readonly op: 'add' | 'mul';
  readonly value: number;
  /** Optional gate, evaluated against the run state at collection time. */
  readonly when?: Condition;
}

// ── Conditions ───────────────────────────────────────────────────────────────
export type Condition =
  | { readonly kind: 'all'; readonly of: readonly Condition[] }
  | { readonly kind: 'any'; readonly of: readonly Condition[] }
  | { readonly kind: 'not'; readonly cond: Condition }
  | { readonly kind: 'flag'; readonly flag: FlagId }
  | { readonly kind: 'day_between'; readonly min: Day; readonly max: Day }
  | { readonly kind: 'time_slot'; readonly slots: readonly TimeSlot[] }
  | { readonly kind: 'weather'; readonly weathers: readonly Weather[] }
  | { readonly kind: 'moon'; readonly phases: readonly MoonPhase[] }
  | { readonly kind: 'in_zone'; readonly zone: ZoneId }
  | { readonly kind: 'attribute_at_least'; readonly attribute: Attribute; readonly value: number }
  | { readonly kind: 'skill_at_least'; readonly skill: Skill; readonly value: number }
  | { readonly kind: 'layer_at_least'; readonly layer: number }
  | { readonly kind: 'has_item'; readonly item: ItemId; readonly qty?: number }
  | { readonly kind: 'origin'; readonly origin: OriginId }
  | { readonly kind: 'root_grade'; readonly grade: RootGrade }
  | { readonly kind: 'trait'; readonly trait: TraitId }
  | { readonly kind: 'fate'; readonly tag: FateTagId }
  | { readonly kind: 'knows'; readonly knowledge: KnowledgeId }
  | { readonly kind: 'clue_known'; readonly clue: ClueId }
  | { readonly kind: 'quest_stage'; readonly quest: QuestId; readonly stage: string }
  | { readonly kind: 'standing_at_least'; readonly faction: Faction; readonly value: number }
  | { readonly kind: 'attitude_at_least'; readonly npc: NpcId; readonly value: number }
  | { readonly kind: 'favor_at_least'; readonly npc: NpcId; readonly value: number }
  | { readonly kind: 'spirit_stones_at_least'; readonly amount: number }
  | { readonly kind: 'merit_at_least'; readonly amount: number }
  | { readonly kind: 'affliction_at_least'; readonly setback: SetbackKind; readonly value: number }
  | { readonly kind: 'rival_exposed'; readonly rival: NpcId }
  /** The rival's last simulated action (rival whereabouts follow what they did, docs/03 §6). */
  | { readonly kind: 'rival_action'; readonly rival: NpcId; readonly actions: readonly RivalAction[] }
  | { readonly kind: 'echo_carried'; readonly echo: EchoId };

// ── Effects ──────────────────────────────────────────────────────────────────
export type Effect =
  | { readonly kind: 'set_flag'; readonly flag: FlagId }
  | { readonly kind: 'clear_flag'; readonly flag: FlagId }
  | {
      readonly kind: 'give_item';
      readonly item: ItemId;
      readonly qty: number;
      readonly source: ProvenanceSource;
      readonly flaws?: readonly HiddenFlaw[];
      /** A refined pill's quality, potency and dose (Pill Refining, docs/04 §4.3). */
      readonly refined?: PillRefinement;
    }
  | { readonly kind: 'take_item'; readonly item: ItemId; readonly qty: number }
  /** Consume from one specific instance (the herbs a cauldron session was given). */
  | { readonly kind: 'take_instance'; readonly instance: ItemInstanceId; readonly qty: number }
  | { readonly kind: 'spirit_stones'; readonly delta: number }
  | { readonly kind: 'merit'; readonly delta: number; readonly reason: string; readonly falsified?: boolean }
  | { readonly kind: 'standing'; readonly faction: Faction; readonly delta: number }
  | { readonly kind: 'attitude'; readonly npc: NpcId; readonly delta: number }
  | { readonly kind: 'favor'; readonly npc: NpcId; readonly delta: number }
  | {
      readonly kind: 'setback';
      readonly setback: SetbackKind;
      readonly amount: number;
      readonly cause: string;
      readonly meridian?: Meridian;
    }
  | { readonly kind: 'cure'; readonly setback: SetbackKind; readonly amount: number; readonly meridian?: Meridian }
  | { readonly kind: 'vitals'; readonly hp?: number; readonly qi?: number }
  | { readonly kind: 'cultivation'; readonly amount: number }
  | { readonly kind: 'tempering'; readonly amount: number }
  | { readonly kind: 'skill_xp'; readonly skill: Skill; readonly amount: number }
  | { readonly kind: 'manual_mastery'; readonly manual: ManualId; readonly amount: number }
  | { readonly kind: 'fate_tag'; readonly tag: FateTagId }
  | { readonly kind: 'learn_knowledge'; readonly knowledge: KnowledgeId }
  | { readonly kind: 'clue'; readonly clue: ClueId }
  | { readonly kind: 'quest_stage'; readonly quest: QuestId; readonly stage: string }
  /** Learn a manual. On a known manual, `corrupted: true` taints it and `false` cleanses it (docs/04 §5.2). */
  | { readonly kind: 'learn_manual'; readonly manual: ManualId; readonly corrupted: boolean }
  /** Lattice cells understood in an unfinished reading (ManualProgress.solvedCells). */
  | { readonly kind: 'manual_cells'; readonly manual: ManualId; readonly cells: readonly number[] }
  /** An appraisal-free reveal: the character saw the flaw for themself (a marked tamper). */
  | { readonly kind: 'reveal_flaw'; readonly item: ItemInstanceId; readonly flaw: HiddenFlawKind }
  /** Leave the current bottleneck: layer +1, progress 0, HP/Qi full (docs/04 §7). */
  | { readonly kind: 'breakthrough' }
  /** Roll on the 'world' stream; on success apply `effects`. */
  | { readonly kind: 'chance'; readonly chance: number; readonly effects: readonly Effect[] }
  | { readonly kind: 'start_battle'; readonly encounter: EncounterId }
  | { readonly kind: 'rival_merit'; readonly rival: NpcId; readonly delta: number }
  | { readonly kind: 'expose_rival'; readonly rival: NpcId }
  | { readonly kind: 'consume_slot'; readonly reason: string }
  | { readonly kind: 'end_run'; readonly reason: RunEndKind; readonly cause: string };
```

## 4. Items, Hidden Flaws & Appraisal

An `ItemInstance` holds the **truth**: its `flaws`, `provenance` and appraisals. The UI only ever sees a
`PerceivedItem` built by `core/scrutiny/perceive.ts`. An `AppraisalRecord` stores both the true
`outcome` and the possibly lying `verdict`.

<!-- mirror: src/core/schema/items.ts -->
```ts
/**
 * @module core/schema/items
 * Item definitions, graded gear, hidden flaws (scrutiny traps), owned instances,
 * and the Perception Firewall view (`PerceivedItem`) that is all the UI may see.
 * Spec: docs/07-data-schemas.md §4.
 */
import type { CombatEffect } from './combat.ts';
import type {
  Element,
  ElementTag,
  FlagId,
  Grade,
  HiddenFlawKind,
  ItemId,
  ItemInstanceId,
  ManualId,
  NpcId,
  QualityTier,
  ScrutinyDomain,
  ScrutinyOutcome,
  SlotIndex,
  SpriteId,
  Stance,
  TechniqueId,
  WeaponKind,
} from './primitives.ts';
import type { Effect, Modifier } from './rules.ts';

export interface QualityTierDef {
  readonly id: QualityTier;
  readonly name: string;
  /** Multiplier on weapon power / relic modifier magnitude. */
  readonly powerMult: number;
  /** Multiplier on base Spirit Stone value. */
  readonly valueMult: number;
  /** UI frame colour key (engine palette), never used by the sim. */
  readonly frame: string;
}

export type ItemKind = 'weapon' | 'relic' | 'pill' | 'talisman' | 'herb' | 'manual' | 'material' | 'key';

interface ItemDefBase {
  readonly id: ItemId;
  readonly name: string;
  readonly tier: QualityTier;
  /** Fair price in Spirit Stones before tier and market multipliers. */
  readonly value: number;
  readonly stackable: boolean;
  readonly description: string;
  readonly sprite?: SpriteId;
  readonly tags: readonly string[];
}

export interface WeaponDef extends ItemDefBase {
  readonly kind: 'weapon';
  readonly weaponKind: WeaponKind;
  readonly power: number;
  readonly postureDamage: number;
  readonly element: ElementTag;
  /** Timeline delay multiplier for the wielder's basic attack (<1 = faster). */
  readonly delayMult: number;
  readonly stanceBonus: Readonly<Partial<Record<Stance, number>>>;
  readonly modifiers: readonly Modifier[];
}

export interface RelicDef extends ItemDefBase {
  readonly kind: 'relic';
  readonly modifiers: readonly Modifier[];
  /** Bound relics (inheritances) cannot be sold, stolen or appraised by others. */
  readonly bound: boolean;
  readonly grantsTechnique?: TechniqueId;
}

export interface PillDef extends ItemDefBase {
  readonly kind: 'pill';
  readonly effects: readonly Effect[];
  /** Toxicity added on ingestion, before trait/root multipliers. */
  readonly toxicity: number;
  /** Foundation Purity lost on ingestion. */
  readonly purityCost: number;
  readonly combatEffects?: readonly CombatEffect[];
}

export interface TalismanDef extends ItemDefBase {
  readonly kind: 'talisman';
  /** The technique cast when the talisman is burned (single use). */
  readonly technique: TechniqueId;
}

export interface HerbDef extends ItemDefBase {
  readonly kind: 'herb';
  readonly element: Element;
  readonly potency: number;
}

export interface ManualItemDef extends ItemDefBase {
  readonly kind: 'manual';
  readonly manual: ManualId;
}

export interface MaterialDef extends ItemDefBase {
  readonly kind: 'material';
  /** Merit paid by the Contribution Hall when turned in (0 = not accepted). */
  readonly meritValue: number;
}

export interface KeyItemDef extends ItemDefBase {
  readonly kind: 'key';
  readonly flag?: FlagId;
}

export type ItemDef =
  | WeaponDef
  | RelicDef
  | PillDef
  | TalismanDef
  | HerbDef
  | ManualItemDef
  | MaterialDef
  | KeyItemDef;

// ── Scrutiny traps ───────────────────────────────────────────────────────────
export interface HiddenFlaw {
  readonly kind: HiddenFlawKind;
  readonly domain: ScrutinyDomain;
  /** Difficulty class 0..100 a scrutiny check must meet to reveal it. */
  readonly concealment: number;
  readonly severity: 1 | 2 | 3;
  /** Applied when the flawed thing is used/ingested/studied/fought with. */
  readonly consequences: readonly Effect[];
  /** Shown on 'revealed'. */
  readonly tell: string;
  /** Shown on 'suspicion' — vague, never names the flaw. */
  readonly suspicion: string;
}

export type ProvenanceSource =
  | 'origin'
  | 'hall'
  | 'black_market'
  | 'loot'
  | 'gift'
  | 'crafted'
  | 'stolen'
  | 'qiyu'
  | 'quest';

export interface Provenance {
  readonly source: ProvenanceSource;
  readonly from?: NpcId;
  readonly slot: SlotIndex;
}

export type AppraisalVerdict = 'genuine' | 'suspicious' | 'flawed';

export interface AppraisalRecord {
  readonly by: 'self' | NpcId;
  readonly slot: SlotIndex;
  /** True outcome of the check — sim-side only, never sent to UI. */
  readonly outcome: ScrutinyOutcome;
  /** What the player was told. A bribed appraiser may lie. */
  readonly verdict: AppraisalVerdict;
  /** Flaws whose tells the player was shown. */
  readonly revealed: readonly HiddenFlawKind[];
  /** Flaws the player was told to be wary of (their suspicion lines), never named. */
  readonly suspected: readonly HiddenFlawKind[];
}

/** What the cauldron made of a refined pill (docs/04 §4.3). */
export interface PillRefinement {
  readonly quality: QualityTier;
  readonly grade: Grade;
  /** Multiplier on the pill's effects (quality; a rotten binder halves it: hidden truth). */
  readonly potency: number;
  /** Multiplier on the pill's toxicity per dose. */
  readonly toxicity: number;
}

/** An owned or stocked item. `flaws` is ground truth and must not reach the UI. */
export interface ItemInstance {
  id: ItemInstanceId;
  def: ItemId;
  qty: number;
  flaws: HiddenFlaw[];
  provenance: Provenance;
  appraisals: AppraisalRecord[];
  bound: boolean;
  /** Crafted pills only. */
  refined?: PillRefinement;
}

/** Perception Firewall: the only item shape UI selectors may return. */
export interface PerceivedItem {
  readonly id: ItemInstanceId;
  readonly def: ItemId;
  readonly name: string;
  readonly tier: QualityTier;
  readonly qty: number;
  readonly verdict: 'unexamined' | 'appears_genuine' | 'suspicious' | 'flawed';
  readonly knownTells: readonly string[];
  readonly suspicions: readonly string[];
}
```

## 5. Combat

N-vs-M from day one (`EncounterDef.allies`, formation `slot`s, `controller`). `DeclaredIntent` separates
`intent` (truth) from `shown` (what is perceived; it differs only under Heart Demon phantoms).
`CounterMatrix` must be total, which is tested.

<!-- mirror: src/core/schema/combat.ts -->
```ts
/**
 * @module core/schema/combat
 * Party-ready turn-based combat: stances, the counter matrix, techniques,
 * manuals, enemy intents (telegraphs), encounters and runtime battle state.
 * MVP content is solo; every structure is N-vs-M. Spec: docs/05 + docs/07 §5.
 */
import type { StanceLoadout } from './character.ts';
import type { AfflictionCombatRule } from './cultivation.ts';
import type { HiddenFlaw } from './items.ts';
import type {
  ArenaId,
  CombatantId,
  CounterOutcome,
  ElementTag,
  EncounterId,
  EnemyId,
  IntentClass,
  IntentId,
  IntRange,
  ItemId,
  ItemInstanceId,
  ManualId,
  NpcId,
  QualityTier,
  Ratio,
  RootGrade,
  SpriteId,
  Stance,
  StatusId,
  TechniqueId,
  WeaponKind,
} from './primitives.ts';
import type { Effect, Modifier } from './rules.ts';

// ── Stances & counter matrix ─────────────────────────────────────────────────
export interface CounterOutcomeDef {
  readonly id: CounterOutcome;
  readonly label: string;
  readonly damageTakenMult: number;
  readonly postureTakenMult: number;
  /** Only 'counter' fires the stance's Counter-Art (or base counter). */
  readonly triggersCounterArt: boolean;
}

/** intent class × defender stance → outcome. Must be total (tested). */
export type CounterMatrix = Readonly<Record<IntentClass, Readonly<Record<Stance, CounterOutcome>>>>;

export interface StanceDef {
  readonly id: Stance;
  readonly name: string;
  readonly hanzi: string;
  readonly summary: string;
  /** Fired on 'counter' when no Counter-Art is slotted in this stance. */
  readonly baseCounter: readonly CombatEffect[];
  /** Always-on while the stance is held. */
  readonly modifiers: readonly Modifier[];
}

// ── Effects inside battle ────────────────────────────────────────────────────
export type CombatEffect =
  | {
      readonly kind: 'damage';
      readonly power: number;
      readonly element: ElementTag;
      readonly scaling: 'attack' | 'qi_attack';
      readonly pierceGuard?: boolean;
    }
  | { readonly kind: 'posture_damage'; readonly amount: number }
  | { readonly kind: 'heal'; readonly amount: number }
  | { readonly kind: 'restore_qi'; readonly amount: number }
  | { readonly kind: 'apply_status'; readonly status: StatusId; readonly turns: number; readonly chance: Ratio }
  | { readonly kind: 'cleanse'; readonly statuses: readonly StatusId[] }
  | { readonly kind: 'interrupt' }
  | { readonly kind: 'reflect_qi'; readonly ratio: Ratio }
  | { readonly kind: 'delay'; readonly ticks: number }
  | { readonly kind: 'hasten'; readonly ticks: number }
  | { readonly kind: 'self_damage'; readonly ratioMaxHp: Ratio }
  | { readonly kind: 'force_stance'; readonly stance: Stance };

export type TargetRule =
  | 'self'
  | 'single_enemy'
  | 'all_enemies'
  | 'front_row_enemies'
  | 'single_ally'
  | 'all_allies';

export type TechniqueRole = 'active' | 'counter_art' | 'passive';

export type TechniqueTag =
  | 'interrupt'
  | 'multi_hit'
  | 'ranged'
  | 'pierce_guard'
  | 'forbidden'
  | 'talisman'
  | 'heal'
  | 'buff'
  | 'debuff';

export interface TechniqueDef {
  readonly id: TechniqueId;
  readonly name: string;
  /** null for talisman casts and innate arts. */
  readonly manual: ManualId | null;
  readonly role: TechniqueRole;
  /** Stances this technique may be slotted into. */
  readonly stances: readonly Stance[];
  readonly element: ElementTag;
  readonly qiCost: number;
  readonly target: TargetRule;
  readonly effects: readonly CombatEffect[];
  /** Timeline delay multiplier for the user's next turn (1 = normal). */
  readonly delayMult: number;
  readonly tags: readonly TechniqueTag[];
  /** Counter-Arts: intent classes this art answers (upgrades 'mitigate' → 'counter'). */
  readonly answers?: readonly IntentClass[];
  /** Passives: modifiers active while slotted. */
  readonly modifiers?: readonly Modifier[];
  /** Applied instead of `effects` on a backlash roll when learned from a tampered manual. */
  readonly corruption?: { readonly backlashChance: Ratio; readonly effects: readonly CombatEffect[] };
  readonly description: string;
}

export interface ScripturePuzzleSpec {
  /** Grid edge length of the deduction puzzle. */
  readonly size: 4 | 5 | 6;
  /** Pre-filled cells (more = easier). */
  readonly givens: number;
  readonly glyphs: 'wuxing' | 'bagua';
  /** Mastery gained on a grade-B solve; scaled by grade. */
  readonly masteryPerSolve: number;
}

export interface ManualDef {
  readonly id: ManualId;
  readonly name: string;
  readonly tier: QualityTier;
  readonly element: ElementTag;
  readonly source: 'sect_hall' | 'black_market' | 'origin' | 'loot' | 'inheritance' | 'quest';
  /** Techniques unlocked at mastery thresholds (0..100). */
  readonly unlocks: readonly { readonly technique: TechniqueId; readonly mastery: number }[];
  readonly puzzle: ScripturePuzzleSpec;
  readonly lore: string;
}

// ── Enemies & telegraphs ─────────────────────────────────────────────────────
export interface IntentDef {
  readonly id: IntentId;
  readonly name: string;
  readonly class: IntentClass;
  /** Extra owner-turns spent charging after declaration (0 = fires on next turn). */
  readonly windup: number;
  readonly target: TargetRule;
  readonly effects: readonly CombatEffect[];
  readonly delayMult: number;
  /** Player-facing telegraph line, e.g. "raises the sabre high…". */
  readonly telegraph: string;
  /** Whether an 'interrupt' effect cancels it during windup. */
  readonly interruptible: boolean;
}

export interface CombatStats {
  readonly maxHp: number;
  readonly maxQi: number;
  readonly maxPosture: number;
  readonly attack: number;
  readonly defense: number;
  readonly qiAttack: number;
  readonly qiDefense: number;
  readonly speed: number;
}

export interface WeightedIntent {
  readonly intent: IntentId;
  readonly weight: number;
}

export type AiCondition =
  | { readonly kind: 'self_hp_below'; readonly ratio: Ratio }
  | { readonly kind: 'self_posture_below'; readonly ratio: Ratio }
  | { readonly kind: 'target_stance'; readonly stance: Stance; readonly heldTurns: number }
  | { readonly kind: 'target_qi_below'; readonly ratio: Ratio }
  | { readonly kind: 'turn_multiple'; readonly every: number; readonly offset: number };

/** All matching rules join the weighted pool; if none match, `fallback` is used. */
export interface AiRule {
  readonly when: AiCondition;
  readonly intent: IntentId;
  readonly weight: number;
}

export type EnemyAi =
  | { readonly kind: 'sequence'; readonly sequence: readonly IntentId[] }
  | { readonly kind: 'weighted'; readonly pool: readonly WeightedIntent[] }
  | { readonly kind: 'rules'; readonly rules: readonly AiRule[]; readonly fallback: readonly WeightedIntent[] };

export interface LootEntry {
  readonly item: ItemId;
  readonly chance: Ratio;
  readonly qty: IntRange;
  readonly flaws?: readonly HiddenFlaw[];
}

export interface EnemyDef {
  readonly id: EnemyId;
  readonly name: string;
  readonly realmLayer: number;
  readonly element: ElementTag;
  readonly stats: CombatStats;
  readonly intents: readonly IntentId[];
  readonly ai: EnemyAi;
  readonly loot: readonly LootEntry[];
  readonly meritReward: number;
  readonly human: boolean;
  readonly sprite?: SpriteId;
  readonly description: string;
}

export type EncounterContext = 'spar' | 'ambush' | 'beast' | 'duel' | 'assessment' | 'inheritance';

export interface EncounterDef {
  readonly id: EncounterId;
  readonly arena: ArenaId;
  readonly context: EncounterContext;
  /** Formation slot indices: enemies 0..5, allies 1..3 (0 = protagonist). */
  readonly enemies: readonly { readonly enemy: EnemyId; readonly slot: number }[];
  readonly allies: readonly { readonly npc: NpcId; readonly slot: number }[];
  /** Lethal: defeat ends the run ('killed'). Non-lethal: apply defeatEffects. */
  readonly lethal: boolean;
  readonly fleeable: boolean;
  readonly rewards: readonly Effect[];
  readonly defeatEffects: readonly Effect[];
}

// ── Runtime battle state ─────────────────────────────────────────────────────
export type Side = 'allies' | 'enemies';

export type CombatantRef =
  | { readonly kind: 'protagonist' }
  | { readonly kind: 'enemy'; readonly enemy: EnemyId }
  | { readonly kind: 'ally'; readonly npc: NpcId };

export interface StatusInstance {
  status: StatusId;
  turns: number;
  stacks: number;
}

export interface DeclaredIntent {
  /** Ground truth. Never exposed by UI selectors before execution. */
  intent: IntentId;
  /** What the player perceives (differs only under Heart Demon phantoms). */
  shown: IntentId;
  targets: CombatantId[];
  chargeLeft: number;
}

/**
 * A stance-holder's build, snapshotted when the battle starts (docs/05 §4.4,
 * §7). Stats per held stance already include the stance and its slotted
 * passive; `powerMods` keeps the stance_power / counter_power / element_power
 * modifiers that multiply damage instead of stats.
 */
export interface CombatKit {
  stances: Record<Stance, StanceLoadout>;
  stanceStats: Record<Stance, CombatStats>;
  powerMods: Record<Stance, Modifier[]>;
  /** Learned from a tampered manual: may roll `corruption` instead of `effects`. */
  corrupted: TechniqueId[];
  weaponKind: WeaponKind | null;
  /** Basic attack: element, explicit posture damage and tempo of the equipped weapon. */
  weaponElement: ElementTag;
  weaponPosture: number;
  weaponDelay: number;
  rootGrade: RootGrade | null;
  rootElements: ElementTag[];
  rootAffinity: number;
  offAffinity: number;
  weaknessMult: number;
}

export interface CombatantState {
  id: CombatantId;
  side: Side;
  slot: number;
  controller: 'player' | 'ai';
  ref: CombatantRef;
  name: string;
  /** Stance-free stats; maxima (HP, Qi, posture) always come from here. */
  stats: CombatStats;
  hp: number;
  qi: number;
  posture: number;
  stance: Stance | null;
  stanceHeldTurns: number;
  statuses: StatusInstance[];
  /** Timeline clock value at which this combatant next acts. */
  nextActAt: number;
  /** Ticks added to (or, negative, taken from) this combatant's next advance while it is acting. */
  tempo: number;
  declared: DeclaredIntent | null;
  element: ElementTag;
  /** Elements this combatant defends with (root elements, dual-element beasts). */
  defElements: ElementTag[];
  defeated: boolean;
  /** Flow 势 stacks, 0..3 (docs/05 §4.5). */
  flow: number;
  /** Element of the last technique used, for generation chains. */
  lastElement: ElementTag | null;
  /** Own turns completed. */
  turnsTaken: number;
  /** Struck since the start of its last turn (posture regenerates only when false). */
  hitSinceTurn: boolean;
  /** Position in a `sequence` AI. */
  aiStep: number;
  /** Combat rules from afflictions and fractured meridians (docs/05 §6). */
  rules: AfflictionCombatRule[];
  /** Stance-holders only (the protagonist); null for AI combatants. */
  kit: CombatKit | null;
}

export type BattlePhase = 'awaiting_command' | 'resolving' | 'victory' | 'defeat' | 'fled';

export interface BattleLogEntry {
  readonly turn: number;
  readonly text: string;
}

export interface BattleState {
  encounter: EncounterId;
  clock: number;
  turn: number;
  combatants: CombatantState[];
  active: CombatantId | null;
  phase: BattlePhase;
  /** Free stance shifts already used this turn (first is free, see docs/05 §4). */
  shiftsThisTurn: number;
  phantomsLeft: number;
  log: BattleLogEntry[];
  /** The slot activity this battle closes when it ends (formal spars, the Heart-Demon Tribulation); null otherwise. */
  closesSlot: 'formal_spar' | 'cultivate' | null;
}

export type BattleCommand =
  | { readonly kind: 'shift_stance'; readonly stance: Stance }
  | { readonly kind: 'technique'; readonly technique: TechniqueId; readonly targets: readonly CombatantId[] }
  | { readonly kind: 'basic_attack'; readonly target: CombatantId }
  | { readonly kind: 'use_item'; readonly item: ItemInstanceId; readonly targets: readonly CombatantId[] }
  | { readonly kind: 'wait' }
  | { readonly kind: 'flee' };
```

## 6. Character

`OriginDef` and `TraitDef` carry `UnlockRule`s (base, echo or origin), which is how Samsara adds options
without adding power. `CharacterState` holds attributes, skills, root, cultivation, the 12-meridian map,
afflictions, manuals, techniques and the per-stance `Loadout`.

<!-- mirror: src/core/schema/character.ts -->
```ts
/**
 * @module core/schema/character
 * Creation content (spirit roots, origins, traits, fate tags) and the
 * protagonist's runtime CharacterState. Spec: docs/06 + docs/07 §6.
 */
import type { HiddenFlaw } from './items.ts';
import type {
  AnyElement,
  Attribute,
  EchoId,
  Faction,
  FateTagId,
  FlagId,
  ItemId,
  ItemInstanceId,
  KnowledgeId,
  ManualId,
  Meridian,
  MeridianCondition,
  NpcId,
  OriginId,
  QuestId,
  Realm,
  RootGrade,
  Skill,
  SpiritRootId,
  Stance,
  TechniqueId,
  TraitId,
} from './primitives.ts';
import type { Modifier } from './rules.ts';

export type AttributeBlock = Readonly<Record<Attribute, number>>;
export type SkillBlock = Readonly<Record<Skill, number>>;

/** How a creation option becomes selectable. */
export type UnlockRule =
  | { readonly kind: 'base' }
  | { readonly kind: 'echo'; readonly echo: EchoId }
  | { readonly kind: 'origin'; readonly origin: OriginId };

export interface SpiritRootDef {
  readonly id: SpiritRootId;
  readonly name: string;
  readonly hanzi: string;
  readonly grade: RootGrade;
  /** Base elements the player picks at creation (0 for fixed roots). */
  readonly elementPicks: number;
  /** Elements always present (mottled + variant roots). */
  readonly fixedElements: readonly AnyElement[];
  /** Multiplier on all cultivation gains. */
  readonly cultivationSpeed: number;
  /** Technique power multiplier when the technique's element is a root element. */
  readonly rootAffinity: number;
  /** Technique power multiplier for any other element ('none' is always 1.0). */
  readonly offAffinity: number;
  /** Incoming damage multiplier from an element that overcomes a root element. */
  readonly weaknessMult: number;
  /** Added to the tier of bottleneck breakthrough puzzles. */
  readonly breakthroughTierDelta: number;
  readonly modifiers: readonly Modifier[];
  readonly unlock: UnlockRule;
  readonly description: string;
}

export interface ItemGrant {
  readonly item: ItemId;
  readonly qty: number;
  readonly flaws?: readonly HiddenFlaw[];
}

export interface NpcAttitudeSeed {
  readonly npc: NpcId;
  readonly attitude: number;
  readonly reason: string;
}

export interface OriginDef {
  readonly id: OriginId;
  readonly name: string;
  readonly epithet: string;
  readonly description: string;
  readonly attributeBonus: Readonly<Partial<AttributeBlock>>;
  readonly skillBonus: Readonly<Partial<SkillBlock>>;
  readonly startingSpiritStones: number;
  readonly startingItems: readonly ItemGrant[];
  readonly startingManuals: readonly ManualId[];
  readonly startingKnowledge: readonly KnowledgeId[];
  readonly startingFlags: readonly FlagId[];
  readonly standing: Readonly<Partial<Record<Faction, number>>>;
  readonly attitudes: readonly NpcAttitudeSeed[];
  readonly exclusiveQuests: readonly QuestId[];
  readonly unlock: UnlockRule;
}

export interface TraitDef {
  readonly id: TraitId;
  readonly name: string;
  readonly description: string;
  /** Creation point cost; negative = flaw that refunds points. */
  readonly cost: number;
  readonly modifiers: readonly Modifier[];
  readonly exclusiveWith: readonly TraitId[];
  readonly unlock: UnlockRule;
}

export interface FateTagDef {
  readonly id: FateTagId;
  readonly name: string;
  readonly description: string;
  readonly polarity: 'virtuous' | 'ruthless' | 'scar' | 'bond';
  readonly modifiers: readonly Modifier[];
  /** Echo granted to the meta profile if the run ends while carrying this tag. */
  readonly echoOnRunEnd?: EchoId;
}

// ── Runtime state ────────────────────────────────────────────────────────────
export interface RootState {
  def: SpiritRootId;
  /** Resolved elements (picked + fixed). */
  elements: AnyElement[];
}

export interface CultivationState {
  realm: Realm;
  layer: number;
  /** Progress toward the next layer. Capped at the threshold while atBottleneck. */
  progress: number;
  atBottleneck: boolean;
  temperingStage: number;
  temperingProgress: number;
}

export interface AfflictionState {
  /** 0..4. Reaching 4 ends the run ('crippled') unless warded. */
  qiDeviation: number;
  /** 0..100. Caps max Qi (see docs/04 §6). */
  toxicity: number;
  /** 0..100 (100 = flawless). Below 60 raises breakthrough tier. */
  foundationPurity: number;
  /** 0..5 stacks. ≥3 enables phantom telegraphs in combat. */
  heartDemon: number;
  /** 0..3 physical injury severity; −10% max HP per level. */
  injury: number;
}

export type MeridianMap = Record<Meridian, MeridianCondition>;

export interface StanceLoadout {
  techniques: [TechniqueId | null, TechniqueId | null];
  counterArt: TechniqueId | null;
  passive: TechniqueId | null;
}

export interface Loadout {
  weapon: ItemInstanceId | null;
  relics: [ItemInstanceId | null, ItemInstanceId | null];
  belt: [ItemInstanceId | null, ItemInstanceId | null, ItemInstanceId | null, ItemInstanceId | null];
  stances: Record<Stance, StanceLoadout>;
}

export interface ManualProgress {
  mastery: number;
  /** Learned from a tampered copy and not yet corrected. */
  corrupted: boolean;
  /** Deduction-puzzle cells already solved (persist between study sessions). */
  solvedCells: number[];
}

export interface LearnedTechnique {
  technique: TechniqueId;
  corrupted: boolean;
}

export interface CharacterState {
  name: string;
  origin: OriginId;
  root: RootState;
  traits: TraitId[];
  fateTags: FateTagId[];
  attributes: Record<Attribute, number>;
  skills: Record<Skill, number>;
  cultivation: CultivationState;
  meridians: MeridianMap;
  afflictions: AfflictionState;
  hp: number;
  qi: number;
  manuals: Record<ManualId, ManualProgress>;
  techniques: LearnedTechnique[];
  loadout: Loadout;
}
```

## 7. Cultivation, Minigames & Setbacks

`MinigameDef<K>` is generic over the kind, so `tiers[n].params` is always the right parameter shape.
`MinigameResult` is the pure output of replaying `(seed, params, context, inputs)`. `SetbackDef` stages
pair out-of-combat `modifiers` with in-combat `AfflictionCombatRule`s.

<!-- mirror: src/core/schema/cultivation.ts -->
```ts
/**
 * @module core/schema/cultivation
 * Realm ladder, the five daily cultivation minigames (pure, replayable sims),
 * pill recipes, and the harsh setback model. Spec: docs/04 + docs/07 §7.
 */
import type {
  ChoreId,
  Grade,
  IntRange,
  ItemId,
  ItemInstanceId,
  ManualId,
  Meridian,
  MinigameKind,
  NpcId,
  QiyuId,
  Ratio,
  Realm,
  RecipeId,
  SetbackKind,
  SlotActivity,
  Stance,
  Tick,
} from './primitives.ts';
import type { Effect, Modifier } from './rules.ts';

export interface RealmLayerDef {
  readonly realm: Realm;
  readonly layer: number;
  readonly label: string;
  /** Cultivation progress needed to reach the next layer. */
  readonly progressToNext: number;
  /** Leaving this layer requires a breakthrough (Meridian Circulation, purpose 'breakthrough'). */
  readonly bottleneck: boolean;
  readonly hpBonus: number;
  readonly qiBonus: number;
}

// ── Minigame parameters (one shape per kind) ─────────────────────────────────
export interface QiGatheringParams {
  readonly durationTicks: Tick;
  readonly pulsePeriodTicks: IntRange;
  readonly pulseJitter: Ratio;
  /** Max |breath phase − pulse phase| (ticks) that still counts as harmony. */
  readonly harmonyBand: Tick;
  /** Lung-fill level above which inhaling is a greedy Deep Draw (2× gain, backlash). */
  readonly greedThreshold: Ratio;
  readonly backlashLimit: number;
}

export interface BodyTemperingParams {
  readonly beats: number;
  readonly bpm: number;
  readonly perfectWindowTicks: Tick;
  readonly goodWindowTicks: Tick;
  /** Share of prompts that are holds rather than taps. */
  readonly holdShare: Ratio;
  readonly tensionDriftPerTick: number;
  /** Tension beyond ±limit tears muscle (injury) / strains a leg meridian. */
  readonly tensionLimit: number;
}

export interface PillRefiningParams {
  readonly heatDriftPerTick: number;
  readonly bellowsHeat: number;
  /** Heat at/above which the cauldron blows out (catastrophic). */
  readonly blowoutHeat: number;
  readonly dropWindowTicks: Tick;
  readonly drossPerOffBandTick: number;
}

export interface MeridianCirculationParams {
  readonly nodes: number;
  readonly blockages: number;
  readonly moveLimit: number;
  readonly fragileEdges: number;
  readonly edgeCapacity: number;
}

export interface ScriptureStudyParams {
  /** Wrong placements tolerated before the session fails. */
  readonly mistakesAllowed: number;
  readonly hints: number;
  /** Added to the manual's own `givens` (negative = harder). */
  readonly givensDelta: number;
}

export interface MinigameParamsByKind {
  readonly qi_gathering: QiGatheringParams;
  readonly body_tempering: BodyTemperingParams;
  readonly pill_refining: PillRefiningParams;
  readonly meridian_circulation: MeridianCirculationParams;
  readonly scripture_study: ScriptureStudyParams;
}

export interface MinigameTierDef<K extends MinigameKind> {
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly params: MinigameParamsByKind[K];
}

/** Score (0..1) lower bounds per passing grade; below C is F. */
export type GradeThresholds = Readonly<Record<Exclude<Grade, 'F'>, Ratio>>;

export interface MinigameDef<K extends MinigameKind = MinigameKind> {
  readonly id: K;
  readonly name: string;
  readonly hanzi: string;
  readonly family: 'timing' | 'puzzle';
  readonly activity: SlotActivity;
  readonly grades: GradeThresholds;
  readonly tiers: readonly MinigameTierDef<K>[];
  /** "Practiced Routine": once `requiresBest` was achieved at a tier, auto-resolve at `yields`. */
  readonly autoResolve: { readonly requiresBest: Grade; readonly yields: Grade };
  readonly description: string;
}

export type AnyMinigameDef = { [K in MinigameKind]: MinigameDef<K> }[MinigameKind];

export type MinigameKey = 'breath' | 'up' | 'down' | 'left' | 'right' | 'bellows' | 'drop' | 'confirm';

/** Input log entry. Real-time inputs carry the tick they occurred on. */
export type MinigameInput =
  | { readonly kind: 'press'; readonly key: MinigameKey; readonly tick: Tick }
  | { readonly kind: 'release'; readonly key: MinigameKey; readonly tick: Tick }
  | { readonly kind: 'route'; readonly from: number; readonly to: number }
  | { readonly kind: 'place'; readonly cell: number; readonly glyph: number }
  | { readonly kind: 'clear'; readonly cell: number }
  | { readonly kind: 'mark_tamper'; readonly row: number }
  | { readonly kind: 'hint' }
  | { readonly kind: 'submit' }
  | { readonly kind: 'abort' };

export type MinigameContext =
  | { readonly kind: 'qi_gathering' }
  /** As the Martial Forms chore, merit is paid too. */
  | { readonly kind: 'body_tempering'; readonly chore: ChoreId | null }
  /** `herbs[i]` is the instance used for `RecipeDef.herbs[i]`. */
  | { readonly kind: 'pill_refining'; readonly recipe: RecipeId; readonly herbs: readonly ItemInstanceId[] }
  | {
      readonly kind: 'meridian_circulation';
      readonly purpose: 'clear' | 'breakthrough';
      readonly targets: readonly Meridian[];
    }
  | { readonly kind: 'scripture_study'; readonly manual: ManualId; readonly copy: ItemInstanceId }
  | { readonly kind: 'inheritance_trial'; readonly qiyu: QiyuId };

/** Pure output of replaying (seed, params, context, inputs). Applied via Effects. */
export interface MinigameResult {
  readonly kind: MinigameKind | 'inheritance_trial';
  readonly grade: Grade;
  readonly score: Ratio;
  /** Blowout, fracture, deviation: always paired with setback Effects. */
  readonly catastrophic: boolean;
  readonly effects: readonly Effect[];
  readonly summary: readonly string[];
}

// ── Alchemy ──────────────────────────────────────────────────────────────────
export interface HeatPhase {
  readonly durationTicks: Tick;
  /** Target heat band (0..1000 heat units). */
  readonly band: IntRange;
  /** Index into RecipeDef.herbs dropped during this phase, or null. */
  readonly dropHerb: number | null;
}

export interface RecipeDef {
  readonly id: RecipeId;
  readonly name: string;
  readonly output: ItemId;
  readonly outputQty: IntRange;
  readonly herbs: readonly { readonly herb: ItemId; readonly qty: number }[];
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly phases: readonly HeatPhase[];
  readonly alchemyRequired: number;
}

// ── Setbacks ─────────────────────────────────────────────────────────────────
export type AfflictionCombatRule =
  | { readonly kind: 'downgrade_counter'; readonly stance: Stance }
  | { readonly kind: 'shift_backlash'; readonly into: Stance; readonly ratioMaxHp: Ratio }
  | { readonly kind: 'max_qi_mult'; readonly mult: number }
  | { readonly kind: 'max_hp_mult'; readonly mult: number }
  | { readonly kind: 'phantom_intents'; readonly perBattle: number }
  | { readonly kind: 'technique_power_mult'; readonly mult: number };

export interface SetbackStageDef {
  readonly atLeast: number;
  readonly label: string;
  readonly modifiers: readonly Modifier[];
  readonly combat: readonly AfflictionCombatRule[];
}

export type CureOption =
  | { readonly kind: 'item'; readonly item: ItemId; readonly amount: number }
  /**
   * Resting cures `amount` once `consecutive` rests in a row are reached (default 1; the
   * streak then restarts), and only while the affliction is ≤ `whileAtMost`.
   */
  | { readonly kind: 'rest'; readonly amount: number; readonly consecutive?: number; readonly whileAtMost?: number }
  /** A Dawn meditation (`cultivate`, purpose 'still_heart'): a Willpower check, forgoing progress. */
  | { readonly kind: 'meditation'; readonly check: number; readonly amount: number }
  | { readonly kind: 'treatment'; readonly npc: NpcId; readonly amount: number; readonly cost: readonly Effect[] }
  | { readonly kind: 'natural_decay'; readonly perDay: number };

export interface SetbackDef {
  readonly id: SetbackKind;
  readonly name: string;
  readonly hanzi: string;
  readonly description: string;
  readonly max: number;
  /** Value at which the run ends ('crippled'/'killed'); null = never fatal. */
  readonly fatalAt: number | null;
  readonly stages: readonly SetbackStageDef[];
  readonly cures: readonly CureOption[];
}

/** Meridian damage is per-meridian; these rules aggregate fractures by limb group. */
export interface MeridianRuleDef {
  readonly group: 'arm' | 'leg';
  readonly fracturedAtLeast: number;
  readonly combat: readonly AfflictionCombatRule[];
}
```

## 8. World: Calendar, Zones, NPCs, Rivals, Expeditions, Qiyu

Zone maps are text: `terrain` legend rows plus `heights` digit rows (docs/02 §3.1). `RivalDef` and
`RivalState` drive the headless rival agents. `TraceRecord`s are the evidence their sabotage leaves.
`QiyuDef` bundles window, clues, trial parameters, rewards and failure costs.

<!-- mirror: src/core/schema/world.ts -->
```ts
/**
 * @module core/schema/world
 * Calendar, Outer Sect zones (text-authored height maps), NPC schedules,
 * merchants/appraisers, the rival simulation, expeditions, chores and the
 * Fortuitous Encounter (Qiyu). Spec: docs/03 + docs/04 §8 + docs/07 §8.
 */
import type { HiddenFlaw, ItemKind } from './items.ts';
import type { ScrutinyCheckDef, SkillCheckDef } from './narrative.ts';
import type {
  ArenaId,
  ChoreId,
  ClueId,
  Day,
  DialogueId,
  EchoId,
  EncounterId,
  EnemyId,
  ExpeditionId,
  Facing,
  Faction,
  IntRange,
  InteractableId,
  ItemId,
  ManualId,
  MinigameKind,
  MoonPhase,
  NpcId,
  QiyuId,
  QuestId,
  Ratio,
  RootGrade,
  ScrutinyDomain,
  Skill,
  SlotActivity,
  SlotIndex,
  SpriteId,
  TechniqueId,
  Tick,
  TilePos,
  TimeSlot,
  Weather,
  ZoneId,
} from './primitives.ts';
import type { RootState } from './character.ts';
import type { Condition, Effect } from './rules.ts';

// ── Calendar ─────────────────────────────────────────────────────────────────
export interface CalendarState {
  slot: SlotIndex;
  /** One entry per campaign day (index 0 = Day 1). Generated at run creation. */
  weather: Weather[];
}

// ── Zones ────────────────────────────────────────────────────────────────────
export type TerrainKind =
  | 'void'
  | 'flagstone'
  | 'packed_earth'
  | 'grass'
  | 'moss'
  | 'wood_deck'
  | 'water'
  | 'shallow_water'
  | 'stairs'
  | 'wall'
  | 'bamboo'
  | 'rock';

export interface TileDef {
  readonly terrain: TerrainKind;
  readonly walkable: boolean;
  /** Tiles sharing a roof group fade their roof when the player stands inside. */
  readonly roof?: string;
}

/**
 * Text-authored map. `terrain[y][x]` is a legend key; `height[y][x]` is a digit
 * 0-9 (one step = 0.5 world units). Both arrays are `height` rows of `width` chars.
 */
export interface ZoneMapDef {
  readonly width: number;
  readonly height: number;
  readonly legend: Readonly<Record<string, TileDef>>;
  readonly terrain: readonly string[];
  readonly heights: readonly string[];
}

export interface PropPlacement {
  /** Engine prop key (src/engine/assets). The sim never interprets it. */
  readonly prop: string;
  readonly at: TilePos;
  readonly facing?: Facing;
}

export interface ZoneExitDef {
  readonly tiles: readonly TilePos[];
  readonly to: ZoneId;
  readonly arrive: TilePos;
  readonly facing: Facing;
}

export type InteractableKind = 'activity' | 'examine' | 'stall' | 'container' | 'qiyu_spot';

export interface InteractableDef {
  readonly id: InteractableId;
  readonly name: string;
  readonly kind: InteractableKind;
  readonly at: TilePos;
  readonly prop?: string;
  readonly activity?: SlotActivity;
  readonly minigame?: MinigameKind;
  readonly examineText?: string;
  readonly check?: ScrutinyCheckDef;
  readonly clue?: ClueId;
  readonly merchant?: NpcId;
  readonly available?: Condition;
}

export type ZoneAmbience =
  | 'courtyard'
  | 'dormitory'
  | 'martial'
  | 'garden'
  | 'library'
  | 'hall'
  | 'alley'
  | 'mountain';

export interface ZoneDef {
  readonly id: ZoneId;
  readonly name: string;
  readonly hanzi: string;
  readonly summary: string;
  readonly map: ZoneMapDef;
  readonly props: readonly PropPlacement[];
  readonly interactables: readonly InteractableDef[];
  readonly exits: readonly ZoneExitDef[];
  /** Battle arena used for fights started in this zone. */
  readonly arena: ArenaId;
  readonly spawn: TilePos;
  readonly ambience: ZoneAmbience;
}

// ── NPCs, schedules, merchants, appraisers ───────────────────────────────────
export interface EavesdropDef {
  readonly check: SkillCheckDef;
  readonly lines: readonly string[];
  readonly effects: readonly Effect[];
}

export interface ScheduleEntry {
  readonly zone: ZoneId;
  readonly at: TilePos;
  /** Flavour verb shown on hover ("sweeping", "haggling"). */
  readonly doing: string;
  readonly eavesdrop?: EavesdropDef;
}

export interface ScheduleOverride {
  readonly when: Condition;
  readonly slot: TimeSlot;
  readonly entry: ScheduleEntry | 'absent';
}

/** First matching override wins, else `base[slot]`. Resolved at slot start. */
export interface ScheduleDef {
  readonly base: Readonly<Record<TimeSlot, ScheduleEntry | 'absent'>>;
  readonly overrides: readonly ScheduleOverride[];
}

export interface AppraiserProfile {
  /** Domains the appraiser judges; flaws of other domains go unseen (docs/06 §4.3). */
  readonly domains: readonly ScrutinyDomain[];
  readonly skill: number;
  /** Fee in Spirit Stones; 0 = will not take stones. */
  readonly feeSpiritStones: number;
  /** Fee in favors the appraiser owes you; 0 = will not take favors. */
  readonly feeFavor: number;
  /** 0..100. Below 50 the appraiser can be bribed by rivals to lie. */
  readonly honesty: number;
}

export interface StockEntry {
  readonly item: ItemId;
  readonly qty: IntRange;
  readonly weight: number;
  readonly flawChance: Ratio;
  readonly flawPool: readonly HiddenFlaw[];
  readonly minDay?: Day;
}

export interface MerchantProfile {
  readonly market: 'hall' | 'black_market' | 'stall';
  readonly currency: 'spirit_stones' | 'merit';
  readonly stock: readonly StockEntry[];
  readonly stockSize: number;
  readonly restockEveryDays: number;
  readonly priceMult: number;
  /** Slots the market trades in (docs/03 §4.3: the Hall by day, the Black Market by night). */
  readonly open: readonly TimeSlot[];
  /** Item kinds the merchant buys from disciples ([] = buys nothing). */
  readonly buys: readonly ItemKind[];
}

export interface Personality {
  readonly greed: number;
  readonly honor: number;
  readonly ambition: number;
  readonly paranoia: number;
}

export interface NpcDef {
  readonly id: NpcId;
  readonly name: string;
  readonly hanzi: string;
  readonly title: string;
  readonly faction: Faction | null;
  readonly sprite: SpriteId;
  readonly schedule: ScheduleDef;
  readonly dialogue: DialogueId;
  readonly personality: Personality;
  readonly appraiser?: AppraiserProfile;
  readonly merchant?: MerchantProfile;
}

// ── Rival simulation ─────────────────────────────────────────────────────────
export const RIVAL_ACTIONS = [
  'cultivate',
  'chore',
  'alchemy',
  'spar',
  'expedition',
  'bribe',
  'sabotage',
  'scheme',
  'rest',
] as const;
export type RivalAction = (typeof RIVAL_ACTIONS)[number];

export const SABOTAGE_METHODS = [
  'spike_blade',
  'adulterate_herbs',
  'doctor_manual',
  'false_rumor',
  'ledger_forgery',
  'bribe_appraiser',
  'hire_ambush',
] as const;
export type SabotageMethod = (typeof SABOTAGE_METHODS)[number];

export interface RivalDef {
  /** Same id as the rival's NpcDef. */
  readonly id: NpcId;
  readonly archetype: string;
  readonly root: { readonly grade: RootGrade; readonly state: RootState };
  readonly startLayer: number;
  readonly startMerit: number;
  readonly growth: {
    readonly cultivationPerSlot: IntRange;
    readonly meritPerChore: IntRange;
    readonly meritPerSpar: IntRange;
  };
  /** Battle profile for spars/duels; stats scale with current layer. */
  readonly combatant: EnemyId;
  readonly weights: Readonly<Record<RivalAction, number>>;
  readonly sabotage: {
    readonly aggression: number;
    readonly methods: readonly SabotageMethod[];
    readonly targeting: 'leader' | 'player' | 'nearest_above';
  };
  readonly arc: QuestId | null;
}

export interface RivalState {
  id: NpcId;
  layer: number;
  progress: number;
  merit: number;
  /** Merit gained via forgery/bribery. Counted at Assessment unless audited. */
  falsifiedMerit: number;
  injury: number;
  exposed: boolean;
  expelled: boolean;
  pact: 'none' | 'allied' | 'betrayed';
  lastAction: RivalAction | null;
  /** Times a judge upheld evidence against them; the second expels (docs/03 §5.4). */
  exposures: number;
  /** Sabotage actions taken this run; an exposure after the third expels. */
  sabotages: number;
  /** 0..100: rises when wrongly accused; paranoid rivals hide their traces better. */
  paranoia: number;
  /** Spirit Stones won on expeditions, spent on bribes. */
  stones: number;
  /** Slots left to sit out (an alchemy toxicity incident). */
  idle: number;
  /** A refined pill waits: the next cultivate ×1.3. */
  pill: boolean;
}

/** Evidence left by a rival's covert action; discoverable via scrutiny. */
export interface TraceRecord {
  id: string;
  slot: SlotIndex;
  actor: NpcId;
  method: SabotageMethod;
  target: NpcId | 'player';
  zone: ZoneId;
  /** Where the evidence lies: scrutinizing it, or staking out its zone, may find it. */
  site: InteractableId;
  check: ScrutinyCheckDef;
  discovered: boolean;
  /** A suspicion-tier look: the disciple senses it but cannot prove it. */
  suspected: boolean;
  /** Slot of the disciple's last look (a later look gets +5, docs/06 §4.2). */
  lookedAt: SlotIndex | null;
  /** Already laid before a judge, or caught by the sect: it convicts once. */
  spent: boolean;
}

/** A rival's covert action waiting to land on the disciple (docs/03 §5.3; endSlot step 2). */
export interface PendingSabotage {
  readonly method: SabotageMethod;
  readonly actor: NpcId;
  readonly trace: string;
  /** Uses left: adulterated purchases 2; a doctored copy or an ambush 1. */
  uses: number;
  /** First slot at which the effect has lapsed; null = until used. */
  readonly until: SlotIndex | null;
}

/** A bought appraiser: their verdicts are inverted for exactly 3 days (docs/06 §4.3). */
export interface AppraiserBribe {
  readonly appraiser: NpcId;
  readonly by: NpcId;
  /** First slot the appraiser is honest again. */
  readonly until: SlotIndex;
}

/** A scheduled NPC where they stand this slot (resolved at slot start, docs/03 §6). */
export interface PresentNpc {
  readonly npc: NpcId;
  readonly zone: ZoneId;
  readonly at: TilePos;
  readonly doing: string;
  /** Which schedule entry placed them: -1 = base, else the override index. */
  readonly entry: number;
  /** The entry offers an eavesdrop (EavesdropDef). */
  readonly eavesdrop: boolean;
}

/** The disciple's watch over one zone this slot (the `stakeout` activity). */
export interface StakeoutRecord {
  readonly zone: ZoneId;
  readonly site: InteractableId;
  readonly slot: SlotIndex;
}

/** The disciple's last look at a free scrutiny target (interactable, trace, opponent). */
export interface LookRecord {
  readonly slot: SlotIndex;
  readonly verdict: 'genuine' | 'suspicious' | 'flawed';
}

// ── Expeditions & chores ─────────────────────────────────────────────────────
export type ExpeditionNodeKind = 'herbs' | 'beast' | 'ruins' | 'wanderer' | 'ambush' | 'shrine';

export interface ExpeditionNodeDef {
  readonly kind: ExpeditionNodeKind;
  readonly weight: number;
  readonly encounter?: EncounterId;
  readonly check?: SkillCheckDef;
  readonly effects: readonly Effect[];
  readonly failEffects?: readonly Effect[];
}

export interface ExpeditionDef {
  readonly id: ExpeditionId;
  readonly name: string;
  readonly minLayer: number;
  readonly danger: 1 | 2 | 3 | 4 | 5;
  readonly nodes: IntRange;
  readonly table: readonly ExpeditionNodeDef[];
}

export interface ChoreDef {
  readonly id: ChoreId;
  readonly name: string;
  readonly zone: ZoneId;
  readonly merit: IntRange;
  readonly skill: Skill | null;
  readonly skillXp: number;
  /** Chance the chore surfaces a rumor/eavesdrop opportunity. */
  readonly rumorChance: Ratio;
  readonly available?: Condition;
  readonly risk?: readonly Effect[];
  /** The chore is played as this minigame (Martial Forms → Body Tempering, docs/04 §4.2). */
  readonly minigame?: 'body_tempering';
}

// ── Fortuitous Encounter (奇遇) ───────────────────────────────────────────────
export interface QiyuWindow {
  readonly days: IntRange;
  readonly slots: readonly TimeSlot[];
  readonly weathers: readonly Weather[];
  readonly moons?: readonly MoonPhase[];
}

export interface InheritanceTrialParams {
  readonly strokes: number;
  readonly showTicksPerStroke: Tick;
  readonly inputWindowTicks: Tick;
  /** Mistakes tolerated (before clue bonuses). */
  readonly tolerance: number;
  /** Total moonlight; the trial fails when it runs out. */
  readonly moonlightTicks: Tick;
}

export type InheritanceReward =
  | { readonly kind: 'manual'; readonly manual: ManualId }
  | { readonly kind: 'relic'; readonly item: ItemId }
  | { readonly kind: 'forbidden_art'; readonly technique: TechniqueId };

export interface ClueDef {
  readonly id: ClueId;
  readonly title: string;
  readonly text: string;
  readonly qiyu: QiyuId | null;
  readonly trialBonus?: { readonly kind: 'tolerance' | 'preview' | 'moonlight'; readonly amount: number };
  /** Can be retained across reincarnation as a memory echo. */
  readonly memorable: boolean;
}

export interface QiyuDef {
  readonly id: QiyuId;
  readonly name: string;
  readonly hanzi: string;
  readonly zone: ZoneId;
  readonly spot: readonly TilePos[];
  readonly interactable: InteractableId;
  readonly window: QiyuWindow;
  /** Weather generation must leave ≥1 valid window (docs/03 §2.3). */
  readonly guaranteeWindow: boolean;
  readonly clues: readonly ClueId[];
  readonly trial: InheritanceTrialParams;
  readonly rewards: readonly InheritanceReward[];
  readonly onFail: readonly Effect[];
  readonly echoOnDiscover: EchoId;
  readonly echoOnSuccess: EchoId;
}

export type QiyuStatus = 'dormant' | 'triggered' | 'succeeded' | 'failed';
```

## 9. Narrative: Checks, Dialogue, Quests, Factions, Knowledge, Echoes, Assessment

`ScrutinyCheckDef` always provides **three** texts: `reveal`, `suspicion` and `deceived`. The deceived
text is a plausible lie, never "you notice nothing". `DaoEchoDef.kind` splits permanent unlocks from
carried, burdened memories.

<!-- mirror: src/core/schema/narrative.ts -->
```ts
/**
 * @module core/schema/narrative
 * cRPG layer: skill & scrutiny checks, dialogue trees, quests, factions,
 * knowledge, Dao Echoes (Samsara) and the Inner Sect Assessment.
 * Spec: docs/06 + docs/07 §9.
 */
import type {
  Attribute,
  Day,
  DialogueId,
  EchoId,
  Faction,
  HiddenFlawKind,
  ItemId,
  KnowledgeId,
  ManualId,
  NpcId,
  OriginId,
  QuestId,
  ScrutinyDomain,
  Skill,
  SpiritRootId,
  TraitId,
  ZoneId,
} from './primitives.ts';
import type { Condition, Effect, Modifier } from './rules.ts';

// ── Checks ───────────────────────────────────────────────────────────────────
/** Active check (persuade, eavesdrop, climb…). Resolution: docs/06 §4.4. */
export interface SkillCheckDef {
  readonly label: string;
  readonly skill?: Skill;
  readonly attribute?: Attribute;
  readonly difficulty: number;
  /** Show the computed success odds before committing. */
  readonly revealOdds: boolean;
}

/** Passive perception check against something hidden. Resolution: docs/06 §4. */
export interface ScrutinyCheckDef {
  readonly domain: ScrutinyDomain;
  readonly concealment: number;
  readonly flaw?: HiddenFlawKind;
  readonly reveal: string;
  readonly suspicion: string;
  /** What a deceived character believes (plausible, reassuring). */
  readonly deceived: string;
  readonly onReveal: readonly Effect[];
  readonly onSuspicion: readonly Effect[];
}

// ── Dialogue ─────────────────────────────────────────────────────────────────
export interface DialogueChoice {
  readonly id: string;
  readonly text: string;
  /** Hidden entirely unless true. */
  readonly showIf?: Condition;
  /** Shown but disabled (with reason) unless true. */
  readonly enableIf?: Condition;
  readonly check?: SkillCheckDef;
  readonly effects: readonly Effect[];
  readonly next: string | null;
  readonly fail?: { readonly effects: readonly Effect[]; readonly next: string | null };
}

export interface DialogueNode {
  readonly id: string;
  readonly speaker: NpcId | 'player' | 'narrator';
  readonly text: string;
  readonly effects?: readonly Effect[];
  /** Passive check run when the node is shown (e.g. spotting a lie). */
  readonly scrutiny?: ScrutinyCheckDef;
  readonly choices: readonly DialogueChoice[];
}

export interface DialogueTree {
  readonly id: DialogueId;
  readonly npc: NpcId;
  /** First entry whose condition holds is the start node. */
  readonly entries: readonly { readonly when: Condition; readonly node: string }[];
  readonly nodes: Readonly<Record<string, DialogueNode>>;
}

// ── Quests & factions ────────────────────────────────────────────────────────
export interface QuestStageDef {
  readonly id: string;
  readonly journal: string;
  readonly onEnter: readonly Effect[];
  /** Evaluated at slot end and after dialogue; first match advances. */
  readonly next: readonly { readonly when: Condition; readonly stage: string }[];
  readonly terminal?: 'success' | 'failure' | 'neutral';
}

export interface QuestDef {
  readonly id: QuestId;
  readonly name: string;
  readonly giver: NpcId | null;
  readonly origin: OriginId | null;
  readonly summary: string;
  readonly stages: readonly QuestStageDef[];
  readonly deadline?: Day;
}

export interface FactionRankDef {
  readonly atLeast: number;
  readonly title: string;
  readonly perks: readonly Modifier[];
}

export interface FactionDef {
  readonly id: Faction;
  readonly name: string;
  readonly hanzi: string;
  readonly leader: NpcId;
  readonly seat: ZoneId;
  readonly ranks: readonly FactionRankDef[];
  readonly description: string;
}

// ── Knowledge & Samsara ──────────────────────────────────────────────────────
export type KnowledgeKind =
  | 'poison_tell'
  | 'forgery_tell'
  | 'ambush_tell'
  | 'passphrase'
  | 'scripture_pattern'
  | 'clue_memory';

export interface KnowledgeDef {
  readonly id: KnowledgeId;
  readonly name: string;
  readonly kind: KnowledgeKind;
  readonly text: string;
  readonly scrutinyBonus?: {
    readonly domain: ScrutinyDomain;
    readonly flaws: readonly HiddenFlawKind[];
    readonly bonus: number;
  };
  readonly manual?: ManualId;
  readonly prefilledCells?: number;
}

export type EchoGrant =
  | { readonly kind: 'origin'; readonly origin: OriginId }
  | { readonly kind: 'root'; readonly root: SpiritRootId }
  | { readonly kind: 'trait'; readonly trait: TraitId }
  | { readonly kind: 'heirloom'; readonly item: ItemId }
  | { readonly kind: 'knowledge'; readonly knowledge: KnowledgeId };

/**
 * 'unlock' echoes apply permanently to the profile (new creation options).
 * 'memory' echoes must be carried into a run (ECHO_CARRY_SLOTS, with burden).
 */
export interface DaoEchoDef {
  readonly id: EchoId;
  readonly name: string;
  readonly kind: 'unlock' | 'memory';
  /** Human-readable trigger, e.g. "Die of pill toxicity". Logic lives in core/samsara. */
  readonly trigger: string;
  readonly grants: readonly EchoGrant[];
  /** Starting Heart Demon stacks added when carried (memory echoes only). */
  readonly burden: number;
}

// ── Inner Sect Assessment (Day 30) ───────────────────────────────────────────
export interface AssessmentConfig {
  readonly seats: number;
  readonly minLayer: number;
  readonly steps: number;
  readonly weights: {
    readonly merit: number;
    readonly step: number;
    readonly duelWin: number;
    readonly layer: number;
    readonly endorsement: number;
  };
  /** Base chance per falsified ledger entry of being caught at the audit. */
  readonly auditBaseChance: number;
  /** Examiner's foundation reading (docs/06 §7.3). Candidates without a purity value get 0. */
  readonly foundation: {
    readonly penaltyBelow: number;
    readonly penalty: number;
    readonly bonusAtLeast: number;
    readonly bonus: number;
  };
}

export type Candidate = NpcId | 'player';

export interface AssessmentEntry {
  readonly candidate: Candidate;
  readonly merit: number;
  readonly steps: number;
  readonly duelWins: number;
  readonly layer: number;
  readonly endorsements: number;
  /** Signed score adjustment from the foundation reading. */
  readonly foundationAdjust: number;
  readonly disqualified: boolean;
  readonly score: number;
}

export interface AssessmentResult {
  readonly entries: readonly AssessmentEntry[];
  readonly promoted: readonly Candidate[];
  readonly playerRank: number;
}
```

## 10. Persisted Roots: Run vs Meta

The two persisted roots never reference each other after creation (docs/01 §5, docs/06 §8.1).
`CreationChoices` is the only bridge into a run, and `RunEndRecord` (via `concludeRun`) is the only
bridge out.

<!-- mirror: src/core/schema/state.ts -->
```ts
/**
 * @module core/schema/state
 * The two persisted roots, kept strictly apart:
 *   RunSaveState            — one life; self-contained; deleted when the run ends.
 *   ReincarnationMetaState  — the profile across lives; horizontal unlocks + knowledge only.
 * Spec: docs/01 §5 + docs/06 §8 + docs/07 §10.
 */
import type { BattleState } from './combat.ts';
import type { CharacterState } from './character.ts';
import type { MinigameContext } from './cultivation.ts';
import type { AssessmentResult } from './narrative.ts';
import type { ItemInstance } from './items.ts';
import type {
  Attribute,
  ClueId,
  EchoId,
  Element,
  EncounterId,
  ExpeditionId,
  Facing,
  Faction,
  FateTagId,
  FlagId,
  Grade,
  ItemId,
  KnowledgeId,
  ManualId,
  MinigameKind,
  NpcId,
  OriginId,
  QiyuId,
  QuestId,
  RngState,
  RngStream,
  RunEndKind,
  SlotActivity,
  SlotIndex,
  SpiritRootId,
  TilePos,
  TraitId,
  ZoneId,
} from './primitives.ts';
import type {
  AppraiserBribe,
  CalendarState,
  ExpeditionNodeKind,
  LookRecord,
  PendingSabotage,
  PresentNpc,
  QiyuStatus,
  RivalState,
  StakeoutRecord,
  TraceRecord,
} from './world.ts';

export interface LedgerEntry {
  readonly slot: SlotIndex;
  readonly delta: number;
  readonly reason: string;
  /** Hidden from UI unless the player made the forgery themselves. */
  readonly falsified: boolean;
}

export interface MeritState {
  earned: number;
  spent: number;
  falsified: number;
  ledger: LedgerEntry[];
}

export interface InventoryState {
  items: ItemInstance[];
  nextSeq: number;
  spiritStones: number;
}

export interface SocialState {
  standing: Record<Faction, number>;
  attitude: Record<NpcId, number>;
  /** Positive: they owe you. Negative: you owe them. */
  favors: Record<NpcId, number>;
}

export interface MerchantState {
  stock: ItemInstance[];
  restockedDay: number;
}

export interface WorldState {
  location: { zone: ZoneId; tile: TilePos; facing: Facing };
  flags: FlagId[];
  clues: ClueId[];
  knowledge: KnowledgeId[];
  quests: Record<QuestId, string>;
  /** Per-slot dedupe keys for free-roam interactions; cleared on slot advance. */
  slotKeys: string[];
  traces: TraceRecord[];
  merchants: Record<NpcId, MerchantState>;
  qiyu: Record<QiyuId, QiyuStatus>;
  /** Where every scheduled NPC stands this slot (resolved at slot start, docs/03 §6). */
  present: PresentNpc[];
  /** Rival sabotage waiting to land on the disciple (hidden truth, docs/03 §5.3). */
  sabotage: PendingSabotage[];
  /** Appraisers bought by rivals (hidden truth, docs/06 §4.3). */
  bribes: AppraiserBribe[];
  /** The disciple's stakeout this slot; resolved and cleared at slot end. */
  stakeout: StakeoutRecord | null;
  /** Last free look at an interactable, trace or opponent, keyed by its id (closer looks). */
  looked: Record<string, LookRecord>;
}

export type PendingActivity =
  | {
      readonly kind: 'minigame';
      readonly activity: SlotActivity;
      readonly minigame: MinigameKind | 'inheritance_trial';
      readonly tier: number;
      /** Derived from the 'minigame' stream at commit; the UI session replays from it. */
      readonly seed: RngState;
      readonly context: MinigameContext;
    }
  | {
      readonly kind: 'expedition';
      readonly expedition: ExpeditionId;
      readonly nodes: readonly ExpeditionNodeKind[];
      readonly cursor: number;
      /** A hired ambush replaces the first node's fight (sabotage `hire_ambush`, docs/03 §5.3). */
      readonly ambush: EncounterId | null;
    }
  | { readonly kind: 'inheritance_choice'; readonly qiyu: QiyuId };

export interface RunStats {
  slotsByActivity: Record<SlotActivity, number>;
  bestGrades: Record<MinigameKind, Grade | null>;
  /** Highest tier at which the Practiced Routine requirement was met (0 = never; docs/04 §3.4). */
  practiced: Record<MinigameKind, number>;
  battlesWon: number;
  battlesLost: number;
  countersLanded: number;
  setbacksSuffered: number;
  scrutinyReveals: number;
  timesDeceived: number;
  /** Activity that consumed the previous slot, and how many slots in a row it has run (rest cures, docs/03 §3.2). */
  lastActivity: SlotActivity | null;
  activityStreak: number;
}

export interface RunEndRecord {
  readonly kind: RunEndKind;
  readonly slot: SlotIndex;
  readonly cause: string;
  readonly assessment: AssessmentResult | null;
}

export interface RunSaveState {
  readonly schemaVersion: number;
  readonly runId: string;
  readonly seed: string;
  rng: Record<RngStream, RngState>;
  calendar: CalendarState;
  character: CharacterState;
  inventory: InventoryState;
  merit: MeritState;
  social: SocialState;
  rivals: Record<NpcId, RivalState>;
  world: WorldState;
  pending: PendingActivity | null;
  battle: BattleState | null;
  /** Memory echoes copied in at creation; the run never reads meta afterwards. */
  carriedEchoes: EchoId[];
  stats: RunStats;
  ended: RunEndRecord | null;
}

// ── Meta (Samsara) ───────────────────────────────────────────────────────────
export interface RunSummary {
  readonly runId: string;
  readonly seed: string;
  readonly origin: OriginId;
  readonly root: SpiritRootId;
  readonly end: RunEndKind;
  readonly endedAtSlot: SlotIndex;
  readonly assessmentRank: number | null;
  readonly echoesEarned: readonly EchoId[];
  readonly fateTags: readonly FateTagId[];
  readonly epitaph: string;
}

export interface ReincarnationMetaState {
  readonly schemaVersion: number;
  readonly profileId: string;
  totalRuns: number;
  /** Every echo ever earned (unlock + memory). */
  echoes: EchoId[];
  unlockedOrigins: OriginId[];
  unlockedRoots: SpiritRootId[];
  unlockedTraits: TraitId[];
  heirlooms: ItemId[];
  /** Knowledge available to memory echoes; never applied to a run unless carried. */
  knowledge: KnowledgeId[];
  scriptureFragments: Record<ManualId, number[]>;
  cluesRemembered: ClueId[];
  karma: { virtuous: number; ruthless: number };
  /** Most recent first; capped at META_HISTORY_CAP. */
  history: RunSummary[];
}

/** Choices made on the creation screens; input to core/run/createRun. */
export interface CreationChoices {
  readonly name: string;
  readonly origin: OriginId;
  readonly root: SpiritRootId;
  /** Base elements picked for roots with elementPicks > 0. */
  readonly rootElements: readonly Element[];
  /** Points spent above the base value of 8 per attribute (docs/06 §2.3). */
  readonly attributeSpend: Readonly<Partial<Record<Attribute, number>>>;
  readonly traits: readonly TraitId[];
  readonly carriedEchoes: readonly EchoId[];
  readonly heirloom: ItemId | null;
  readonly seed: string;
}
```

## 11. Commands & Events

`GameCommand` is everything the UI may ask. `DomainEvent` is everything presentation may react to. Events
are firewall-safe: `scrutiny` carries the *perceived* verdict, and battle events carry `shown` intents
only.

<!-- mirror: src/core/schema/commands.ts -->
```ts
/**
 * @module core/schema/commands
 * The State Bridge contract. UI/engine send GameCommands; the pure core reducer
 * returns a new RunSaveState plus DomainEvents that drive rendering, audio and
 * game-feel. Events never carry hidden truth (Perception Firewall).
 * Spec: docs/01 §4 + docs/07 §11.
 */
import type { BattleCommand } from './combat.ts';
import type { MinigameInput } from './cultivation.ts';
import type {
  ArenaId,
  ChoreId,
  ClueId,
  CombatantId,
  CounterOutcome,
  Day,
  DialogueId,
  ElementTag,
  EncounterId,
  ExpeditionId,
  Facing,
  FateTagId,
  Grade,
  InteractableId,
  IntentId,
  ItemId,
  ItemInstanceId,
  ManualId,
  Meridian,
  MinigameKind,
  MoonPhase,
  NpcId,
  QiyuId,
  QuestId,
  RecipeId,
  RunEndKind,
  SetbackKind,
  SlotIndex,
  Stance,
  StatusId,
  TechniqueId,
  Tick,
  TilePos,
  TimeSlot,
  Weather,
  ZoneId,
} from './primitives.ts';
import type { InteractableKind, SabotageMethod } from './world.ts';

export type EquipSlot = 'weapon' | 'relic0' | 'relic1' | 'belt0' | 'belt1' | 'belt2' | 'belt3';
export type StanceSlot = 'technique0' | 'technique1' | 'counter_art' | 'passive';

export type ScrutinyTarget =
  | { readonly kind: 'item'; readonly item: ItemInstanceId }
  | { readonly kind: 'stock'; readonly merchant: NpcId; readonly index: number }
  | { readonly kind: 'interactable'; readonly target: InteractableId }
  | { readonly kind: 'trace'; readonly trace: string }
  | { readonly kind: 'opponent_weapon'; readonly opponent: NpcId };

export type ActivityParams =
  | {
      readonly activity: 'cultivate';
      readonly minigame: 'qi_gathering' | 'body_tempering' | 'meridian_circulation';
      readonly tier: number;
      /** 'still_heart': a Dawn Willpower meditation against Heart Demon, forgoing progress (docs/04 §6.5). */
      readonly purpose: 'train' | 'clear' | 'breakthrough' | 'still_heart';
    }
  | { readonly activity: 'refine_pill'; readonly recipe: RecipeId; readonly herbs: readonly ItemInstanceId[] }
  | { readonly activity: 'study_scripture'; readonly manual: ManualId; readonly copy: ItemInstanceId }
  | { readonly activity: 'sect_chore'; readonly chore: ChoreId }
  | { readonly activity: 'expedition'; readonly expedition: ExpeditionId }
  | { readonly activity: 'formal_spar'; readonly opponent: NpcId }
  | { readonly activity: 'rest' }
  | { readonly activity: 'treatment'; readonly physician: NpcId; readonly setback: SetbackKind }
  | { readonly activity: 'stakeout'; readonly target: InteractableId };

export type GameCommand =
  | { readonly type: 'step'; readonly dir: Facing }
  | { readonly type: 'interact'; readonly target: InteractableId }
  | { readonly type: 'talk'; readonly npc: NpcId }
  | { readonly type: 'choose'; readonly choice: string }
  /** Listen in on a scheduled NPC within EAVESDROP_REACH (docs/03 §6.1). Free, once per NPC per slot. */
  | { readonly type: 'eavesdrop'; readonly npc: NpcId }
  /** Lay evidence (a perceived trace id) against a rival before a judge (docs/03 §5.4). Free. */
  | { readonly type: 'accuse'; readonly judge: NpcId; readonly rival: NpcId; readonly evidence: string }
  | { readonly type: 'scrutinize'; readonly target: ScrutinyTarget }
  | {
      readonly type: 'request_appraisal';
      readonly appraiser: NpcId;
      readonly item: ItemInstanceId;
      readonly payWith: 'spirit_stones' | 'favor';
    }
  | { readonly type: 'buy'; readonly merchant: NpcId; readonly index: number }
  | { readonly type: 'sell'; readonly merchant: NpcId; readonly item: ItemInstanceId }
  | { readonly type: 'equip'; readonly item: ItemInstanceId | null; readonly slot: EquipSlot }
  | {
      readonly type: 'slot_technique';
      readonly stance: Stance;
      readonly slot: StanceSlot;
      readonly technique: TechniqueId | null;
    }
  | { readonly type: 'use_item'; readonly item: ItemInstanceId }
  | { readonly type: 'commit_activity'; readonly params: ActivityParams }
  | { readonly type: 'resolve_minigame'; readonly inputs: readonly MinigameInput[]; readonly endTick: Tick }
  | { readonly type: 'auto_resolve_minigame' }
  | { readonly type: 'expedition_choice'; readonly option: number }
  | { readonly type: 'battle'; readonly command: BattleCommand }
  | { readonly type: 'choose_inheritance'; readonly reward: number }
  | { readonly type: 'abandon_run' };

/** Battle presentation events (hit-stop, shakes, sparks are keyed off these). */
export type BattleEvent =
  | { readonly kind: 'turn_began'; readonly actor: CombatantId }
  | { readonly kind: 'intent_declared'; readonly actor: CombatantId; readonly shown: IntentId }
  | { readonly kind: 'stance_shifted'; readonly actor: CombatantId; readonly stance: Stance; readonly backlash: number }
  | {
      readonly kind: 'technique';
      readonly actor: CombatantId;
      readonly technique: TechniqueId;
      readonly targets: readonly CombatantId[];
    }
  | { readonly kind: 'intent_executed'; readonly actor: CombatantId; readonly intent: IntentId }
  | { readonly kind: 'phantom_revealed'; readonly actor: CombatantId; readonly shown: IntentId }
  | {
      readonly kind: 'counter';
      readonly defender: CombatantId;
      readonly attacker: CombatantId;
      readonly stance: Stance | null;
      readonly outcome: CounterOutcome;
    }
  | {
      readonly kind: 'damage';
      readonly target: CombatantId;
      readonly amount: number;
      readonly posture: number;
      readonly element: ElementTag;
    }
  | { readonly kind: 'posture_broken'; readonly target: CombatantId }
  | { readonly kind: 'interrupted'; readonly target: CombatantId }
  | { readonly kind: 'status'; readonly target: CombatantId; readonly status: StatusId; readonly turns: number }
  | { readonly kind: 'backlash'; readonly target: CombatantId; readonly amount: number }
  | { readonly kind: 'defeated'; readonly target: CombatantId }
  | { readonly kind: 'basic_attack'; readonly actor: CombatantId; readonly target: CombatantId }
  | { readonly kind: 'heal'; readonly target: CombatantId; readonly amount: number }
  | { readonly kind: 'flow'; readonly actor: CombatantId; readonly stacks: number }
  | { readonly kind: 'item_used'; readonly actor: CombatantId; readonly item: ItemId }
  | { readonly kind: 'waited'; readonly actor: CombatantId }
  | { readonly kind: 'turn_skipped'; readonly actor: CombatantId }
  | { readonly kind: 'flee'; readonly actor: CombatantId; readonly success: boolean };

export type PerceivedVerdict = 'genuine' | 'suspicious' | 'flawed';

export type DomainEvent =
  | {
      readonly type: 'slot_advanced';
      readonly from: SlotIndex;
      readonly to: SlotIndex;
      readonly day: Day;
      readonly timeSlot: TimeSlot;
    }
  | { readonly type: 'day_began'; readonly day: Day; readonly moon: MoonPhase; readonly weather: Weather }
  | { readonly type: 'moved'; readonly zone: ZoneId; readonly tile: TilePos; readonly facing: Facing }
  | { readonly type: 'zone_entered'; readonly zone: ZoneId }
  /** A free examine (docs/03 §3.1): public text only; `consumesSlot` marks the ⧗ seal. */
  | {
      readonly type: 'examined';
      readonly target: InteractableId;
      readonly name: string;
      readonly kind: InteractableKind;
      readonly text: string;
      readonly available: boolean;
      readonly consumesSlot: boolean;
    }
  | { readonly type: 'dialogue'; readonly tree: DialogueId; readonly node: string }
  | { readonly type: 'dialogue_closed' }
  /** A look (self) or a paid appraisal: the PERCEIVED verdict and line, never the outcome. */
  | {
      readonly type: 'scrutiny';
      readonly by: 'self' | NpcId;
      /** What was looked at: an item instance, interactable, trace or NPC id. */
      readonly subject: string;
      readonly perceived: PerceivedVerdict;
      readonly text: string;
    }
  /** An eavesdrop: full lines on success, a fragment on failure; `noticed` on a critical failure. */
  | { readonly type: 'eavesdropped'; readonly npc: NpcId; readonly heard: boolean; readonly noticed: boolean; readonly lines: readonly string[] }
  /** A rival's trace became evidence (discovered traces only). */
  | { readonly type: 'trace_found'; readonly trace: string; readonly method: SabotageMethod; readonly actor: NpcId; readonly zone: ZoneId }
  | {
      readonly type: 'traded';
      readonly merchant: NpcId;
      readonly item: ItemId;
      readonly side: 'buy' | 'sell';
      readonly price: number;
      readonly currency: 'spirit_stones' | 'merit';
    }
  /** The judge's ruling on the disciple's accusation. */
  | { readonly type: 'accused'; readonly rival: NpcId; readonly judge: NpcId; readonly upheld: boolean }
  /** Public news: a rival was exposed (by the disciple or the sect), perhaps expelled. */
  | { readonly type: 'rival_exposed'; readonly rival: NpcId; readonly by: 'player' | 'sect'; readonly expelled: boolean }
  | { readonly type: 'item_gained'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'item_lost'; readonly item: ItemId; readonly qty: number }
  | { readonly type: 'currency'; readonly spiritStones: number; readonly merit: number }
  | { readonly type: 'setback'; readonly setback: SetbackKind; readonly amount: number; readonly cause: string }
  /** `meridian` names the channel a meridian_damage cure eased. */
  | { readonly type: 'cured'; readonly setback: SetbackKind; readonly amount: number; readonly meridian?: Meridian }
  /** A skill check rolled outside dialogue (the Dawn still-heart meditation). */
  | { readonly type: 'check'; readonly label: string; readonly passed: boolean }
  | { readonly type: 'cultivation'; readonly gain: number; readonly layer: number; readonly progress: number }
  /** Body Tempering progress (docs/04 §4.2): `stage` 0–5, `progress` toward the next. */
  | { readonly type: 'tempering'; readonly gain: number; readonly stage: number; readonly progress: number }
  | { readonly type: 'bottleneck'; readonly layer: number }
  | { readonly type: 'breakthrough'; readonly layer: number }
  | { readonly type: 'minigame_started'; readonly minigame: MinigameKind | 'inheritance_trial'; readonly tier: number }
  | {
      readonly type: 'minigame_resolved';
      readonly minigame: MinigameKind | 'inheritance_trial';
      readonly grade: Grade;
      readonly score: number;
      readonly catastrophic: boolean;
      /** Taken by the Practiced Routine (no session played). */
      readonly auto: boolean;
      readonly summary: readonly string[];
    }
  | { readonly type: 'battle_started'; readonly encounter: EncounterId; readonly arena: ArenaId }
  | { readonly type: 'battle'; readonly event: BattleEvent }
  | { readonly type: 'battle_ended'; readonly outcome: 'victory' | 'defeat' | 'fled' }
  | { readonly type: 'rumor'; readonly text: string; readonly about: NpcId | null }
  | { readonly type: 'clue_found'; readonly clue: ClueId }
  | { readonly type: 'qiyu_triggered'; readonly qiyu: QiyuId }
  | { readonly type: 'inheritance'; readonly qiyu: QiyuId; readonly reward: number }
  | { readonly type: 'quest'; readonly quest: QuestId; readonly stage: string }
  | { readonly type: 'fate_tag'; readonly tag: FateTagId }
  | { readonly type: 'denied'; readonly reason: string }
  | { readonly type: 'run_ended'; readonly kind: RunEndKind; readonly cause: string };
```

## 12. Content Database

<!-- mirror: src/core/schema/content.ts -->
```ts
/**
 * @module core/schema/content
 * ContentDB: every registry the core reads, injected as a parameter (core never
 * imports src/data). Tests may build a ContentDB from fixtures. Spec: docs/07 §12.
 */
import type {
  CounterMatrix,
  CounterOutcomeDef,
  EncounterDef,
  EnemyDef,
  IntentDef,
  ManualDef,
  StanceDef,
  TechniqueDef,
} from './combat.ts';
import type { FateTagDef, OriginDef, SpiritRootDef, TraitDef } from './character.ts';
import type { AnyMinigameDef, MeridianRuleDef, RealmLayerDef, RecipeDef, SetbackDef } from './cultivation.ts';
import type { ItemDef, QualityTierDef } from './items.ts';
import type {
  AssessmentConfig,
  DaoEchoDef,
  DialogueTree,
  FactionDef,
  KnowledgeDef,
  QuestDef,
} from './narrative.ts';
import type {
  ChoreId,
  ClueId,
  CounterOutcome,
  DialogueId,
  EchoId,
  EncounterId,
  EnemyId,
  ExpeditionId,
  Faction,
  FateTagId,
  IntentId,
  ItemId,
  KnowledgeId,
  ManualId,
  MinigameKind,
  NpcId,
  OriginId,
  QiyuId,
  QualityTier,
  QuestId,
  RecipeId,
  SetbackKind,
  SpiritRootId,
  Stance,
  TechniqueId,
  TraitId,
  ZoneId,
} from './primitives.ts';
import type { ChoreDef, ClueDef, ExpeditionDef, NpcDef, QiyuDef, RivalDef, ZoneDef } from './world.ts';

/** Immutable id-indexed collection. Implementation: core/content/registry.ts. */
export interface Registry<Id extends string, T extends { readonly id: Id }> {
  readonly name: string;
  readonly all: readonly T[];
  has(id: string): id is Id;
  /** Throws a descriptive error for unknown ids (content bugs fail loudly). */
  get(id: Id): T;
  find(id: string): T | undefined;
}

export interface ContentDB {
  readonly roots: Registry<SpiritRootId, SpiritRootDef>;
  readonly origins: Registry<OriginId, OriginDef>;
  readonly traits: Registry<TraitId, TraitDef>;
  readonly fateTags: Registry<FateTagId, FateTagDef>;
  readonly qualityTiers: Registry<QualityTier, QualityTierDef>;
  readonly items: Registry<ItemId, ItemDef>;
  readonly stances: Registry<Stance, StanceDef>;
  readonly counterOutcomes: Registry<CounterOutcome, CounterOutcomeDef>;
  readonly counterMatrix: CounterMatrix;
  readonly techniques: Registry<TechniqueId, TechniqueDef>;
  readonly manuals: Registry<ManualId, ManualDef>;
  readonly intents: Registry<IntentId, IntentDef>;
  readonly enemies: Registry<EnemyId, EnemyDef>;
  readonly encounters: Registry<EncounterId, EncounterDef>;
  readonly realmLayers: readonly RealmLayerDef[];
  readonly minigames: Registry<MinigameKind, AnyMinigameDef>;
  readonly recipes: Registry<RecipeId, RecipeDef>;
  readonly setbacks: Registry<SetbackKind, SetbackDef>;
  readonly meridianRules: readonly MeridianRuleDef[];
  readonly zones: Registry<ZoneId, ZoneDef>;
  readonly npcs: Registry<NpcId, NpcDef>;
  readonly rivals: Registry<NpcId, RivalDef>;
  readonly chores: Registry<ChoreId, ChoreDef>;
  readonly expeditions: Registry<ExpeditionId, ExpeditionDef>;
  readonly qiyu: Registry<QiyuId, QiyuDef>;
  readonly clues: Registry<ClueId, ClueDef>;
  readonly dialogues: Registry<DialogueId, DialogueTree>;
  readonly quests: Registry<QuestId, QuestDef>;
  readonly factions: Registry<Faction, FactionDef>;
  readonly knowledge: Registry<KnowledgeId, KnowledgeDef>;
  readonly echoes: Registry<EchoId, DaoEchoDef>;
  readonly assessment: AssessmentConfig;
}
```

<!-- mirror: src/core/schema/index.ts -->
```ts
/**
 * @module core/schema
 * Barrel for every content/state type. Import types from here:
 *   import type { RunSaveState, ManualDef } from '../core/schema/index.ts';
 */
export * from './primitives.ts';
export * from './rules.ts';
export * from './items.ts';
export * from './combat.ts';
export * from './character.ts';
export * from './cultivation.ts';
export * from './world.ts';
export * from './narrative.ts';
export * from './state.ts';
export * from './commands.ts';
export * from './content.ts';
```

## 13. Presentation: Asset Manifest

These types are engine-only, and the sim never imports them. MVP sprites are TAPA text art
(docs/02 §8.2). Any entry can become a PNG sheet by changing its `SpriteSource`.

<!-- mirror: src/engine/assets/schema.ts -->
```ts
/**
 * @module engine/assets/schema
 * Presentation-only Asset Manifest. The simulation never reads these types;
 * it refers to presentation by opaque keys (SpriteId, ArenaId, prop strings).
 * MVP sprites are text-authored pixel art; any entry can later be swapped for
 * a PNG sprite sheet without touching sim data. Spec: docs/02 §8 + docs/07 §13.
 */
import type { ArenaId, SpriteId, TimeSlot, Weather } from '../../core/schema/primitives.ts';
import type { TerrainKind } from '../../core/schema/world.ts';

export type Vec3 = readonly [x: number, y: number, z: number];
/** CSS hex colour "#rrggbb". */
export type Hex = `#${string}`;

/** One frame: `height` strings of `width` palette keys. '.' is always transparent. */
export type PixelFrame = readonly string[];

export interface PixelArtDef {
  readonly id: SpriteId;
  readonly width: number;
  readonly height: number;
  /** Single-character keys → colour. Key '.' is reserved for transparency. */
  readonly palette: Readonly<Record<string, Hex>>;
  /** Animation name → frames. Every sprite has at least 'idle'. */
  readonly frames: Readonly<Record<string, readonly PixelFrame[]>>;
  readonly fps: number;
  /** Pixel the sprite stands on (feet), from top-left. */
  readonly anchor: { readonly x: number; readonly y: number };
  /** Palette keys rendered emissive (bloom picks them up: lanterns, Qi glow). */
  readonly emissive?: readonly string[];
  /** Generated normal map style (docs/02 §3.3). */
  readonly normals: 'bevel' | 'sphere' | 'flat';
  readonly castsShadow: boolean;
}

export interface SpriteSheetDef {
  readonly id: SpriteId;
  readonly url: string;
  readonly normalUrl?: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly animations: Readonly<Record<string, { readonly row: number; readonly frames: number; readonly fps: number }>>;
  readonly anchor: { readonly x: number; readonly y: number };
  readonly castsShadow: boolean;
}

export type SpriteSource =
  | { readonly kind: 'pixel'; readonly art: PixelArtDef }
  | { readonly kind: 'sheet'; readonly sheet: SpriteSheetDef };

export interface PointLightDef {
  readonly color: Hex;
  readonly intensity: number;
  readonly distance: number;
  /** 0 = steady, 1 = guttering candle. Engine-side noise only (never sim RNG). */
  readonly flicker: number;
}

export interface PropDef {
  readonly id: string;
  readonly sprite?: SpriteId;
  readonly mesh?: {
    readonly shape: 'box' | 'cylinder' | 'roof' | 'plane';
    readonly size: Vec3;
    readonly color: Hex;
  };
  readonly light?: PointLightDef;
  readonly billboard: boolean;
  readonly castsShadow: boolean;
}

export interface LightingPreset {
  readonly slot: TimeSlot;
  readonly sun: { readonly color: Hex; readonly intensity: number; readonly azimuthDeg: number; readonly elevationDeg: number };
  readonly hemi: { readonly sky: Hex; readonly ground: Hex; readonly intensity: number };
  readonly fog: { readonly color: Hex; readonly near: number; readonly far: number };
  readonly lanternMult: number;
  readonly bloom: { readonly intensity: number; readonly threshold: number };
  readonly grade: { readonly hue: number; readonly saturation: number; readonly contrast: number; readonly warmth: number };
}

export interface WeatherVisual {
  readonly weather: Weather;
  readonly particles: 'none' | 'rain' | 'mist' | 'storm';
  readonly fogMult: number;
  readonly sunMult: number;
  readonly lightningFlashes: boolean;
}

export interface CameraShot {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly focusDistance: number;
  readonly bokehScale: number;
}

/**
 * A battle stage as a tiny text-authored map, built by the same column builder
 * as the zone dioramas (docs/02 §3.1, §4). The map's centre is the world
 * origin; one height digit is 0.5 units.
 */
export interface ArenaStage {
  readonly legend: Readonly<Record<string, { readonly terrain: TerrainKind; readonly roof?: string }>>;
  /** `depth` rows (north to south) of `width` legend keys. */
  readonly terrain: readonly string[];
  /** Height digits 0–9, same shape as `terrain`. */
  readonly heights: readonly string[];
}

/** How an arena bends the time-of-day light: the slot still sets colour and strength. */
export interface ArenaLighting {
  readonly sunAzimuthDeg?: number;
  readonly sunElevationDeg?: number;
  /** Lanterns burn at least this bright (an alley lit at every hour). */
  readonly lanternFloor?: number;
}

export interface ArenaDef {
  readonly id: ArenaId;
  readonly name: string;
  readonly biome: 'stone_ring' | 'forest_clearing' | 'back_alley' | 'jade_summit' | 'moon_pool';
  readonly stage: ArenaStage;
  /** Sprite props; `position` is centred world x/z, y is the lift above the ground under it. */
  readonly props: readonly { readonly prop: string; readonly position: Vec3 }[];
  /** World positions per formation slot (allies on the right, enemies on the left). */
  readonly allySlots: readonly Vec3[];
  readonly enemySlots: readonly Vec3[];
  readonly shots: { readonly establishing: CameraShot; readonly command: CameraShot; readonly counter: CameraShot };
  readonly lighting?: ArenaLighting;
  readonly music: 'spar' | 'danger' | 'boss' | 'inheritance';
}

export interface AssetManifest {
  readonly sprites: Readonly<Record<SpriteId, SpriteSource>>;
  readonly props: Readonly<Record<string, PropDef>>;
  readonly arenas: Readonly<Record<ArenaId, ArenaDef>>;
  readonly lighting: Readonly<Record<TimeSlot, LightingPreset>>;
  readonly weather: Readonly<Record<Weather, WeatherVisual>>;
}
```

## 14. Registries & Sample Content (M0)

### 14.1 What is authored now

| File | Status | Content |
|------|--------|---------|
| `src/data/spiritRoots.ts` | **final shape**, tuned at M5 | 7 roots (docs/06 §2.2) |
| `src/data/stances.ts` | **final** | 4 stances, the counter matrix, outcome multipliers (docs/05 §4) |
| `src/data/qualityTiers.ts` | **final** | 5 gear grades (docs/05 §7.3) |
| `src/data/realms.ts` | **final shape**, tuned at M4 | 9 Qi Condensation layers (docs/04 §1) |
| `src/data/index.ts` | M0 | registries built with `createRegistry` |
| `src/data/zones.ts` | M2 | the Bamboo Dormitories and the Outer Courtyard (docs/03 §7) |
| `src/data/techniques.ts`, `manuals.ts`, `intents.ts` | M3 | the disciple's basic set and Counter-Arts, the stance manuals, and every enemy intent. A `telegraph` is a predicate that follows the actor's name ("raises the sabre high…") because the battle log and the HUD print `<name> <telegraph>` (docs/05 §3) |
| `src/data/enemies.ts`, `encounters.ts` | M3 | 6 enemies (sequence, weighted and rules AI) and 8 encounters across the three arenas (docs/05 §9) |
| `src/data/items.ts` | M3, grown at M4 | weapons, talismans, belt pills, herbs (`item.herb_jade_lotus` among them), refined pills (`item.pill_heart_protecting`…) and manual copies, including doctored ones |
| `src/data/minigames.ts` | M4 | the five daily minigames with parameters for tiers 1–5, the MVP grade thresholds and the Practiced Routine (best B at a tier → auto-resolve at C) (docs/04 §3–§5) |
| `src/data/recipes.ts` | M4 | 6 recipes: Qi Gathering, Blood Clotting, Detoxifying, Bone Knitting, Heart Protecting and Meridian Mending pills. Each has heat-curve phases with herb drops, the alchemy it requires and its yields (docs/04 §4.3) |
| `src/data/setbacks.ts` | M4 | the six SetbackDefs with stages, cures (rest, items, treatment with Physician Su or Elder Wen, meditation, Dawn decay) and thresholds, plus the limb rules of meridian damage (docs/04 §6) |
| `src/data/manuals.ts` (M4 part) | M4 | 4 manuals plus the origin's Nameless Fragment (`originGear.ts`), each with a `puzzle` lattice spec (size, givens, glyph set, mastery per solve). Copies may be clean or doctored: `inverted_meridian`, `tampered_line` or `missing_verse` (docs/04 §5.2) |
| `src/data/contentDb.ts` | M1, grows per milestone | composes every registry into the ContentDB core consumes |
| `src/data/samples.ts` | **typed exemplars** | one or more fully specified examples of every content type not yet authored in full. They type-check against the schemas above, prove the DSL can express the design, and serve as templates for the full registries (M4–M7). When a system lands, its entries move to their own file. |

### 14.2 The pending-reference ledger

Samples deliberately reference content that later milestones will author, such as
`manual.drowned_moon_canon` and `npc.elder_wen`. `tests/data/pending.ts` keeps an explicit
`PENDING_REFERENCES` set, which `core/content/validate.ts` checks against the whole ContentDB
(`tests/core/content/validate.test.ts`) and `tests/data/samples.test.ts` against the samples:

- Any id that is neither defined nor in the ledger **fails** the test.
- Any ledger entry that has since been defined **also fails**, so the ledger only shrinks.
- `flag.*` ids are free-form, and `sprite.*` and `arena.*` belong to the engine manifest (checked from M2).

The ledger is the authoring backlog, visible in code.

### 14.3 Registries

<!-- mirror: src/data/index.ts -->
```ts
/**
 * @module data
 * Simulation content registries. Imports only from src/core. `buildContentDB()`
 * (contentDb.ts) composes every registry into the ContentDB core consumes; later
 * milestones (docs/08) replace samples with full content.
 */
import { createRegistry } from '../core/content/registry.ts';
import type {
  CounterOutcome,
  CounterOutcomeDef,
  QualityTier,
  QualityTierDef,
  SpiritRootDef,
  SpiritRootId,
  Stance,
  StanceDef,
} from '../core/schema/index.ts';
import { QUALITY_TIER_DEFS } from './qualityTiers.ts';
import { REALM_LAYERS } from './realms.ts';
import { SPIRIT_ROOTS } from './spiritRoots.ts';
import { COUNTER_MATRIX, COUNTER_OUTCOME_DEFS, STANCE_DEFS } from './stances.ts';

export const roots = createRegistry<SpiritRootId, SpiritRootDef>('roots', SPIRIT_ROOTS);
export const stances = createRegistry<Stance, StanceDef>('stances', STANCE_DEFS);
export const counterOutcomes = createRegistry<CounterOutcome, CounterOutcomeDef>(
  'counterOutcomes',
  COUNTER_OUTCOME_DEFS,
);
export const qualityTiers = createRegistry<QualityTier, QualityTierDef>('qualityTiers', QUALITY_TIER_DEFS);
export const counterMatrix = COUNTER_MATRIX;
export const realmLayers = REALM_LAYERS;
export { buildContentDB } from './contentDb.ts';
```

<!-- mirror: src/data/spiritRoots.ts -->
```ts
/**
 * @module data/spiritRoots
 * Spirit Root archetypes (docs/06 §2.2). Elements are picked at creation for
 * single/dual/tri roots; mottled and variant roots have fixed elements.
 */
import type { SpiritRootDef } from '../core/schema/index.ts';

export const SPIRIT_ROOTS: readonly SpiritRootDef[] = [
  {
    id: 'root.single_heavenly',
    name: 'Heavenly Root',
    hanzi: '天灵根',
    grade: 'single',
    elementPicks: 1,
    fixedElements: [],
    cultivationSpeed: 1.4,
    rootAffinity: 1.35,
    offAffinity: 0.7,
    weaknessMult: 1.2,
    breakthroughTierDelta: 0,
    modifiers: [],
    unlock: { kind: 'base' },
    description:
      'One element, flawlessly pure. Cultivation races ahead and its arts strike hard; every other element sputters, and the element that overcomes it cuts deep.',
  },
  {
    id: 'root.dual',
    name: 'Dual Root',
    hanzi: '双灵根',
    grade: 'dual',
    elementPicks: 2,
    fixedElements: [],
    cultivationSpeed: 1.15,
    rootAffinity: 1.15,
    offAffinity: 0.85,
    weaknessMult: 1.1,
    breakthroughTierDelta: 0,
    modifiers: [],
    unlock: { kind: 'base' },
    description:
      'Two elements in uneasy balance. A generating pair (e.g. Wood→Fire) chains Flow combos; an overcoming pair fights itself but covers more weaknesses.',
  },
  {
    id: 'root.tri',
    name: 'Tri Root',
    hanzi: '三灵根',
    grade: 'tri',
    elementPicks: 3,
    fixedElements: [],
    cultivationSpeed: 0.95,
    rootAffinity: 1.05,
    offAffinity: 0.95,
    weaknessMult: 1.0,
    breakthroughTierDelta: 1,
    modifiers: [],
    unlock: { kind: 'base' },
    description:
      'Three elements: versatile, reaction-rich (Flow bonus +20%), slow to purify. Bottleneck breakthroughs are one tier harder.',
  },
  {
    id: 'root.mottled',
    name: 'Mottled Root',
    hanzi: '杂灵根',
    grade: 'mottled',
    elementPicks: 0,
    fixedElements: ['wood', 'fire', 'earth', 'metal', 'water'],
    cultivationSpeed: 0.75,
    rootAffinity: 1.0,
    offAffinity: 1.0,
    weaknessMult: 1.0,
    breakthroughTierDelta: 2,
    modifiers: [{ target: { kind: 'skill', skill: 'alchemy' }, op: 'add', value: 10 }],
    unlock: { kind: 'base' },
    description:
      '"Trash root" in the eyes of the Stewards. All five elements, none strong: no elemental penalties, Flow chains any order, herbs of every element harmonise (+10 Alchemy). Breakthroughs are brutal.',
  },
  {
    id: 'root.variant_lightning',
    name: 'Thunder Root',
    hanzi: '雷灵根',
    grade: 'variant',
    elementPicks: 0,
    fixedElements: ['lightning', 'wood'],
    cultivationSpeed: 1.25,
    rootAffinity: 1.4,
    offAffinity: 0.8,
    weaknessMult: 1.15,
    breakthroughTierDelta: 0,
    modifiers: [{ target: { kind: 'counter_power', stance: 'sword' }, op: 'mul', value: 1.2 }],
    unlock: { kind: 'origin', origin: 'origin.thunderstruck_woodcutter' },
    description:
      'A mutation of Wood born of a lightning strike. Sword-stance counters crackle (+20%) and chant interrupts also apply Shock.',
  },
  {
    id: 'root.variant_ice',
    name: 'Frost Root',
    hanzi: '冰灵根',
    grade: 'variant',
    elementPicks: 0,
    fixedElements: ['ice', 'water'],
    cultivationSpeed: 1.2,
    rootAffinity: 1.35,
    offAffinity: 0.8,
    weaknessMult: 1.15,
    breakthroughTierDelta: 0,
    modifiers: [{ target: { kind: 'counter_power', stance: 'disrupt' }, op: 'mul', value: 1.2 }],
    unlock: { kind: 'echo', echo: 'echo.drowned_moon_glimpse' },
    description:
      'Water stilled into ice under a drowned moon. Disruption counters bite harder (+20%) and reflected Qi applies Chill.',
  },
  {
    id: 'root.variant_venom',
    name: 'Venom Root',
    hanzi: '毒灵根',
    grade: 'variant',
    elementPicks: 0,
    fixedElements: ['venom', 'earth'],
    cultivationSpeed: 1.15,
    rootAffinity: 1.3,
    offAffinity: 0.85,
    weaknessMult: 1.1,
    breakthroughTierDelta: 0,
    modifiers: [{ target: { kind: 'setback_gain', setback: 'pill_toxicity' }, op: 'mul', value: 0.5 }],
    unlock: { kind: 'echo', echo: 'echo.toxic_communion' },
    description:
      'A body that has eaten too much poison to die of it. Pill toxicity accrues at half rate; Venom techniques apply Poison.',
  },
];
```

<!-- mirror: src/data/stances.ts -->
```ts
/**
 * @module data/stances
 * The four Combat Stances, the counter matrix and outcome multipliers
 * (docs/05 §4). Invariant (tested): each telegraphed intent class has exactly
 * one countering stance and exactly one exposed stance, and vice versa.
 */
import type { CounterMatrix, CounterOutcomeDef, StanceDef } from '../core/schema/index.ts';

export const STANCE_DEFS: readonly StanceDef[] = [
  {
    id: 'sword',
    name: 'Aggressive Strike',
    hanzi: '剑势',
    summary: 'Seize the initiative. Counters chants; crushed by heavy blows.',
    baseCounter: [{ kind: 'interrupt' }, { kind: 'damage', power: 30, element: 'none', scaling: 'attack' }],
    modifiers: [{ target: { kind: 'stance_power', stance: 'sword' }, op: 'mul', value: 1.15 }],
  },
  {
    id: 'guard',
    name: 'Iron Deflect',
    hanzi: '铁壁',
    summary: 'Brace and parry. Turns heavy blows into posture breaks; feints slip past.',
    baseCounter: [
      { kind: 'posture_damage', amount: 35 },
      { kind: 'damage', power: 20, element: 'none', scaling: 'attack' },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'defense' }, op: 'mul', value: 1.2 }],
  },
  {
    id: 'evade',
    name: 'Cloud Footwork',
    hanzi: '云步',
    summary: 'Read and slip. Dodges feints and sweeps into a counter-step; Qi strikes find you.',
    baseCounter: [
      { kind: 'damage', power: 25, element: 'none', scaling: 'attack' },
      { kind: 'hasten', ticks: 150 },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'speed' }, op: 'mul', value: 1.1 }],
  },
  {
    id: 'disrupt',
    name: 'Qi Disruption',
    hanzi: '截脉',
    summary: 'Sever and seal. Reflects Qi techniques; a completed chant floods your open channels.',
    baseCounter: [
      { kind: 'reflect_qi', ratio: 0.5 },
      { kind: 'apply_status', status: 'sealed', turns: 1, chance: 1 },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'qi_attack' }, op: 'mul', value: 1.1 }],
  },
];

/** Rows: incoming intent class. Columns: defender's stance when it lands. */
export const COUNTER_MATRIX: CounterMatrix = {
  heavy: { sword: 'exposed', guard: 'counter', evade: 'mitigate', disrupt: 'neutral' },
  feint: { sword: 'mitigate', guard: 'exposed', evade: 'counter', disrupt: 'neutral' },
  qi: { sword: 'neutral', guard: 'mitigate', evade: 'exposed', disrupt: 'counter' },
  chant: { sword: 'counter', guard: 'mitigate', evade: 'neutral', disrupt: 'exposed' },
  strike: { sword: 'neutral', guard: 'mitigate', evade: 'mitigate', disrupt: 'neutral' },
};

export const COUNTER_OUTCOME_DEFS: readonly CounterOutcomeDef[] = [
  { id: 'counter', label: 'Countered!', damageTakenMult: 0, postureTakenMult: 0, triggersCounterArt: true },
  { id: 'mitigate', label: 'Mitigated', damageTakenMult: 0.5, postureTakenMult: 0.5, triggersCounterArt: false },
  { id: 'neutral', label: '', damageTakenMult: 1, postureTakenMult: 1, triggersCounterArt: false },
  { id: 'exposed', label: 'Exposed!', damageTakenMult: 1.5, postureTakenMult: 2, triggersCounterArt: false },
];
```

<!-- mirror: src/data/qualityTiers.ts -->
```ts
/**
 * @module data/qualityTiers
 * Gear grades (docs/05 §7.3): Cracked → Mortal → Low-Spirit → Mid-Spirit → Peak-Spirit.
 */
import type { QualityTierDef } from '../core/schema/index.ts';

export const QUALITY_TIER_DEFS: readonly QualityTierDef[] = [
  { id: 'cracked', name: 'Cracked', powerMult: 0.8, valueMult: 0.4, frame: 'frame.ash' },
  { id: 'mortal', name: 'Mortal', powerMult: 1.0, valueMult: 1, frame: 'frame.iron' },
  { id: 'low_spirit', name: 'Low-Spirit', powerMult: 1.25, valueMult: 4, frame: 'frame.jade' },
  { id: 'mid_spirit', name: 'Mid-Spirit', powerMult: 1.55, valueMult: 12, frame: 'frame.azure' },
  { id: 'peak_spirit', name: 'Peak-Spirit', powerMult: 1.9, valueMult: 40, frame: 'frame.gold' },
];
```

<!-- mirror: src/data/realms.ts -->
```ts
/**
 * @module data/realms
 * Qi Condensation ladder (docs/04 §1). Every Outer disciple starts at Layer 1.
 * Layers 3, 6 and 9 are bottlenecks: leaving them needs a breakthrough.
 * Cumulative progress: L4 at 470, L6 at 1170, L7 at 1690.
 */
import type { RealmLayerDef } from '../core/schema/index.ts';

export const REALM_LAYERS: readonly RealmLayerDef[] = [
  { realm: 'qi_condensation', layer: 1, label: 'Qi Condensation I', progressToNext: 100, bottleneck: false, hpBonus: 0, qiBonus: 0 },
  { realm: 'qi_condensation', layer: 2, label: 'Qi Condensation II', progressToNext: 150, bottleneck: false, hpBonus: 10, qiBonus: 8 },
  { realm: 'qi_condensation', layer: 3, label: 'Qi Condensation III', progressToNext: 220, bottleneck: true, hpBonus: 20, qiBonus: 16 },
  { realm: 'qi_condensation', layer: 4, label: 'Qi Condensation IV', progressToNext: 300, bottleneck: false, hpBonus: 35, qiBonus: 28 },
  { realm: 'qi_condensation', layer: 5, label: 'Qi Condensation V', progressToNext: 400, bottleneck: false, hpBonus: 50, qiBonus: 40 },
  { realm: 'qi_condensation', layer: 6, label: 'Qi Condensation VI', progressToNext: 520, bottleneck: true, hpBonus: 65, qiBonus: 52 },
  { realm: 'qi_condensation', layer: 7, label: 'Qi Condensation VII', progressToNext: 660, bottleneck: false, hpBonus: 85, qiBonus: 68 },
  { realm: 'qi_condensation', layer: 8, label: 'Qi Condensation VIII', progressToNext: 820, bottleneck: false, hpBonus: 105, qiBonus: 84 },
  { realm: 'qi_condensation', layer: 9, label: 'Qi Condensation IX', progressToNext: 1000, bottleneck: true, hpBonus: 125, qiBonus: 100 },
];
```

### 14.4 Sample content

Each sample is cited by the design docs: the doctored Azure Cloud manual copy (docs/04 §5.2), Steward
Pang's dialogue and *Ledger of Lies* (docs/06 §6.3), and the hidden flaws of forged goods. Content that has
landed lives in its own registry: the Bamboo Dormitories map in `zones.ts` (M2), and the Bandit
Cultivator's habit-punishing AI (docs/05 §5.2) in `enemies.ts` (M3).

<!-- mirror: src/data/samples.ts -->
```ts
/**
 * @module data/samples
 * Representative, type-checked content for every registry that later
 * milestones fill in. Mirrored verbatim in docs/07 §14 and integrity-tested in
 * tests/data/samples.test.ts. When a system lands (docs/08), its SAMPLE_*
 * entries move into that registry's own file and the sample shrinks.
 */
import type {
  AssessmentConfig,
  ChoreDef,
  ClueDef,
  DaoEchoDef,
  DialogueTree,
  ExpeditionDef,
  FactionDef,
  FateTagDef,
  HiddenFlaw,
  ItemDef,
  KnowledgeDef,
  NpcDef,
  OriginDef,
  QiyuDef,
  QuestDef,
  RivalDef,
  TraitDef,
} from '../core/schema/index.ts';

// ── Hidden flaws (scrutiny traps) ────────────────────────────────────────────
export const FLAW_HEAVY_METAL: HiddenFlaw = {
  kind: 'heavy_metal',
  domain: 'alchemical',
  concealment: 45,
  severity: 2,
  consequences: [{ kind: 'setback', setback: 'pill_toxicity', amount: 25, cause: 'cinnabar-laced pill' }],
  tell: 'A faint mirror-sheen of cinnabar under the coating — mercury salts.',
  suspicion: 'The coating is a shade too glossy.',
};

export const FLAW_INVERTED_MERIDIAN: HiddenFlaw = {
  kind: 'inverted_meridian',
  domain: 'scriptural',
  concealment: 55,
  severity: 3,
  consequences: [
    { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'studied an inverted meridian line' },
    { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'liver', cause: 'reversed circulation' },
  ],
  tell: 'Verse seven routes Qi up the Liver channel — the authentic canon sends it down.',
  suspicion: 'The ink of the seventh verse is fresher than the rest.',
};

export const FLAW_POISON_NEEDLE: HiddenFlaw = {
  kind: 'poison_needle',
  domain: 'martial',
  concealment: 50,
  severity: 2,
  consequences: [
    { kind: 'setback', setback: 'injury', amount: 1, cause: 'needle hidden in the sparring hilt' },
    { kind: 'setback', setback: 'pill_toxicity', amount: 15, cause: 'needle venom' },
  ],
  tell: 'A hair-thin needle glints in the hilt wrapping, tip blackened.',
  suspicion: 'The hilt wrapping has been re-tied by someone else’s hand.',
};

// ── Combat ───────────────────────────────────────────────────────────────────
// Moved to their own registries at M3: src/data/intents.ts, enemies.ts,
// encounters.ts, techniques.ts and manuals.ts (docs/05).

// ── Items ────────────────────────────────────────────────────────────────────
export const SAMPLE_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.wpn_outer_sect_sword',
    kind: 'weapon',
    name: 'Outer Sect Iron Sword',
    tier: 'mortal',
    value: 12,
    stackable: false,
    description: 'Standard issue. Balanced, forgettable.',
    tags: ['sect_issue'],
    weaponKind: 'sword',
    power: 12,
    postureDamage: 10,
    element: 'none',
    delayMult: 1.0,
    stanceBonus: { sword: 1.05 },
    modifiers: [],
  },
  {
    id: 'item.talisman_flame',
    kind: 'talisman',
    name: 'Flame Talisman',
    tier: 'mortal',
    value: 15,
    stackable: true,
    description: 'Burn to loose a fire burst at one foe.',
    tags: ['talisman'],
    technique: 'tech.talisman_fireburst',
  },
  {
    id: 'item.relic_moon_drinking_scabbard',
    kind: 'relic',
    name: 'Moon-Drinking Scabbard',
    tier: 'mid_spirit',
    value: 0,
    stackable: false,
    description: 'Bound. Each successful counter restores 8 Qi.',
    tags: ['inheritance', 'bound'],
    modifiers: [{ target: { kind: 'counter_power', stance: 'evade' }, op: 'mul', value: 1.15 }],
    bound: true,
  },
];

// ── Cultivation ──────────────────────────────────────────────────────────────
// Landed at M4 in their own registries: minigames.ts, recipes.ts, setbacks.ts
// (Qi Deviation and the limb rules), and the herbs, pills and manual copies in
// items.ts (docs/04).

// ── Character creation ───────────────────────────────────────────────────────
export const SAMPLE_ORIGINS: readonly OriginDef[] = [
  {
    id: 'origin.fallen_apothecary',
    name: 'Fallen Apothecary Apprentice',
    epithet: 'Ash-Stained Hands',
    description:
      'Your master sold a tainted longevity pill to a magistrate and hanged for it. You know poisons by smell — and the Pill Pavilion knows your face.',
    attributeBonus: { spirit: 2, comprehension: 1 },
    skillBonus: { alchemy: 25, social_perception: 5 },
    startingSpiritStones: 25,
    startingItems: [
      { item: 'item.wpn_rusted_dagger', qty: 1 },
      { item: 'item.herb_dewdrop_grass', qty: 3 },
      { item: 'item.herb_jade_lotus', qty: 1 },
      { item: 'item.manual_outer_sect_sword', qty: 1 },
    ],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.cinnabar_sheen'],
    startingFlags: ['flag.origin_apothecary'],
    standing: { pill_pavilion: -20, gutter_lantern: 10 },
    attitudes: [{ npc: 'npc.pill_master_ouyang', attitude: -25, reason: 'Your master’s disgrace stained her pavilion.' }],
    exclusiveQuests: ['quest.masters_last_recipe'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.desperate_beggar',
    name: 'Desperate Beggar with a Stolen Scroll Fragment',
    epithet: 'Gutter-Born',
    description:
      'You stole a scroll fragment from a dying cultivator in a ditch and talked your way through the Mountain Gate. Nobody vouches for you. Somebody wants that scroll back.',
    attributeBonus: { willpower: 2, agility: 1 },
    skillBonus: { subterfuge: 20, social_perception: 10 },
    startingSpiritStones: 5,
    startingItems: [
      { item: 'item.manual_nameless_fragment', qty: 1 },
      { item: 'item.manual_outer_sect_sword', qty: 1 },
    ],
    startingManuals: ['manual.outer_sect_sword', 'manual.nameless_fragment'],
    startingKnowledge: [],
    startingFlags: ['flag.origin_beggar'],
    standing: { stewardry: -15, gutter_lantern: 20 },
    attitudes: [{ npc: 'npc.ren_jiu', attitude: 20, reason: 'You shared a bridge in the rain, once.' }],
    exclusiveQuests: ['quest.whose_scroll'],
    unlock: { kind: 'base' },
  },
];

export const SAMPLE_TRAITS: readonly TraitDef[] = [
  {
    id: 'trait.keen_nose',
    name: 'Keen Nose',
    description: '+15 to alchemical scrutiny.',
    cost: 2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'alchemical' }, op: 'add', value: 15 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.iron_stomach',
    name: 'Iron Stomach',
    description: 'Pill toxicity accrues 30% slower.',
    cost: 2,
    modifiers: [{ target: { kind: 'setback_gain', setback: 'pill_toxicity' }, op: 'mul', value: 0.7 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.gullible',
    name: 'Gullible',
    description: '−15 to social scrutiny. Refunds 2 points.',
    cost: -2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: -15 }],
    exclusiveWith: ['trait.ledger_eye'],
    unlock: { kind: 'base' },
  },
];

export const SAMPLE_FATE_TAGS: readonly FateTagDef[] = [
  {
    id: 'fate.whistleblower',
    name: 'Whistleblower',
    description: 'You exposed sect corruption. The Stewardry remembers; so do the honest.',
    polarity: 'virtuous',
    modifiers: [{ target: { kind: 'standing_gain', faction: 'stewardry' }, op: 'mul', value: 0.5 }],
    echoOnRunEnd: 'echo.ledger_sight',
  },
];

// ── World ────────────────────────────────────────────────────────────────────
// Zones moved to src/data/zones.ts at M2 (the Bamboo Dormitories and the Outer
// Courtyard); the remaining six zones arrive with M5.

export const SAMPLE_NPCS: readonly NpcDef[] = [
  {
    id: 'npc.steward_pang',
    name: 'Steward Pang Fu',
    hanzi: '庞福',
    title: 'Outer Steward of the Contribution Hall',
    faction: 'stewardry',
    sprite: 'sprite.steward_pang',
    schedule: {
      base: {
        dawn: 'absent',
        morning: { zone: 'zone.contribution_hall', at: { x: 9, y: 4 }, doing: 'tallying merit' },
        afternoon: { zone: 'zone.contribution_hall', at: { x: 9, y: 4 }, doing: 'assigning chores' },
        night: {
          zone: 'zone.black_market',
          at: { x: 18, y: 6 },
          doing: 'drinking alone',
          eavesdrop: {
            check: { label: 'Listen in', skill: 'subterfuge', attribute: 'agility', difficulty: 45, revealOdds: true },
            lines: ['"…the Lan girl pays in silver. Silver doesn’t show up in a ledger, does it?"'],
            effects: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'rumor' }],
          },
        },
      },
      overrides: [
        { when: { kind: 'day_between', min: 29, max: 30 }, slot: 'night', entry: 'absent' },
      ],
    },
    dialogue: 'dlg.steward_pang',
    personality: { greed: 80, honor: 25, ambition: 55, paranoia: 60 },
  },
];

export const SAMPLE_RIVALS: readonly RivalDef[] = [
  {
    id: 'npc.zhao_tiehan',
    archetype: 'Brute',
    root: { grade: 'dual', state: { def: 'root.dual', elements: ['earth', 'metal'] } },
    startLayer: 2,
    startMerit: 40,
    growth: { cultivationPerSlot: [22, 34], meritPerChore: [15, 25], meritPerSpar: [30, 50] },
    combatant: 'enemy.rival_zhao_tiehan',
    weights: {
      cultivate: 30,
      chore: 15,
      alchemy: 0,
      spar: 25,
      expedition: 10,
      bribe: 0,
      sabotage: 10,
      scheme: 0,
      rest: 10,
    },
    sabotage: { aggression: 60, methods: ['spike_blade', 'hire_ambush'], targeting: 'nearest_above' },
    arc: 'quest.spiked_blade',
  },
];

export const SAMPLE_CHORES: readonly ChoreDef[] = [
  {
    id: 'chore.copy_ledgers',
    name: 'Copy the Merit Ledgers',
    zone: 'zone.contribution_hall',
    merit: [20, 30],
    skill: 'social_perception',
    skillXp: 6,
    rumorChance: 0.25,
    available: { kind: 'time_slot', slots: ['morning', 'afternoon'] },
  },
  {
    id: 'chore.martial_forms',
    name: 'Drill the Martial Forms',
    zone: 'zone.outer_courtyard',
    merit: [15, 25],
    skill: 'martial_insight',
    skillXp: 5,
    rumorChance: 0.1,
    minigame: 'body_tempering',
  },
];

export const SAMPLE_EXPEDITIONS: readonly ExpeditionDef[] = [
  {
    id: 'exp.misty_foothills',
    name: 'Misty Foothills',
    minLayer: 1,
    danger: 1,
    nodes: [3, 4],
    table: [
      { kind: 'herbs', weight: 4, effects: [{ kind: 'give_item', item: 'item.herb_dewdrop_grass', qty: 2, source: 'loot' }] },
      { kind: 'beast', weight: 2, encounter: 'enc.boar_thicket', effects: [] },
      { kind: 'ambush', weight: 1, encounter: 'enc.foothill_ambush', effects: [] },
      {
        kind: 'shrine',
        weight: 1,
        check: { label: 'Read the weathered stele', skill: 'scripture_insight', difficulty: 40, revealOdds: true },
        effects: [{ kind: 'clue', clue: 'clue.stele_rubbing' }],
        failEffects: [],
      },
    ],
  },
];

// ── Fortuitous Encounter: The Drowned Moon ───────────────────────────────────
export const SAMPLE_CLUES: readonly ClueDef[] = [
  {
    id: 'clue.sweepers_lament',
    title: 'The Sweeper’s Lament',
    text: '"Three hundred years I’ve swept these steps. The ninth landing weeps on nights the moon is fat and the sky is clean."',
    qiyu: 'qiyu.drowned_moon',
    memorable: true,
  },
  {
    id: 'clue.pavilion_marginalia',
    title: 'Water-Stained Marginalia',
    text: 'In a rotted sword manual: "Seek not the sword. Seek where the moon drinks."',
    qiyu: 'qiyu.drowned_moon',
    memorable: true,
  },
  {
    id: 'clue.stele_rubbing',
    title: 'Stele Rubbing',
    text: 'A constellation, a pool, and the numeral fifteen carved beneath a broken stair.',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'moonlight', amount: 600 },
    memorable: true,
  },
  {
    id: 'clue.silver_scale',
    title: 'Moon-Silvered Scale',
    text: 'Auntie Rong’s “river scale” is cold as frost and smells of the pool beneath the old steps.',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'tolerance', amount: 1 },
    memorable: true,
  },
  {
    id: 'clue.yue_ballad',
    title: 'Ballad of Yue Chenzhou',
    text: '"Mirror the moon, mirror the blade; strike as the water strikes back."',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'preview', amount: 1 },
    memorable: true,
  },
];

export const SAMPLE_QIYU: readonly QiyuDef[] = [
  {
    id: 'qiyu.drowned_moon',
    name: 'Inheritance of the Drowned Moon',
    hanzi: '沉月传承',
    zone: 'zone.mountain_gate',
    spot: [
      { x: 24, y: 3 },
      { x: 25, y: 3 },
    ],
    interactable: 'obj.moon_drinking_pool',
    window: { days: [14, 16], slots: ['night'], weathers: ['clear', 'mist'] },
    guaranteeWindow: true,
    clues: [
      'clue.sweepers_lament',
      'clue.pavilion_marginalia',
      'clue.stele_rubbing',
      'clue.silver_scale',
      'clue.yue_ballad',
    ],
    trial: { strokes: 7, showTicksPerStroke: 40, inputWindowTicks: 18, tolerance: 1, moonlightTicks: 2400 },
    rewards: [
      { kind: 'manual', manual: 'manual.drowned_moon_canon' },
      { kind: 'relic', item: 'item.relic_moon_drinking_scabbard' },
      { kind: 'forbidden_art', technique: 'tech.reflected_moon_counter' },
    ],
    onFail: [
      { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'sword-intent backlash' },
      { kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'the drowned saint’s despair' },
      { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'pericardium', cause: 'sword-intent backlash' },
    ],
    echoOnDiscover: 'echo.drowned_moon_glimpse',
    echoOnSuccess: 'echo.moon_inheritor',
  },
];

// ── Narrative ────────────────────────────────────────────────────────────────
export const SAMPLE_DIALOGUES: readonly DialogueTree[] = [
  {
    id: 'dlg.steward_pang',
    npc: 'npc.steward_pang',
    entries: [
      { when: { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'evidence' }, node: 'confront' },
      { when: { kind: 'all', of: [] }, node: 'greet' },
    ],
    nodes: {
      greet: {
        id: 'greet',
        speaker: 'npc.steward_pang',
        text: 'Merit is earned, disciple. Or… arranged. Which are you here for?',
        scrutiny: {
          domain: 'social',
          concealment: 40,
          reveal: 'His thumb brushes the ledger’s spine — he keeps a second book.',
          suspicion: 'He is too relaxed for a man who counts other people’s futures.',
          deceived: 'A tired functionary, nothing more.',
          onReveal: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'suspected' }],
          onSuspicion: [],
        },
        choices: [
          { id: 'chores', text: 'Assign me a chore.', effects: [], next: null },
          {
            id: 'arrange',
            text: '[50 Spirit Stones] I would like my merit… arranged.',
            enableIf: { kind: 'spirit_stones_at_least', amount: 50 },
            effects: [
              { kind: 'spirit_stones', delta: -50 },
              { kind: 'merit', delta: 80, reason: 'ledger adjustment', falsified: true },
              { kind: 'fate_tag', tag: 'fate.ledger_buyer' },
            ],
            next: 'arranged',
          },
        ],
      },
      arranged: {
        id: 'arranged',
        speaker: 'npc.steward_pang',
        text: 'Ink is such a forgiving substance. Mind the audit on the thirtieth.',
        choices: [],
      },
      confront: {
        id: 'confront',
        speaker: 'player',
        text: 'I have your second ledger, Steward.',
        choices: [
          {
            id: 'expose',
            text: 'Take it to the Assessment Examiner.',
            check: { label: 'Make the charge stick', skill: 'social_perception', attribute: 'willpower', difficulty: 55, revealOdds: true },
            effects: [
              { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'exposed' },
              { kind: 'expose_rival', rival: 'npc.lan_qiuye' },
              { kind: 'fate_tag', tag: 'fate.whistleblower' },
            ],
            next: null,
            fail: { effects: [{ kind: 'standing', faction: 'stewardry', delta: -30 }], next: null },
          },
          {
            id: 'extort',
            text: 'Perhaps we can both keep a secret. For a price.',
            effects: [
              { kind: 'favor', npc: 'npc.steward_pang', delta: 3 },
              { kind: 'fate_tag', tag: 'fate.ruthless' },
            ],
            next: null,
          },
        ],
      },
    },
  },
];

export const SAMPLE_QUESTS: readonly QuestDef[] = [
  {
    id: 'quest.ledger_of_lies',
    name: 'Ledger of Lies',
    giver: null,
    origin: null,
    summary: 'Someone is buying merit from the Contribution Hall. Expose it, exploit it, or join it.',
    deadline: 29,
    stages: [
      { id: 'rumor', journal: 'Pang mentioned “silver that doesn’t show in a ledger.”', onEnter: [], next: [] },
      { id: 'suspected', journal: 'Steward Pang keeps a second ledger.', onEnter: [], next: [] },
      {
        id: 'evidence',
        journal: 'You hold the second ledger. Lan Qiuye’s name is on every page.',
        onEnter: [{ kind: 'give_item', item: 'item.key_second_ledger', qty: 1, source: 'stolen' }],
        next: [],
      },
      {
        id: 'exposed',
        journal: 'The Examiner has the ledger. Lan Qiuye’s falsified merit is void.',
        onEnter: [{ kind: 'standing', faction: 'scripture_pavilion', delta: 10 }],
        next: [],
        terminal: 'success',
      },
    ],
  },
];

export const SAMPLE_FACTIONS: readonly FactionDef[] = [
  {
    id: 'stewardry',
    name: 'The Stewardry',
    hanzi: '管事院',
    leader: 'npc.steward_pang',
    seat: 'zone.contribution_hall',
    description: 'Ledgers, chores, rations and favours. Nothing moves in the Outer Sect without a Steward’s chop.',
    ranks: [
      { atLeast: -50, title: 'Troublemaker', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 0.9 }] },
      { atLeast: 0, title: 'Disciple', perks: [] },
      { atLeast: 30, title: 'Reliable Hand', perks: [{ target: { kind: 'price', market: 'hall' }, op: 'mul', value: 0.9 }] },
      { atLeast: 60, title: 'Steward’s Favourite', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 1.1 }] },
    ],
  },
];

export const SAMPLE_KNOWLEDGE: readonly KnowledgeDef[] = [
  {
    id: 'know.cinnabar_sheen',
    name: 'Cinnabar Sheen',
    kind: 'poison_tell',
    text: 'Mercury salts leave a mirror-gloss under pill coatings.',
    scrutinyBonus: { domain: 'alchemical', flaws: ['heavy_metal'], bonus: 20 },
  },
  {
    id: 'know.azure_cloud_inversion',
    name: 'Azure Cloud Errata',
    kind: 'scripture_pattern',
    text: 'Authentic Azure Cloud verses always send Qi down the Liver channel.',
    scrutinyBonus: { domain: 'scriptural', flaws: ['inverted_meridian'], bonus: 25 },
    manual: 'manual.azure_cloud_breathing',
    prefilledCells: 6,
  },
];

export const SAMPLE_ECHOES: readonly DaoEchoDef[] = [
  {
    id: 'echo.toxic_communion',
    name: 'Toxic Communion',
    kind: 'unlock',
    trigger: 'End a run with toxicity ≥ 90, or die of pill toxicity.',
    grants: [
      { kind: 'root', root: 'root.variant_venom' },
      { kind: 'origin', origin: 'origin.pill_poisoned_orphan' },
    ],
    burden: 0,
  },
  {
    id: 'echo.cinnabar_memory',
    name: 'Memory of Cinnabar',
    kind: 'memory',
    trigger: 'Detect, or be poisoned by, a heavy-metal pill.',
    grants: [{ kind: 'knowledge', knowledge: 'know.cinnabar_sheen' }],
    burden: 1,
  },
];

export const SAMPLE_ASSESSMENT: AssessmentConfig = {
  seats: 3,
  minLayer: 4,
  steps: 99,
  weights: { merit: 1, step: 3, duelWin: 150, layer: 40, endorsement: 100 },
  auditBaseChance: 0.35,
  foundation: { penaltyBelow: 50, penalty: -100, bonusAtLeast: 90, bonus: 50 },
};
```

## 15. Consistency Rules (enforced)

| Rule | Where |
|------|-------|
| Every block in this doc equals its source file | `tests/docs/doc-mirrors.test.ts` |
| Every `src/core/schema/*.ts` and the asset schema is mirrored here | same |
| Registry ids unique and correctly namespaced | `tests/data/integrity.test.ts` |
| Counter matrix total; one counter + one exposed per telegraphed class, and per stance | same |
| Counter-Arts only answer classes they genuinely upgrade (never `exposed`, never already `counter`) | `tests/data/samples.test.ts` |
| Every sample reference resolves or is in the pending ledger | same |
| Assessment config matches core constants (`INNER_SECT_SEATS`, `ASSESSMENT_MIN_LAYER`) | same |
| Core and data import nothing outside the allowlist; no nondeterministic APIs | `tests/architecture/boundaries.test.ts` |
| Core compiles without the DOM library | `tsc -p tsconfig.core.json` |
