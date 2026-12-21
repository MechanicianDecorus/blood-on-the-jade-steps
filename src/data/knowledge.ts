/**
 * @module data/knowledge
 * What the disciple can come to know (docs/06 §4.2): tells that add to
 * scrutiny against specific flaws (core/scrutiny/check.ts `knowledgeBonus`),
 * learned from eavesdrops, mentors and books. Moved out of the samples at M5;
 * M6 adds what origins, traits, quests and echoes teach; M7 the scars and the
 * steps that memory echoes carry from a past life.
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
  {
    id: 'know.duelist_eye',
    name: 'Duelist’s Eye',
    kind: 'ambush_tell',
    text: 'A blade that has been tampered with sits wrong in the rack: too clean at the guard, too dull at the tip.',
    scrutinyBonus: { domain: 'martial', flaws: ['poison_needle', 'weakened_blade'], bonus: 15 },
  },
  {
    id: 'know.clan_seal_cuts',
    name: 'Clan Seal Cuts',
    kind: 'forgery_tell',
    text: 'Every genuine Lan seal has a nick in the lower stroke, where the first cutter’s chisel slipped. Forgers fix it.',
    scrutinyBonus: { domain: 'social', flaws: ['forged_seal'], bonus: 20 },
  },
  {
    id: 'know.ledger_columns',
    name: 'Ledger Columns',
    kind: 'forgery_tell',
    text: 'Honest books drift. Forged ones balance to the copper, because the forger knew where they were going.',
    scrutinyBonus: { domain: 'social', flaws: ['falsified_entry', 'forged_seal'], bonus: 20 },
  },
  {
    id: 'know.grey_chalk',
    name: 'Grey Chalk',
    kind: 'poison_tell',
    text: 'Quarry chalk bulks a herb’s weight and kills its essence. It leaves a dry squeak between the fingers.',
    scrutinyBonus: { domain: 'alchemical', flaws: ['adulterant'], bonus: 20 },
  },
  {
    id: 'know.gutter_cant',
    name: 'Gutter Cant',
    kind: 'passphrase',
    text: '“Nine rats, one sack” gets you a seat at any fire below the Black Market’s third lantern.',
    scrutinyBonus: { domain: 'social', flaws: ['falsified_entry'], bonus: 10 },
  },
  // ── Carried by memory echoes (M7, docs/06 §8.4) ─────────────────────────────
  {
    id: 'know.ambush_scars',
    name: 'Ambush Scars',
    kind: 'ambush_tell',
    text: 'You died once to a coated needle and a blade sawn half through. Your skin remembers how they glint.',
    scrutinyBonus: { domain: 'martial', flaws: ['poison_needle', 'weakened_blade'], bonus: 20 },
  },
  {
    id: 'know.steps_remembered',
    name: 'The Steps Remembered',
    kind: 'body_memory',
    text: 'Your legs have climbed all ninety-nine before. At the last ten they know where to rest the weight.',
    holdBonus: 5,
  },
];
