/**
 * @module data/expeditions
 * The three expeditions down the foothill trail (docs/03 §8.1). Node kinds are
 * drawn at commit (on 'world') and shown as a path of glyphs; outcomes are not.
 * A node with a `check` rolls it (skillCheck, 'npc' stream) for `effects` or
 * `failEffects`; a node with an `encounter` starts that fight. A hired ambush
 * (docs/03 §5.3) replaces the first node.
 *
 *   exp.misty_foothills   L1  danger 1  3–4 nodes  herbs, beasts, the stele
 *   exp.bandit_ridge      L3  danger 3  4 nodes    ambushes, stolen goods, wanderer duels
 *   exp.drowned_valley    L5  danger 4  4–5 nodes  ruins, shrines (Heart Demon risk), rare herbs
 */
import type { ExpeditionDef } from '../core/schema/index.ts';

export const EXPEDITIONS: readonly ExpeditionDef[] = [
  {
    id: 'exp.misty_foothills',
    name: 'Misty Foothills',
    minLayer: 1,
    danger: 1,
    nodes: [3, 4],
    table: [
      {
        kind: 'herbs',
        weight: 4,
        check: { label: 'Tell spirit herbs from weeds', skill: 'alchemy', difficulty: 35, revealOdds: true },
        effects: [
          { kind: 'give_item', item: 'item.herb_dewdrop_grass', qty: 3, source: 'loot' },
          { kind: 'give_item', item: 'item.herb_yellow_earth_ginseng', qty: 1, source: 'loot' },
        ],
        failEffects: [{ kind: 'give_item', item: 'item.herb_dewdrop_grass', qty: 1, source: 'loot' }],
      },
      { kind: 'beast', weight: 2, encounter: 'enc.boar_thicket', effects: [] },
      { kind: 'ambush', weight: 1, encounter: 'enc.foothill_ambush', effects: [] },
      {
        kind: 'shrine',
        weight: 1,
        check: { label: 'Read the weathered stele', skill: 'scripture_insight', difficulty: 40, revealOdds: true },
        effects: [{ kind: 'clue', clue: 'clue.stele_rubbing' }],
        failEffects: [],
      },
      {
        kind: 'wanderer',
        weight: 1,
        check: { label: 'Haggle with a herb-picker', skill: 'social_perception', difficulty: 35, revealOdds: true },
        effects: [{ kind: 'spirit_stones', delta: 8 }],
        failEffects: [{ kind: 'spirit_stones', delta: 2 }],
      },
    ],
  },
  {
    id: 'exp.bandit_ridge',
    name: 'Bandit Ridge',
    minLayer: 3,
    danger: 3,
    nodes: [4, 4],
    table: [
      { kind: 'ambush', weight: 4, encounter: 'enc.foothill_ambush', effects: [] },
      {
        kind: 'ruins',
        weight: 2,
        check: { label: 'Search the bandits’ cache', skill: 'subterfuge', attribute: 'agility', difficulty: 45, revealOdds: true },
        effects: [
          { kind: 'spirit_stones', delta: 25 },
          { kind: 'give_item', item: 'item.mat_bandit_token', qty: 2, source: 'loot' },
        ],
        failEffects: [
          { kind: 'spirit_stones', delta: 6 },
          { kind: 'setback', setback: 'injury', amount: 1, cause: 'a tripwire in the bandits’ cache' },
        ],
      },
      { kind: 'wanderer', weight: 2, encounter: 'enc.rogue_chanter', effects: [] },
      { kind: 'beast', weight: 1, encounter: 'enc.boar_thicket', effects: [] },
      {
        kind: 'herbs',
        weight: 1,
        check: { label: 'Gather ridge herbs', skill: 'alchemy', difficulty: 40, revealOdds: true },
        effects: [
          { kind: 'give_item', item: 'item.herb_iron_bark', qty: 2, source: 'loot' },
          { kind: 'give_item', item: 'item.herb_cinnabar_root', qty: 1, source: 'loot' },
        ],
        failEffects: [{ kind: 'give_item', item: 'item.herb_iron_bark', qty: 1, source: 'loot' }],
      },
    ],
  },
  {
    id: 'exp.drowned_valley',
    name: 'Drowned Valley',
    minLayer: 5,
    danger: 4,
    nodes: [4, 5],
    table: [
      {
        kind: 'ruins',
        weight: 3,
        check: { label: 'Decipher the drowned inscriptions', skill: 'scripture_insight', difficulty: 50, revealOdds: true },
        effects: [
          { kind: 'give_item', item: 'item.mat_ruin_shard', qty: 2, source: 'loot' },
          { kind: 'manual_mastery', manual: 'manual.nameless_fragment', amount: 10 },
          // A moon-silvered scale in the silt, cold as the pool it came from (docs/04 §8.1).
          { kind: 'clue', clue: 'clue.silver_scale' },
        ],
        failEffects: [{ kind: 'give_item', item: 'item.mat_ruin_shard', qty: 1, source: 'loot' }],
      },
      {
        kind: 'shrine',
        weight: 2,
        check: { label: 'Kneel at the drowned shrine', attribute: 'willpower', difficulty: 50, revealOdds: true },
        effects: [
          { kind: 'cure', setback: 'heart_demon', amount: 1 },
          { kind: 'cultivation', amount: 40 },
        ],
        failEffects: [{ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'voices under the water' }],
      },
      {
        kind: 'herbs',
        weight: 2,
        check: { label: 'Wade for rare herbs', skill: 'alchemy', difficulty: 50, revealOdds: true },
        effects: [
          { kind: 'give_item', item: 'item.herb_jade_lotus', qty: 2, source: 'loot' },
          { kind: 'give_item', item: 'item.herb_frost_moss', qty: 2, source: 'loot' },
        ],
        failEffects: [{ kind: 'give_item', item: 'item.herb_frost_moss', qty: 1, source: 'loot' }],
      },
      { kind: 'beast', weight: 2, encounter: 'enc.boar_thicket', effects: [] },
      { kind: 'ambush', weight: 1, encounter: 'enc.alley_needle', effects: [] },
    ],
  },
];
