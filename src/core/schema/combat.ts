/**
 * @module core/schema/combat
 * Party-ready turn-based combat: stances, the counter matrix, techniques,
 * manuals, enemy intents (telegraphs), encounters and runtime battle state.
 * MVP content is solo; every structure is N-vs-M. Spec: docs/05 + docs/07 §5.
 */
import type { StanceLoadout } from './character.ts';
import type { RelicCounterRider } from './items.ts';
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
  /** Passives: modifiers that also hold outside battle while slotted in any stance (Still Water Heart). */
  readonly outOfCombat?: readonly Modifier[];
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
  /** Equipped relics that answer a counter (since M7; absent = none). */
  counterRiders?: RelicCounterRider[];
  /** Added to the flee chance (the lucky copper; since M7; absent = 0). */
  fleeBonus?: number;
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
