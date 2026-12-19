/**
 * @module data/zones/scripturePavilion
 * The Scripture Pavilion 藏经阁 (docs/03 §7): shelves of manual copies (where
 * Gu Shen's doctored ink is found), the copy desk, Elder Wen's upper floor and
 * the scholars' garden with the rotted manual and its marginalia. East back to
 * the Courtyard.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B""####################""""B',
  'B""#............luuuyu#"""RB',
  'B""#.xxxx..xxxx.luuuuu#""""B',
  'B""#............luuuuu#"m""B',
  'B""#.xxxx..xxxx.luuuuu#""""B',
  'B"m#............lll+ll#""""B',
  'B""#..x..x............#""""B',
  'B""#..................#""m"B',
  'R""#########..#########""""B',
  'B""oOooooooooooooooooOo""""B',
  'B""oooooooooooooooooooo,,,,,',
  'B""~~~~~~~""""""""""""",,,,,',
  'B""~wwwww~""""""OO""""",,,,,',
  'B""~wwwww~""m""""""""""""""B',
  'B""~wwwww~"""m""""""O""""""B',
  'B""~~~~~~~""""""""""""""R""B',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '4444444444444444444444444444',
  '4228888888888888888888822224',
  '4228333333333333655555822244',
  '4228333333333333655555822224',
  '4228333333333333655555822224',
  '4228333333333333655555822224',
  '4228333333333333666366822224',
  '4228333333333333333333822224',
  '4228333333333333333333822224',
  '4228888888883388888888822224',
  '4223333333333333333333322224',
  '4223333333333333333333322222',
  '4221111111222222222222222222',
  '4221000001222222222222222222',
  '4221000001222222222222222224',
  '4221000001222222222222222224',
  '4221111111222222222222224224',
  '4444444444444444444444444444',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  '#': { terrain: 'wall', walkable: false, roof: 'pavilion' },
  '.': { terrain: 'wood_deck', walkable: true, roof: 'pavilion' },
  x: { terrain: 'wood_deck', walkable: false, roof: 'pavilion' },
  l: { terrain: 'wood_deck', walkable: false, roof: 'pavilion' },
  u: { terrain: 'wood_deck', walkable: true, roof: 'pavilion' },
  y: { terrain: 'wood_deck', walkable: false, roof: 'pavilion' },
  '+': { terrain: 'stairs', walkable: true, roof: 'pavilion' },
} satisfies Record<string, TileDef>);

export const SCRIPTURE_PAVILION: ZoneDef = {
  id: 'zone.scripture_pavilion',
  name: 'Scripture Pavilion',
  hanzi: '藏经阁',
  summary: 'A cedar hall of shelved copies that smells of ink and mildew. Elder Wen keeps the upper floor; the scholars’ garden behind has a pond and a bench where no one reads.',
  map: { width: 28, height: 18, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'scroll_shelf', at: { x: 5, y: 3 } },
    { prop: 'scroll_shelf', at: { x: 7, y: 3 } },
    { prop: 'scroll_shelf', at: { x: 11, y: 3 } },
    { prop: 'scroll_shelf', at: { x: 13, y: 3 } },
    { prop: 'scroll_shelf', at: { x: 5, y: 5 } },
    { prop: 'scroll_shelf', at: { x: 7, y: 5 } },
    { prop: 'scroll_shelf', at: { x: 11, y: 5 } },
    { prop: 'scroll_shelf', at: { x: 13, y: 5 } },
    { prop: 'copy_desk', at: { x: 6, y: 7 } },
    { prop: 'copy_desk', at: { x: 9, y: 7 } },
    { prop: 'appraisal_table', at: { x: 20, y: 2 } },
    { prop: 'paper_lantern', at: { x: 10, y: 4 } },
    { prop: 'paper_lantern', at: { x: 18, y: 7 } },
    { prop: 'stone_lantern', at: { x: 4, y: 10 } },
    { prop: 'stone_lantern', at: { x: 21, y: 10 } },
    { prop: 'stone_bench', at: { x: 16, y: 13 } },
    { prop: 'stone_marker', at: { x: 20, y: 15 } },
    { prop: 'bamboo_clump', at: { x: 24, y: 16 } },
  ],
  interactables: [
    {
      id: 'obj.sp_shelves',
      name: 'Manual Shelves',
      kind: 'activity',
      at: { x: 7, y: 3 },
      activity: 'study_scripture',
      examineText: 'Copies of copies, each stamped with the Pavilion seal. Study a manual you carry; the shelves lend the quiet.',
    },
    {
      id: 'obj.sp_copy_desk',
      name: 'Copy Desk',
      kind: 'activity',
      at: { x: 6, y: 7 },
      activity: 'sect_chore',
      examineText: 'Brushes, ink stones and a stack of fading sutras. Copying them is merit, slowly.',
    },
    {
      id: 'obj.sp_upper_floor',
      name: 'Upper Floor',
      kind: 'examine',
      at: { x: 19, y: 6 },
      examineText: 'Elder Wen’s floor: inner-sect canons behind a lacquered rail. A permit, or the Elder’s nod, is needed to read up here.',
    },
    {
      id: 'obj.sp_wen_desk',
      name: 'Elder Wen’s Desk',
      kind: 'examine',
      at: { x: 20, y: 2 },
      examineText: 'A brush rest carved like a sleeping crane. Elder Wen judges manuals here in the mornings.',
    },
    {
      id: 'obj.sp_rotted_manual',
      name: 'Rotted Manual',
      kind: 'examine',
      at: { x: 16, y: 13 },
      examineText: 'A sword manual left out in the rain and never collected. Most pages are pulp; a few margins are not.',
      check: {
        domain: 'scriptural',
        concealment: 35,
        reveal: 'Beneath the water stains, in a different hand: “Seek not the sword. Seek where the moon drinks.”',
        suspicion: 'There is writing in the margins, too faded to read in this light.',
        deceived: 'Pulp and mildew. Whatever it taught is gone.',
        onReveal: [{ kind: 'clue', clue: 'clue.pavilion_marginalia' }],
        onSuspicion: [],
      },
    },
  ],
  exits: [exit([{ x: 27, y: 11 }, { x: 27, y: 12 }], 'zone.outer_courtyard', { x: 1, y: 7 }, 'e')],
  arena: 'arena.stone_ring',
  spawn: { x: 24, y: 12 },
  ambience: 'library',
};
