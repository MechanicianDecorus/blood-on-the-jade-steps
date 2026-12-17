/**
 * @module data
 * Simulation content registries. Imports only from src/core. Registries not
 * yet authored are filled in by later milestones (docs/08) until `buildContentDB`
 * can return a complete ContentDB.
 */
import { createRegistry } from '../core/content/registry';
import type {
  CounterOutcome,
  CounterOutcomeDef,
  QualityTier,
  QualityTierDef,
  SpiritRootDef,
  SpiritRootId,
  Stance,
  StanceDef,
} from '../core/schema';
import { QUALITY_TIER_DEFS } from './qualityTiers';
import { REALM_LAYERS } from './realms';
import { SPIRIT_ROOTS } from './spiritRoots';
import { COUNTER_MATRIX, COUNTER_OUTCOME_DEFS, STANCE_DEFS } from './stances';

export const roots = createRegistry<SpiritRootId, SpiritRootDef>('roots', SPIRIT_ROOTS);
export const stances = createRegistry<Stance, StanceDef>('stances', STANCE_DEFS);
export const counterOutcomes = createRegistry<CounterOutcome, CounterOutcomeDef>(
  'counterOutcomes',
  COUNTER_OUTCOME_DEFS,
);
export const qualityTiers = createRegistry<QualityTier, QualityTierDef>('qualityTiers', QUALITY_TIER_DEFS);
export const counterMatrix = COUNTER_MATRIX;
export const realmLayers = REALM_LAYERS;
