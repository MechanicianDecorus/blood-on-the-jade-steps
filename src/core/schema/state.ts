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
import type { AssessmentResult, AssessmentState } from './narrative.ts';
import type { ItemInstance } from './items.ts';
import type {
  Attribute,
  ClueId,
  DialogueId,
  Deed,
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
  LookRecord,
  PendingSabotage,
  PresentNpc,
  RivalState,
  StakeoutRecord,
  TraceRecord,
} from './rivals.ts';
import type { CalendarState, ExpeditionNodeKind, QiyuStatus } from './world.ts';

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
  /** Formal spars won (Ring Champion, docs/06 §8.4; since schema 5). */
  sparsWon: number;
  countersLanded: number;
  setbacksSuffered: number;
  scrutinyReveals: number;
  timesDeceived: number;
  /** Activity that consumed the previous slot, and how many slots in a row it has run (rest cures, docs/03 §3.2). */
  lastActivity: SlotActivity | null;
  activityStreak: number;
}

/** The conversation open with an NPC (core/narrative/dialogue.ts). */
export interface OpenDialogue {
  readonly tree: DialogueId;
  node: string;
  /** What the node's passive check told the disciple on entering it (the perceived verdict and line). */
  whisper: { readonly perceived: 'genuine' | 'suspicious' | 'flawed'; readonly text: string } | null;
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
  /** While a conversation is open only `choose`, `end_dialogue` and `abandon_run` are accepted. */
  dialogue: OpenDialogue | null;
  /** Day 30 (docs/06 §7): set at Day 30 Dawn, cleared only by the run's end. */
  assessment: AssessmentState | null;
  /** Memory echoes copied in at creation; the run never reads meta afterwards. */
  carriedEchoes: EchoId[];
  /** Hidden deeds the Wheel reads when the life ends (never perceived; since schema 5). */
  deeds: Deed[];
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
