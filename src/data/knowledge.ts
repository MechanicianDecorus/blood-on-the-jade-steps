/**
 * @module data/knowledge
 * What the disciple can come to know (docs/06 §4.2): tells that add to
 * scrutiny against specific flaws (core/scrutiny/check.ts `knowledgeBonus`),
 * learned from eavesdrops, mentors and books. Moved out of the samples at M5.
 */
import type { KnowledgeDef } from '../core/schema/index.ts';

export const KNOWLEDGE: readonly KnowledgeDef[] = [
  {
    id: 'know.cinnabar_sheen',
    name: 'Cinnabar Sheen',
    kind: 'poison_tell',
    text: 'Mercury salts leave a mirror-gloss under pill coatings.',
    scrutinyBonus: { domain: 'alchemical', flaws: ['heavy_metal'], bonus: 20 },
  },
  {
    id: 'know.azure_cloud_inversion',
    name: 'Azure Cloud Errata',
    kind: 'scripture_pattern',
    text: 'Authentic Azure Cloud verses always send Qi down the Liver channel.',
    scrutinyBonus: { domain: 'scriptural', flaws: ['inverted_meridian'], bonus: 25 },
    manual: 'manual.azure_cloud_breathing',
    prefilledCells: 6,
  },
];
