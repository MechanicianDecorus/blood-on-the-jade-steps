/**
 * @module data/zones/blackMarket
 * The Back-Alley Black Market 鬼市 (docs/03 §7): lantern stalls that trade only
 * at Night, Auntie Rong's appraisal table (bribable), Lame Feng's corner (where
 * hired thugs brag), and the Steward's wine table in the north alley. North to
 * the Courtyard, west to the Dormitories.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWR,,,RWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,OWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW,,,WWWWWWW',
  'W,,,O,,O,,,,,O,,,O,,,,,,,,,,WW',
  ',,,,,,,,,,,,,,,,,,,,,,,,,,,,,W',
  ',,,,,,,,,,,,,,,,,,,,,,,,,,,,,W',
  'WW~~~~~~,,,~~~~W,,,,,,,,,,,,WW',
  'WWWoooooooooooWW,,,,,,,,,,,OWW',
  'WWWoooooooooPoWW,,,,,,O,,,,,WW',
  'WWWoooooooooooWW,,,,,,,,,,,,WW',
  'WWWoPPooooooooWW,,,,,,,,,,,,WW',
  'WWWoooooooooooWW,,O,,,,,O,,,WW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '666666666666666666662226666666',
  '622222222222222222222222222266',
  '222222222222222222222222222226',
  '222222222222222222222222222226',
  '661111112221111622222222222266',
  '666222222222226622222222222266',
  '666222222222226622222222222266',
  '666222222222226622222222222266',
  '666222222222226622222222222266',
  '666222222222226622222222222266',
  '666666666666666666666666666666',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  W: { terrain: 'wall', walkable: false },
} satisfies Record<string, TileDef>);

export const BLACK_MARKET: ZoneDef = {
  id: 'zone.black_market',
  name: 'Black Market',
  hanzi: '鬼市',
  summary: 'Alleys between the storehouses where lanterns burn after dark. Everything is for sale; nothing is what the cloth says. Auntie Rong appraises, Lame Feng arranges.',
  map: { width: 30, height: 18, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'lantern_stall', at: { x: 4, y: 8 } },
    { prop: 'lantern_stall', at: { x: 7, y: 8 } },
    { prop: 'lantern_stall', at: { x: 13, y: 8 } },
    { prop: 'lantern_stall', at: { x: 17, y: 8 } },
    { prop: 'lantern_stall', at: { x: 27, y: 12 } },
    { prop: 'lantern_stall', at: { x: 18, y: 16 } },
    { prop: 'appraisal_table', at: { x: 22, y: 13 } },
    { prop: 'crate', at: { x: 24, y: 16 } },
    { prop: 'crate', at: { x: 12, y: 13 } },
    { prop: 'crate', at: { x: 4, y: 15 } },
    { prop: 'firewood_stack', at: { x: 5, y: 15 } },
    { prop: 'stone_bench', at: { x: 22, y: 4 } },
    { prop: 'red_lantern', at: { x: 21, y: 2 } },
    { prop: 'red_lantern', at: { x: 10, y: 9 } },
    { prop: 'red_lantern', at: { x: 20, y: 11 } },
    { prop: 'red_lantern', at: { x: 8, y: 13 } },
    { prop: 'paper_lantern', at: { x: 25, y: 14 } },
  ],
  interactables: [
    {
      id: 'obj.bm_stalls',
      name: 'Lantern Stalls',
      kind: 'stall',
      at: { x: 13, y: 8 },
      merchant: 'npc.lame_feng',
      examineText: 'Rare herbs, unregistered manuals, pills with no seal. Night only, Spirit Stones only, and no refunds.',
    },
    {
      id: 'obj.bm_rong_table',
      name: 'Auntie Rong’s Table',
      kind: 'examine',
      at: { x: 22, y: 13 },
      examineText: 'A lamp, a loupe and a bowl of river scales. Auntie Rong will tell you what a thing is worth; whether it is true is another fee.',
    },
    {
      id: 'obj.bm_feng_corner',
      name: 'Lame Feng’s Corner',
      kind: 'examine',
      at: { x: 12, y: 13 },
      examineText: 'Crates nobody owns and a stool nobody else sits on. Jobs, names, forged lines: all for a price.',
    },
    {
      id: 'obj.bm_watch_lantern',
      name: 'Patrol Lantern',
      kind: 'activity',
      at: { x: 2, y: 9 },
      activity: 'sect_chore',
      examineText: 'The sect’s night patrol hangs its lantern here, by the alley mouth, and pretends not to see the stalls.',
    },
    {
      id: 'obj.bm_wine_table',
      name: 'Wine Table',
      kind: 'examine',
      at: { x: 22, y: 4 },
      examineText: 'A stone bench and two cups. One of them is always the Steward’s.',
    },
  ],
  exits: [
    exit([{ x: 20, y: 0 }, { x: 21, y: 0 }, { x: 22, y: 0 }], 'zone.outer_courtyard', { x: 25, y: 18 }, 'n'),
    exit([{ x: 0, y: 9 }, { x: 0, y: 10 }], 'zone.bamboo_dormitories', { x: 26, y: 10 }, 'w'),
  ],
  arena: 'arena.back_alley',
  spawn: { x: 21, y: 1 },
  ambience: 'alley',
};
