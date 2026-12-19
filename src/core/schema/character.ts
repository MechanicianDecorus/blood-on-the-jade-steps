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
  /** Afflictions that differ from a clean start (the Pill-Poisoned Orphan). */
  readonly startingAfflictions?: { readonly foundationPurity?: number; readonly toxicity?: number };
  /** Favors owed at the start: positive, they owe you; negative, you owe them. */
  readonly startingFavors?: readonly FavorSeed[];
  readonly unlock: UnlockRule;
}

export interface FavorSeed {
  readonly npc: NpcId;
  readonly favors: number;
}

export interface TraitDef {
  readonly id: TraitId;
  readonly name: string;
  readonly description: string;
  /** Creation point cost; negative = flaw that refunds points. */
  readonly cost: number;
  readonly modifiers: readonly Modifier[];
  readonly exclusiveWith: readonly TraitId[];
  /** Favors owed at the start (Indebted: −2 with Lame Feng). */
  readonly startingFavors?: readonly FavorSeed[];
  /** Knowledge the trait brings (flaw-specific scrutiny bonuses, e.g. Ledger Eye). */
  readonly knowledge?: readonly KnowledgeId[];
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
