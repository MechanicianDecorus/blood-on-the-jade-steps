/**
 * @module data
 * Simulation content registries. Imports only from src/core. `buildContentDB()`
 * (contentDb.ts) composes every registry into the ContentDB core consumes; later
 * milestones (docs/08) replace samples with full content.
 */
import { createRegistry } from '../core/content/registry.ts';
import type {
  CounterOutcome,
  CounterOutcomeDef,
  QualityTier,
  QualityTierDef,
  SpiritRootDef,
  SpiritRootId,
  Stance,
  StanceDef,
} from '../core/schema/index.ts';
import { QUALITY_TIER_DEFS } from './qualityTiers.ts';
import { REALM_LAYERS } from './realms.ts';
import { SPIRIT_ROOTS } from './spiritRoots.ts';
import { COUNTER_MATRIX, COUNTER_OUTCOME_DEFS, STANCE_DEFS } from './stances.ts';

export const roots = createRegistry<SpiritRootId, SpiritRootDef>('roots', SPIRIT_ROOTS);
export const stances = createRegistry<Stance, StanceDef>('stances', STANCE_DEFS);
export const counterOutcomes = createRegistry<CounterOutcome, CounterOutcomeDef>(
  'counterOutcomes',
  COUNTER_OUTCOME_DEFS,
);
export const qualityTiers = createRegistry<QualityTier, QualityTierDef>('qualityTiers', QUALITY_TIER_DEFS);
export const counterMatrix = COUNTER_MATRIX;
export const realmLayers = REALM_LAYERS;
export { buildContentDB } from './contentDb.ts';
