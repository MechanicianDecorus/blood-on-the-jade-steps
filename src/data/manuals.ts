/**
 * @module data/manuals
 * Cultivation manuals and the techniques they unlock at mastery thresholds
 * (docs/05 §7.1, docs/04 §5.2). The Outer Sect forms give one active per
 * stance at mastery 0; the Azure Cloud canon is the classic doctored
 * black-market copy. Origin manuals live in data/originGear.ts.
 */
import type { ManualDef } from '../core/schema/index.ts';

export const MANUALS: readonly ManualDef[] = [
  {
    id: 'manual.outer_sect_sword',
    name: 'Outer Sect Basic Sword Forms',
    tier: 'mortal',
    element: 'none',
    source: 'sect_hall',
    unlocks: [
      { technique: 'tech.rising_cut', mastery: 0 },
      { technique: 'tech.iron_shoulder', mastery: 0 },
      { technique: 'tech.pommel_seal', mastery: 0 },
      { technique: 'tech.steady_heart', mastery: 20 },
      { technique: 'tech.iron_brace_riposte', mastery: 40 },
      { technique: 'tech.twin_swallow_cut', mastery: 60 },
    ],
    puzzle: { size: 4, givens: 8, glyphs: 'bagua', masteryPerSolve: 20 },
    lore: 'Issued to every Outer disciple on arrival. Dog-eared, annotated by a hundred hands.',
  },
  {
    id: 'manual.azure_cloud_breathing',
    name: 'Azure Cloud Breathing Canon',
    tier: 'low_spirit',
    element: 'water',
    source: 'black_market',
    unlocks: [
      { technique: 'tech.cloud_drift_step', mastery: 0 },
      { technique: 'tech.azure_mist_palm', mastery: 20 },
      { technique: 'tech.tidal_breath', mastery: 30 },
      { technique: 'tech.azure_cloud_counter', mastery: 50 },
    ],
    puzzle: { size: 5, givens: 10, glyphs: 'wuxing', masteryPerSolve: 15 },
    lore: 'Gu Shen sells copies by lantern-light. Whether a copy is honest is another matter.',
  },
];
