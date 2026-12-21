/**
 * @module core/schema/narrative
 * cRPG layer: skill & scrutiny checks, dialogue trees, quests, factions,
 * knowledge, Dao Echoes (Samsara) and the Inner Sect Assessment.
 * Spec: docs/06 + docs/07 §9.
 */
import type {
  ArenaId,
  Attribute,
  Day,
  DialogueId,
  EchoId,
  Faction,
  Grade,
  HiddenFlawKind,
  ItemId,
  KnowledgeId,
  ManualId,
  NpcId,
  OriginId,
  QiyuId,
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
  /** Show the computed success odds before committing (hidden on social checks for the Tone-Deaf). */
  readonly revealOdds: boolean;
  /** An intimidation: Ruthless and Cold Eyes add to it (docs/06 §2.6). */
  readonly intimidation?: boolean;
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
  /**
   * An official faction's leader endorses one Assessment candidate (docs/06 §5): the
   * disciple, if they asked at `AssessmentConfig.endorsementStanding`, else the protégé.
   * The Gutter Lantern cannot endorse; it sells testimony instead.
   */
  readonly endorses: boolean;
  /** Whom the leader endorses when the disciple has not earned it; lost if they are exposed or expelled. */
  readonly protege: NpcId | null;
}

// ── Knowledge & Samsara ──────────────────────────────────────────────────────
export type KnowledgeKind =
  | 'poison_tell'
  | 'forgery_tell'
  | 'ambush_tell'
  | 'passphrase'
  | 'scripture_pattern'
  | 'clue_memory'
  /** What the body remembers of a past life (the Jade Steps' hold, docs/06 §8.4). */
  | 'body_memory';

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
  /** Ascent steps a remembered climb holds at the Assessment (Steps Remembered, docs/06 §8.4). */
  readonly holdBonus?: number;
}

export type EchoGrant =
  | { readonly kind: 'origin'; readonly origin: OriginId }
  | { readonly kind: 'root'; readonly root: SpiritRootId }
  | { readonly kind: 'trait'; readonly trait: TraitId }
  | { readonly kind: 'heirloom'; readonly item: ItemId }
  | { readonly kind: 'knowledge'; readonly knowledge: KnowledgeId }
  /** Every memorable clue of a Qiyu, known from Day 1 (Moon Inheritor, docs/06 §8.4). */
  | { readonly kind: 'clues'; readonly qiyu: QiyuId };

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
  /** The rest of the Dawn audit (docs/06 §7.2). */
  readonly audit: {
    /** Added per entry for a candidate tagged `fate.ledger_buyer`. */
    readonly ledgerBuyerBonus: number;
    /** Added per entry once a whistleblower has exposed the Stewardry. */
    readonly whistleblowerBonus: number;
    /** Subtracted per favor Steward Pang owes the candidate. */
    readonly perFavorOwed: number;
    readonly minChance: number;
    /** Rivals' falsified merit is audited in entries of this size. */
    readonly rivalEntry: number;
    /** A caught candidate whose falsified total reaches this is disqualified and expelled. */
    readonly expelAt: number;
  };
  /** The final hold at the top of the Jade Steps (docs/06 §7.3). */
  readonly holdBonus: Readonly<Record<Grade, number>>;
  /** Standing at which an official faction's leader will endorse the disciple (docs/06 §5). */
  readonly endorsementStanding: number;
  /** Candidates seeded into the Afternoon bracket (1v8, 2v7, …). */
  readonly bracketSize: number;
  readonly arena: ArenaId;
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
  /** Layer ≥ minLayer and not expelled at Dawn; the ineligible only watch. */
  readonly eligible: boolean;
  /** Caught by the audit with too much forged merit: expelled from the sect. */
  readonly disqualified: boolean;
  readonly score: number;
}

export interface AssessmentResult {
  readonly entries: readonly AssessmentEntry[];
  readonly promoted: readonly Candidate[];
  /** 1-based rank in `entries` (disqualified and ineligible candidates rank last). */
  readonly playerRank: number;
}

/** Day 30's four slots, one phase each (docs/06 §7). */
export const ASSESSMENT_PHASES = ['dawn', 'morning', 'afternoon', 'night'] as const;
export type AssessmentPhase = (typeof ASSESSMENT_PHASES)[number];

/** One candidate through Day 30 (core/narrative/assessment.ts). Hidden truth: `falsified`, `entries`. */
export interface AssessmentCandidateState {
  readonly candidate: Candidate;
  /** Layer ≥ minLayer and not expelled when Day 30 dawned. */
  readonly eligible: boolean;
  readonly layer: number;
  /** Net merit, falsified credits included until the audit catches them. */
  merit: number;
  /** Falsified merit carried into the audit. */
  readonly falsified: number;
  /** Ledger entries the audit examines (rivals: falsified ÷ rivalEntry, rounded up). */
  readonly entries: number;
  /** Entries the audit caught; any catch voids every falsified credit. */
  caught: number;
  /** Merit taken by the audit: the void plus a penalty equal to the falsified total. */
  penalty: number;
  disqualified: boolean;
  /** Steps climbed (null until the Morning). */
  steps: number | null;
  foundationAdjust: number;
  endorsements: number;
  duelWins: number;
}

export interface BracketMatch {
  /** 0 quarter-finals, 1 semi-finals, 2 the final. */
  readonly round: number;
  /** Null: a bye. */
  readonly a: Candidate | null;
  readonly b: Candidate | null;
  winner: Candidate | null;
}

export interface AssessmentState {
  phase: AssessmentPhase;
  candidates: AssessmentCandidateState[];
  /** The disciple's final hold on the steps (null until resolved). */
  hold: Grade | null;
  /** The Afternoon bracket, round by round (empty until seeded). */
  bracket: BracketMatch[];
  /** The round being fought: −1 before seeding, bracket rounds after the last. */
  round: number;
  /** Index into `bracket` of the disciple's duel while it is fought. */
  duel: number | null;
  result: AssessmentResult | null;
}
