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
  StatusId,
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
  /** Fires with every counter landed in `stance` (the Moon-Drinking Scabbard, docs/04 §8.3). */
  readonly onCounter?: RelicCounterRider;
}

/** Restores Qi and cleanses the first afflicting status of `cleanseOne` the bearer carries. */
export interface RelicCounterRider {
  readonly stance: Stance;
  readonly restoreQi: number;
  readonly cleanseOne: readonly StatusId[];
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
  | 'stall'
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
