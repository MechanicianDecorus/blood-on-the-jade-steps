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
