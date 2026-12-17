/**
 * @module data/qualityTiers
 * Gear grades (docs/05 §7.3): Cracked → Mortal → Low-Spirit → Mid-Spirit → Peak-Spirit.
 */
import type { QualityTierDef } from '../core/schema/index.ts';

export const QUALITY_TIER_DEFS: readonly QualityTierDef[] = [
  { id: 'cracked', name: 'Cracked', powerMult: 0.8, valueMult: 0.4, frame: 'frame.ash' },
  { id: 'mortal', name: 'Mortal', powerMult: 1.0, valueMult: 1, frame: 'frame.iron' },
  { id: 'low_spirit', name: 'Low-Spirit', powerMult: 1.25, valueMult: 4, frame: 'frame.jade' },
  { id: 'mid_spirit', name: 'Mid-Spirit', powerMult: 1.55, valueMult: 12, frame: 'frame.azure' },
  { id: 'peak_spirit', name: 'Peak-Spirit', powerMult: 1.9, valueMult: 40, frame: 'frame.gold' },
];
