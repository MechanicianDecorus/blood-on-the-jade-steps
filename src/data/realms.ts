/**
 * @module data/realms
 * Qi Condensation ladder (docs/04 §1). Every Outer disciple starts at Layer 1.
 * Layers 3, 6 and 9 are bottlenecks: leaving them needs a breakthrough.
 * Cumulative progress: L4 at 470, L6 at 1170, L7 at 1690.
 */
import type { RealmLayerDef } from '../core/schema/index.ts';

export const REALM_LAYERS: readonly RealmLayerDef[] = [
  { realm: 'qi_condensation', layer: 1, label: 'Qi Condensation I', progressToNext: 100, bottleneck: false, hpBonus: 0, qiBonus: 0 },
  { realm: 'qi_condensation', layer: 2, label: 'Qi Condensation II', progressToNext: 150, bottleneck: false, hpBonus: 10, qiBonus: 8 },
  { realm: 'qi_condensation', layer: 3, label: 'Qi Condensation III', progressToNext: 220, bottleneck: true, hpBonus: 20, qiBonus: 16 },
  { realm: 'qi_condensation', layer: 4, label: 'Qi Condensation IV', progressToNext: 300, bottleneck: false, hpBonus: 35, qiBonus: 28 },
  { realm: 'qi_condensation', layer: 5, label: 'Qi Condensation V', progressToNext: 400, bottleneck: false, hpBonus: 50, qiBonus: 40 },
  { realm: 'qi_condensation', layer: 6, label: 'Qi Condensation VI', progressToNext: 520, bottleneck: true, hpBonus: 65, qiBonus: 52 },
  { realm: 'qi_condensation', layer: 7, label: 'Qi Condensation VII', progressToNext: 660, bottleneck: false, hpBonus: 85, qiBonus: 68 },
  { realm: 'qi_condensation', layer: 8, label: 'Qi Condensation VIII', progressToNext: 820, bottleneck: false, hpBonus: 105, qiBonus: 84 },
  { realm: 'qi_condensation', layer: 9, label: 'Qi Condensation IX', progressToNext: 1000, bottleneck: true, hpBonus: 125, qiBonus: 100 },
];
