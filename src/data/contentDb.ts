/**
 * @module data/contentDb
 * `buildContentDB()`: the one ContentDB every consumer injects into core
 * (reducer, CLI, store, tests). Composes the M0 registries, the typed samples
 * and the content authored since (M3: techniques, manuals, intents, enemies,
 * encounters and combat items; M4: minigames, recipes, setbacks and the
 * cultivation items, each in its own file; M5: the eight zones, sect NPCs,
 * rivals, sabotage methods, chores, expeditions and market goods; M6: origins,
 * traits, fate tags, echoes, factions, quests, dialogue trees, quest items and
 * encounters, and the Assessment; M7: the Drowned Moon Qiyu, its clues and
 * rewards, the twelve echoes and the heirlooms).
 * It grows milestone by milestone (docs/08);
 * `core/content/validate.ts` proves every reference resolves or is pending.
 * Spec: docs/07 §12.
 *
 * Zone order matters: the first zone is where a new run starts (createRun);
 * zones live in src/data/zones.ts since M2.
 */
import { createRegistry } from '../core/content/registry.ts';
import type {
  ChoreId,
  ClueId,
  ContentDB,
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
} from '../core/schema/index.ts';
import { CHORES } from './chores.ts';
import { ASSESSMENT } from './assessment.ts';
import { GUTTER_DIALOGUES } from './dialoguesGutter.ts';
import { HALL_DIALOGUES } from './dialoguesHall.ts';
import { RIVAL_DIALOGUES } from './dialoguesRivals.ts';
import { ECHOES } from './echoes.ts';
import { FACTIONS_DATA } from './factions.ts';
import { FATE_TAGS } from './fateTags.ts';
import { NARRATIVE_ENCOUNTERS } from './narrativeEncounters.ts';
import { ORIGINS } from './origins.ts';
import { CLUES, QIYU } from './qiyu.ts';
import { QUEST_ITEMS } from './questItems.ts';
import { ORIGIN_QUESTS } from './questsOrigin.ts';
import { RIVAL_QUESTS } from './questsRival.ts';
import { TRAITS } from './traits.ts';
import { ENCOUNTERS } from './encounters.ts';
import { ENEMIES } from './enemies.ts';
import { EXPEDITIONS } from './expeditions.ts';
import { HEIRLOOM_ITEMS } from './heirlooms.ts';
import { INHERITANCE_ITEMS, INHERITANCE_MANUALS, INHERITANCE_TECHNIQUES } from './inheritance.ts';
import { INTENTS } from './intents.ts';
import { COMBAT_ITEMS, CULTIVATION_ITEMS } from './items.ts';
import { KNOWLEDGE } from './knowledge.ts';
import { MANUALS } from './manuals.ts';
import { MINIGAMES } from './minigames.ts';
import { SECT_NPCS } from './npcs.ts';
import { RECIPES } from './recipes.ts';
import { ORIGIN_GEAR_ITEMS, ORIGIN_GEAR_MANUALS } from './originGear.ts';
import { QUALITY_TIER_DEFS } from './qualityTiers.ts';
import { REALM_LAYERS } from './realms.ts';
import { RIVAL_ENEMIES, RIVAL_SPARS } from './rivalCombat.ts';
import { RIVAL_NPCS } from './rivalNpcs.ts';
import { RIVALS } from './rivals.ts';
import { SABOTAGE } from './sabotage.ts';
import * as S from './samples.ts';
import { SECT_ITEMS } from './sectItems.ts';
import { MERIDIAN_RULES, SETBACKS } from './setbacks.ts';
import { SPIRIT_ROOTS } from './spiritRoots.ts';
import { TECHNIQUES } from './techniques.ts';
import { COUNTER_MATRIX, COUNTER_OUTCOME_DEFS, STANCE_DEFS } from './stances.ts';
import { ZONES } from './zones.ts';

