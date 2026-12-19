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
  /**
   * As the Martial Forms chore, merit is paid too. `ascent`: the final hold of the
   * Jade Steps on Day 30 (docs/06 §7.3): every prompt a hold, no tempering paid.
   */
  | { readonly kind: 'body_tempering'; readonly chore: ChoreId | null; readonly ascent?: boolean }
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
