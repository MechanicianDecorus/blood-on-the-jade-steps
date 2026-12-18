/**
 * @module data/zones/herbGarden
 * The Spirit Herb Garden & Alchemy Shed 灵药园 (docs/03 §7): Pill Master
 * Ouyang's shed and cauldron apron, terraced herb beds across the irrigation
 * channel (where Mo Xianling's adulterant leaves mismatched soil), Mo's
 * afternoon stall and the compost heap. West back to the Courtyard.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BB#########"~,,,,,,,,,,,,,,"BB',
  'BB#.x...x.#"~,HHHHH,HHHHH,,"BB',
  'BR#.......#"~,HHHHH,HHHHH,,"BB',
  'BB#x......#"d,,,,,,,,,,,,,,"BB',
  'BB#.......#"~,,,,,,,,,,,,,,"RB',
  'BB####.####"~,HHHHH,HHHHH,,"BB',
  'BBoooooooooo~,HHHHH,HHHHH,,"BB',
  'BBooOoooOooo~,,,,,,,,,,,,,,"BB',
  'BBoooooooooo~,,,,,,,,,,,,,,"BB',
  'BBoooooooooo~,HHHHH,HHHHH,,"BB',
  'BB""""""""""~,HHHHH,HHHHH,,"RB',
  ',,"m""""""G"~,,,,,,,,,,,,,,"BB',
  ',,"""G""""""d""""""""""m""""BB',
  'BB""""m"""""~"""SS""""""""""BB',
  'BB"""""""m""~""""""m"""""PP"BR',
  'BB""""""""""~"m"""""""""""""BB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '444444444444444444444444444444',
  '446666666662122222222222222244',
  '446333333362122222222222222244',
  '446333333362122222222222222244',
  '446333333362222222222222222244',
  '446333333362122222222222222244',
  '446666366662122222222222222244',
  '443333333333122222222222222244',
  '443333333333122222222222222244',
  '443333333333122222222222222244',
  '443333333333122222222222222244',
  '442222222222122222222222222244',
  '222222222222122222222222222244',
  '222222222222222222222222222244',
  '442222222222122222222222222244',
  '442222222222122222222222222244',
  '442222222222122222222222222244',
  '444444444444444444444444444444',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  '#': { terrain: 'wall', walkable: false, roof: 'alchemy_shed' },
  '.': { terrain: 'wood_deck', walkable: true, roof: 'alchemy_shed' },
  x: { terrain: 'wood_deck', walkable: false, roof: 'alchemy_shed' },
  H: { terrain: 'moss', walkable: false },
  S: { terrain: 'grass', walkable: false },
} satisfies Record<string, TileDef>);

export const HERB_GARDEN: ZoneDef = {
  id: 'zone.herb_garden',
  name: 'Spirit Herb Garden',
  hanzi: '灵药园',
  summary: 'Terraced beds of spirit herbs fed by a stone channel, the Alchemy Shed’s cauldrons smoking on their apron, and Mo Xianling’s stall under a willow in the afternoons.',
  map: { width: 30, height: 18, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'herb_cabinet', at: { x: 4, y: 2 } },
    { prop: 'appraisal_table', at: { x: 8, y: 2 } },
    { prop: 'firewood_stack', at: { x: 3, y: 4 } },
    { prop: 'cauldron', at: { x: 4, y: 8 } },
    { prop: 'cauldron', at: { x: 8, y: 8 } },
    { prop: 'herb_bed', at: { x: 15, y: 3 } },
    { prop: 'herb_bed', at: { x: 17, y: 3 } },
    { prop: 'herb_bed', at: { x: 21, y: 3 } },
    { prop: 'herb_bed', at: { x: 23, y: 3 } },
    { prop: 'herb_bed', at: { x: 15, y: 7 } },
    { prop: 'herb_bed', at: { x: 17, y: 7 } },
    { prop: 'herb_bed', at: { x: 21, y: 7 } },
    { prop: 'herb_bed', at: { x: 23, y: 7 } },
    { prop: 'herb_bed', at: { x: 15, y: 11 } },
    { prop: 'herb_bed', at: { x: 17, y: 11 } },
    { prop: 'herb_bed', at: { x: 21, y: 11 } },
    { prop: 'herb_bed', at: { x: 23, y: 11 } },
    { prop: 'garden_stall', at: { x: 16, y: 14 } },
    { prop: 'compost_heap', at: { x: 25, y: 15 } },
    { prop: 'paper_lantern', at: { x: 6, y: 6 } },
    { prop: 'stone_lantern', at: { x: 11, y: 11 } },
    { prop: 'bamboo_clump', at: { x: 5, y: 13 } },
    { prop: 'bamboo_clump', at: { x: 10, y: 12 } },
  ],
  interactables: [
    {
      id: 'obj.hg_herb_beds',
      name: 'Herb Beds',
      kind: 'activity',
      at: { x: 16, y: 2 },
      activity: 'sect_chore',
      examineText: 'Cloud-ear, dewdrop grass, a row of jade lotus under gauze. Weeding is honest work, and the Pill Master counts the rows.',
    },
    {
      id: 'obj.hg_cauldron',
      name: 'Alchemy Cauldrons',
      kind: 'activity',
      at: { x: 4, y: 8 },
      activity: 'refine_pill',
      examineText: 'Bronze bellies blackened by a thousand fires. One is reserved for the Pill Master; the other is anyone’s.',
    },
    {
      id: 'obj.hg_mo_stall',
      name: 'Mo’s Garden Stall',
      kind: 'stall',
      at: { x: 16, y: 14 },
      merchant: 'npc.mo_xianling',
      examineText: 'Bundled herbs on a willow-shaded trestle, priced in Spirit Stones. Mo Xianling keeps it open in the afternoons.',
    },
    {
      id: 'obj.hg_ouyang_table',
      name: 'Pill Master’s Table',
      kind: 'stall',
      at: { x: 8, y: 2 },
      merchant: 'npc.pill_master_ouyang',
      examineText: 'Scales, a loupe, a dish of cinnabar, and a box of Calm-Heart Incense. Ouyang Qin appraises pills and herbs here, and never for free.',
    },
    {
      id: 'obj.hg_compost',
      name: 'Compost Heap',
      kind: 'examine',
      at: { x: 25, y: 15 },
      examineText: 'Spent dregs and pulled weeds steaming in the sun. Whatever goes in here is hard to find again.',
    },
    {
      id: 'obj.hg_irrigation',
      name: 'Irrigation Channel',
      kind: 'examine',
      at: { x: 12, y: 7 },
      examineText: 'Snowmelt from the peaks, cold enough to ache. The beds downstream grow greener than the beds up.',
    },
  ],
  exits: [exit([{ x: 0, y: 12 }, { x: 0, y: 13 }], 'zone.outer_courtyard', { x: 28, y: 18 }, 'w')],
  arena: 'arena.forest_clearing',
  spawn: { x: 3, y: 13 },
  ambience: 'garden',
};
