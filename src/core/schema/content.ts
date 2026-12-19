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
import type { RivalDef, SabotageMethod, SabotageMethodDef } from './rivals.ts';
import type {
  ChoreDef,
  ClueDef,
  ExpeditionDef,
  NpcDef,
  QiyuDef,
  ZoneDef,
} from './world.ts';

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
  /** One entry per sabotage method (docs/03 §5.3). */
  readonly sabotage: Readonly<Record<SabotageMethod, SabotageMethodDef>>;
}