export function buildContentDB(): ContentDB {
  return {
    roots: createRegistry<SpiritRootId, (typeof SPIRIT_ROOTS)[number]>('roots', SPIRIT_ROOTS),
    origins: createRegistry<OriginId, (typeof ORIGINS)[number]>('origins', ORIGINS),
    traits: createRegistry<TraitId, (typeof TRAITS)[number]>('traits', TRAITS),
    fateTags: createRegistry<FateTagId, (typeof FATE_TAGS)[number]>('fateTags', FATE_TAGS),
    qualityTiers: createRegistry<QualityTier, (typeof QUALITY_TIER_DEFS)[number]>('qualityTiers', QUALITY_TIER_DEFS),
    items: createRegistry<ItemId, (typeof S.SAMPLE_ITEMS)[number]>('items', [
      ...S.SAMPLE_ITEMS,
      ...INHERITANCE_ITEMS,
      ...HEIRLOOM_ITEMS,
      ...ORIGIN_GEAR_ITEMS,
      ...COMBAT_ITEMS,
      ...CULTIVATION_ITEMS,
      ...SECT_ITEMS,
      ...QUEST_ITEMS,
    ]),
    stances: createRegistry<Stance, (typeof STANCE_DEFS)[number]>('stances', STANCE_DEFS),
    counterOutcomes: createRegistry<CounterOutcome, (typeof COUNTER_OUTCOME_DEFS)[number]>(
      'counterOutcomes',
      COUNTER_OUTCOME_DEFS,
    ),
    counterMatrix: COUNTER_MATRIX,
    techniques: createRegistry<TechniqueId, (typeof TECHNIQUES)[number]>('techniques', [...TECHNIQUES, ...INHERITANCE_TECHNIQUES]),
    manuals: createRegistry<ManualId, (typeof MANUALS)[number]>('manuals', [...MANUALS, ...ORIGIN_GEAR_MANUALS, ...INHERITANCE_MANUALS]),
    intents: createRegistry<IntentId, (typeof INTENTS)[number]>('intents', INTENTS),
    enemies: createRegistry<EnemyId, (typeof ENEMIES)[number]>('enemies', [...ENEMIES, ...RIVAL_ENEMIES]),
    encounters: createRegistry<EncounterId, (typeof ENCOUNTERS)[number]>('encounters', [...ENCOUNTERS, ...RIVAL_SPARS, ...NARRATIVE_ENCOUNTERS]),
    realmLayers: REALM_LAYERS,
    minigames: createRegistry<MinigameKind, (typeof MINIGAMES)[number]>('minigames', MINIGAMES),
    recipes: createRegistry<RecipeId, (typeof RECIPES)[number]>('recipes', RECIPES),
    setbacks: createRegistry<SetbackKind, (typeof SETBACKS)[number]>('setbacks', SETBACKS),
    meridianRules: MERIDIAN_RULES,
    zones: createRegistry<ZoneId, (typeof ZONES)[number]>('zones', ZONES),
    npcs: createRegistry<NpcId, (typeof SECT_NPCS)[number]>('npcs', [...SECT_NPCS, ...RIVAL_NPCS]),
    rivals: createRegistry<NpcId, (typeof RIVALS)[number]>('rivals', RIVALS),
    sabotage: SABOTAGE,
    chores: createRegistry<ChoreId, (typeof CHORES)[number]>('chores', CHORES),
    expeditions: createRegistry<ExpeditionId, (typeof EXPEDITIONS)[number]>('expeditions', EXPEDITIONS),
    qiyu: createRegistry<QiyuId, (typeof QIYU)[number]>('qiyu', QIYU),
    clues: createRegistry<ClueId, (typeof CLUES)[number]>('clues', CLUES),
    dialogues: createRegistry<DialogueId, (typeof HALL_DIALOGUES)[number]>('dialogues', [...HALL_DIALOGUES, ...GUTTER_DIALOGUES, ...RIVAL_DIALOGUES]),
    quests: createRegistry<QuestId, (typeof RIVAL_QUESTS)[number]>('quests', [...RIVAL_QUESTS, ...ORIGIN_QUESTS]),
    factions: createRegistry<Faction, (typeof FACTIONS_DATA)[number]>('factions', FACTIONS_DATA),
    knowledge: createRegistry<KnowledgeId, (typeof KNOWLEDGE)[number]>('knowledge', KNOWLEDGE),
    echoes: createRegistry<EchoId, (typeof ECHOES)[number]>('echoes', ECHOES),
    assessment: ASSESSMENT,
  };
}
