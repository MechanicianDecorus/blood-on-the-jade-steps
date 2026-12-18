/**
 * @module core/schema/rivals
 * The rival simulation (docs/03 §5): rival profiles and state, the seven
 * sabotage methods, traces (evidence), pending sabotage on the disciple and
 * bought appraisers; plus the slot-scoped world records of M5 (who stands
 * where, the stakeout, the disciple's looks). Spec: docs/03 §5–§6, docs/07 §8.
 */
import type { RootState } from './character.ts';
import type { HiddenFlaw } from './items.ts';
import type { ScrutinyCheckDef } from './narrative.ts';
import type {
  EncounterId,
  EnemyId,
  IntRange,
  InteractableId,
  NpcId,
  QuestId,
  Ratio,
  RootGrade,
  SlotIndex,
  TilePos,
  ZoneId,
} from './primitives.ts';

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

/**
 * How one sabotage method plays out (docs/03 §5.3): where its trace lies, how
 * it is found, and what it does. One entry per method in `ContentDB.sabotage`.
 */
export interface SabotageMethodDef {
  readonly method: SabotageMethod;
  readonly name: string;
  /** Where the trace lies; `bribe_appraiser` uses the bought appraiser's table instead. */
  readonly site: InteractableId;
  /**
   * How the disciple can find the trace: a look at the site (scrutinize, stakeout),
   * an eavesdrop in the site's zone, or a chore that `uncovers` the method.
   */
  readonly via: 'look' | 'eavesdrop' | 'chore';
  /** The trace's scrutiny check; a rival's paranoia/5 is added to its concealment. */
  readonly check: ScrutinyCheckDef;
  /** Flaws planted on the disciple's things (one is drawn per planting). */
  readonly flaws?: readonly HiddenFlaw[];
  /** Pending uses on the disciple (purchases, a copy, an expedition), and for how many days. */
  readonly uses?: number;
  readonly days?: number;
  /** `false_rumor`: standing lost with one faction. */
  readonly standing?: number;
  /** `ledger_forgery` and bribes: falsified merit the actor gains. */
  readonly falsified?: IntRange;
  /** `hire_ambush`: the fight that replaces the first expedition node. */
  readonly encounter?: EncounterId;
  /** Spirit Stones the actor spends (bribes, hired thugs), when they have them. */
  readonly cost?: number;
  /** Chance the sect catches the actor in the act (an exposure without the disciple). */
  readonly caught: Ratio;
  /** What it does to a RIVAL target. */
  readonly vsRival: { readonly injury?: number; readonly progress?: number; readonly merit?: number };
}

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
    /** Never sabotages unless the disciple betrayed a pact with them (Ren Jiu, docs/06 §6.1). */
    readonly onlyIfBetrayed?: boolean;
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
