/**
 * @module data/manuals
 * Cultivation manuals and the techniques they unlock at mastery thresholds
 * (docs/05 §7.1, docs/04 §5.2). The Outer Sect forms give one active per
 * stance at mastery 0; the Azure Cloud canon is the classic doctored
 * black-market copy. M4 adds two more Outer-Sect texts of other elements and
 * stances (Ember Palm: fire, Disruption; Rooted Mountain: earth, Iron
 * Deflect). Lattice givens are tuned so verses, not givens, carry the
 * deduction (docs/04 §5.2). Origin manuals live in data/originGear.ts.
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
    puzzle: { size: 4, givens: 6, glyphs: 'bagua', masteryPerSolve: 20 },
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
    puzzle: { size: 5, givens: 8, glyphs: 'wuxing', masteryPerSolve: 15 },
    lore: 'Gu Shen sells copies by lantern-light. Whether a copy is honest is another matter.',
  },
  {
    id: 'manual.ember_palm_sutra',
    name: 'Ember Palm Sutra',
    tier: 'mortal',
    element: 'fire',
    source: 'sect_hall',
    unlocks: [
      { technique: 'tech.ember_palm', mastery: 0 },
      { technique: 'tech.banked_fire', mastery: 25 },
      { technique: 'tech.cinder_seal_riposte', mastery: 50 },
    ],
    puzzle: { size: 6, givens: 12, glyphs: 'bagua', masteryPerSolve: 20 },
    lore: 'A fire-hall primer: eight trigrams arranged around a stove. Students burn their palms by the second week.',
  },
  {
    id: 'manual.rooted_mountain_stance',
    name: 'Rooted Mountain Stance',
    tier: 'mortal',
    element: 'earth',
    source: 'sect_hall',
    unlocks: [
      { technique: 'tech.mountain_shoulder', mastery: 0 },
      { technique: 'tech.rooted_stance', mastery: 25 },
      { technique: 'tech.landslide_riposte', mastery: 50 },
    ],
    puzzle: { size: 4, givens: 4, glyphs: 'wuxing', masteryPerSolve: 25 },
    lore: 'Four elements, four lines, one instruction repeated forty ways: do not move.',
  },
];
