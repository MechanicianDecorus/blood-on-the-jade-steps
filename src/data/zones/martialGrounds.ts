/**
 * @module data/zones/martialGrounds
 * The Martial Grounds 演武场 (docs/03 §7): a raised sparring ring, Instructor
 * Kuang's referee platform and war drum, weapon racks on the north terrace
 * (where Zhao Tiehan's spiked-blade oil is found), wooden dummies for the
 * Martial Forms chore. West back to the Courtyard.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BB,oooOOooooOooooOoooOOoooo,BB',
  'BB,oooooooooooooooooooooomo,BB',
  'RB,ooooooooooooooooooooomoo,BB',
  'BB,,,,,,,,,,,,,,,,,,,,,,,,,,RB',
  'BB,,,,,,,,LLLLLLLLLL,,,,,,,,BB',
  'BB,,,,,,,,LooooooooL,,P,,P,,BB',
  'BB,,Dddd,,LooooooooL,,,,,,,,BB',
  ',,,,dddd,,=ooooooooL,,,,,,,,BB',
  ',,,,dddd,,=ooooooooL,,,,,,,,BR',
  'BB,,dddd,,LooooooooL,,P,,P,,BB',
  'BB,,,,,,,,LooooooooL,,,,,,,,BB',
  'BB,,,,,,,,LLLL==LLLL,,,,,,,,BB',
  'BR~,,,,,,P,,,,,,,,,,P"""""""BB',
  'BB~,,rrrrrrrr,,,,,,,,""m""""RB',
  'BB,,,rrrrrrrr,,,,,,,,"""""m"BB',
  'BBmm,,,,,,,,,,,,,,,,,"""""""BB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '444444444444444444444444444444',
  '442333333333333333333333333244',
  '442333333333333333333333333244',
  '442333333333333333333333333244',
  '442222222222222222222222222244',
  '442222222255555555552222222244',
  '442222222254444444452222222244',
  '442233332254444444452222222244',
  '222233332224444444452222222244',
  '222233332224444444452222222244',
  '442233332254444444452222222244',
  '442222222254444444452222222244',
  '442222222255552255552222222244',
  '441222222222222222222222222244',
  '441222222222222222222222222244',
  '442222222222222222222222222244',
  '442222222222222222222222222244',
  '444444444444444444444444444444',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  D: { terrain: 'wood_deck', walkable: false },
  r: { terrain: 'packed_earth', walkable: true },
} satisfies Record<string, TileDef>);

export const MARTIAL_GROUNDS: ZoneDef = {
  id: 'zone.martial_grounds',
  name: 'Martial Grounds',
  hanzi: '演武场',
  summary: 'Packed earth and a raised stone ring, the clack of wooden swords from dawn to dusk. Instructor Kuang referees from his platform; the weapon racks stand under the north eaves.',
  map: { width: 30, height: 18, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'weapon_rack', at: { x: 6, y: 1 } },
    { prop: 'weapon_rack', at: { x: 7, y: 1 } },
    { prop: 'weapon_rack', at: { x: 22, y: 1 } },
    { prop: 'sect_banner', at: { x: 12, y: 1 } },
    { prop: 'sect_banner', at: { x: 17, y: 1 } },
    { prop: 'crate', at: { x: 21, y: 1 } },
    { prop: 'drum', at: { x: 4, y: 7 } },
    { prop: 'training_post', at: { x: 22, y: 6 } },
    { prop: 'training_post', at: { x: 25, y: 6 } },
    { prop: 'training_post', at: { x: 22, y: 10 } },
    { prop: 'training_post', at: { x: 25, y: 10 } },
    { prop: 'stone_lantern', at: { x: 9, y: 13 } },
    { prop: 'stone_lantern', at: { x: 20, y: 13 } },
    { prop: 'red_lantern', at: { x: 10, y: 5 } },
    { prop: 'red_lantern', at: { x: 19, y: 5 } },
    { prop: 'bamboo_clump', at: { x: 27, y: 13 } },
    { prop: 'leaf_pile', at: { x: 24, y: 15 } },
  ],
  interactables: [
    {
      id: 'obj.mg_sparring_ring',
      name: 'Sparring Ring',
      kind: 'activity',
      at: { x: 14, y: 8 },
      activity: 'formal_spar',
      examineText: 'Chalk lines scuffed to ghosts. A formal spar is refereed, recorded, and worth merit to the winner.',
    },
    {
      id: 'obj.mg_weapon_rack',
      name: 'Weapon Racks',
      kind: 'examine',
      at: { x: 6, y: 1 },
      examineText: 'Practice blades in a row, edges dulled by regulation. Anyone may take one down; anyone may put one back.',
    },
    {
      id: 'obj.mg_dummies',
      name: 'Wooden Dummies',
      kind: 'activity',
      at: { x: 22, y: 6 },
      activity: 'sect_chore',
      examineText: 'Iron-banded posts worn smooth at chest height. Drilling the Martial Forms here earns merit, and bruises.',
    },
    {
      id: 'obj.mg_referee_stand',
      name: 'Referee’s Platform',
      kind: 'examine',
      at: { x: 4, y: 7 },
      examineText: 'A war drum and a ledger of bouts. Kuang strikes the drum once for a start, twice for a foul, never three times.',
    },
    {
      id: 'obj.mg_sand_strip',
      name: 'Raked Sand',
      kind: 'examine',
      at: { x: 8, y: 14 },
      examineText: 'Footwork drills raked flat each evening. Every morning there are new prints; some go nowhere near the ring.',
    },
  ],
  exits: [exit([{ x: 0, y: 8 }, { x: 0, y: 9 }], 'zone.outer_courtyard', { x: 27, y: 11 }, 'w')],
  arena: 'arena.stone_ring',
  spawn: { x: 3, y: 9 },
  ambience: 'martial',
};
