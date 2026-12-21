/**
 * @module core/schema/rules
 * The content DSL shared by every registry: Modifiers (stat math), Conditions
 * (pure predicates over run state) and Effects (the ONLY way content mutates a run).
 * Spec: docs/07-data-schemas.md §3.
 */
import type { HiddenFlaw, PillRefinement, ProvenanceSource } from './items.ts';
import type { RivalAction } from './rivals.ts';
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
  TechniqueId,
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
  /** Active skill checks of one skill only (Silver Tongue: social checks +10), not looks. */
  | { readonly kind: 'skill_check'; readonly skill: Skill }
  /** Checks marked `intimidation` (Ruthless +10, docs/06 §2.6). */
  | { readonly kind: 'intimidation' }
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
  | { readonly kind: 'price'; readonly market: 'hall' | 'black_market' }
  /** The chance to flee a battle (the lucky copper heirloom, docs/06 §8.4). */
  | { readonly kind: 'flee' };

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
export const QUEST_STATUSES = ['unstarted', 'active', 'success', 'failure', 'neutral'] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];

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
  /** Unstarted, active (a non-terminal stage), or ended in a terminal of that kind. */
  | { readonly kind: 'quest_status'; readonly quest: QuestId; readonly status: QuestStatus }
  | { readonly kind: 'standing_at_least'; readonly faction: Faction; readonly value: number }
  | { readonly kind: 'attitude_at_least'; readonly npc: NpcId; readonly value: number }
  | { readonly kind: 'favor_at_least'; readonly npc: NpcId; readonly value: number }
  | { readonly kind: 'spirit_stones_at_least'; readonly amount: number }
  | { readonly kind: 'merit_at_least'; readonly amount: number }
  | { readonly kind: 'affliction_at_least'; readonly setback: SetbackKind; readonly value: number }
  | { readonly kind: 'rival_exposed'; readonly rival: NpcId }
  /** The rival's last simulated action (rival whereabouts follow what they did, docs/03 §6). */
  | { readonly kind: 'rival_action'; readonly rival: NpcId; readonly actions: readonly RivalAction[] }
  | { readonly kind: 'echo_carried'; readonly echo: EchoId }
  /** The disciple's pact with a rival (public: the rival knows, and so do you). */
  | { readonly kind: 'pact'; readonly rival: NpcId; readonly pact: 'none' | 'allied' | 'betrayed' };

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
  /** Learn one technique outright, with no manual (a forbidden art from an inheritance, docs/04 §8.3). */
  | { readonly kind: 'learn_technique'; readonly technique: TechniqueId }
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
  /** Apply `effects` if `cond` holds now, else `otherwise` (content branches without code). */
  | {
      readonly kind: 'when';
      readonly cond: Condition;
      readonly effects: readonly Effect[];
      readonly otherwise?: readonly Effect[];
    }
  /**
   * Swear, dissolve or break a pact with a rival. Breaking an alliance ('betrayed')
   * earns `fate.oathbreaker` and, for the Ruthless, a Heart Demon stack; an
   * Oathbreaker can swear no new pact (docs/06 §2.6).
   */
  | { readonly kind: 'pact'; readonly rival: NpcId; readonly pact: 'none' | 'allied' | 'betrayed' }
  /**
   * Bought testimony (the Gutter Lantern, docs/06 §5): evidence against a rival, laid
   * at the seller's corner. If the rival has done dirty work it is a discovered
   * trace; if not, only a rumour the disciple senses (it backfires before a judge).
   */
  | { readonly kind: 'testimony'; readonly rival: NpcId }
  | { readonly kind: 'end_run'; readonly reason: RunEndKind; readonly cause: string };
