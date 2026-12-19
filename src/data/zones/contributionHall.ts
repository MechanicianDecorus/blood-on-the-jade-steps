/**
 * @module data/zones/contributionHall
 * The Contribution Hall 贡献堂 (docs/03 §7): Steward Pang's merit counter (the
 * Hall market, merit only, Morning and Afternoon), the ledger archive where
 * `chore.copy_ledgers` uncovers forged lines, the task board. East back to the
 * Courtyard.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B""######################""B',
  'B""#.x..........xxxxxxx.#""B',
  'B""#....................#""B',
  'B""#............xx...xx.#"RB',
  'R""#..xxxxxxx...........#""B',
  'B""#...............x....#""B',
  'B""#....................#""B',
  'B""###########..#########""B',
  'B""oooooooOoooooooooooooo""B',
  'B""ooOooooooooooooooooOooooo',
  'B""oooooooooooOooooooooooooo',
  'B""ooooooooooooooooooooooooo',
  'B""""""""""""""""""""""""""B',
  'B"""""m""""""""""""m""""G""B',
  'BR""G""m""""""""""""""m""""B',
  'B"""""""""""m""""""""""""""B',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '4444444444444444444444444444',
  '4228888888888888888888888224',
  '4228333333333333333333338224',
  '4228333333333333333333338224',
  '4228333333333333333333338244',
  '4228333333333333333333338224',
  '4228333333333333333333338224',
  '4228333333333333333333338224',
  '4228888888888833888888888224',
  '4223333333333333333333333224',
  '4223333333333333333333333333',
  '4223333333333333333333333333',
  '4223333333333333333333333333',
  '4222222222222222222222222224',
  '4222222222222222222222222224',
  '4422222222222222222222222224',
  '4222222222222222222222222224',
  '4444444444444444444444444444',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  '#': { terrain: 'wall', walkable: false, roof: 'hall' },
  '.': { terrain: 'wood_deck', walkable: true, roof: 'hall' },
  x: { terrain: 'wood_deck', walkable: false, roof: 'hall' },
} satisfies Record<string, TileDef>);

export const CONTRIBUTION_HALL: ZoneDef = {
  id: 'zone.contribution_hall',
  name: 'Contribution Hall',
  hanzi: '贡献堂',
  summary: 'Where merit is counted, spent and, some say, arranged. A long counter under a vermilion plaque, the ledger archive behind, the task board on the terrace.',
  map: { width: 28, height: 18, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'wooden_chest', at: { x: 5, y: 2 } },
    { prop: 'ledger_desk', at: { x: 7, y: 5 } },
    { prop: 'ledger_desk', at: { x: 9, y: 5 } },
    { prop: 'ledger_desk', at: { x: 11, y: 5 } },
    { prop: 'scroll_shelf', at: { x: 16, y: 2 } },
    { prop: 'scroll_shelf', at: { x: 18, y: 2 } },
    { prop: 'scroll_shelf', at: { x: 20, y: 2 } },
    { prop: 'scroll_shelf', at: { x: 22, y: 2 } },
    { prop: 'scroll_shelf', at: { x: 16, y: 4 } },
    { prop: 'scroll_shelf', at: { x: 22, y: 4 } },
    { prop: 'copy_desk', at: { x: 19, y: 6 } },
    { prop: 'paper_lantern', at: { x: 14, y: 3 } },
    { prop: 'paper_lantern', at: { x: 4, y: 7 } },
    { prop: 'notice_board', at: { x: 10, y: 9 } },
    { prop: 'stone_lantern', at: { x: 5, y: 10 } },
    { prop: 'stone_lantern', at: { x: 22, y: 10 } },
    { prop: 'incense_burner', at: { x: 14, y: 11 } },
    { prop: 'bamboo_clump', at: { x: 4, y: 15 } },
  ],
  interactables: [
    {
      id: 'obj.ch_merit_counter',
      name: 'Merit Counter',
      kind: 'stall',
      at: { x: 9, y: 5 },
      merchant: 'npc.steward_pang',
      examineText: 'Pills, manual copies and gear, priced in merit, and every purchase is merit the Assessment will not count.',
    },
    {
      id: 'obj.ch_ledger_archive',
      name: 'Ledger Archive',
      kind: 'activity',
      at: { x: 19, y: 2 },
      activity: 'sect_chore',
      examineText: 'Thirty days of merit in thirty bound books. Copying them is a chore; reading them closely is something else.',
    },
    {
      id: 'obj.ch_task_board',
      name: 'Task Board',
      kind: 'examine',
      at: { x: 10, y: 9 },
      examineText: 'Chores by the slot: weeding, copying, drills, the herb carry. Someone has written “ask Feng” under the expedition notices.',
    },
    {
      id: 'obj.ch_donation_box',
      name: 'Merit Censer',
      kind: 'examine',
      at: { x: 14, y: 11 },
      examineText: 'Disciples burn a stick here before an Assessment. The ash is a week deep.',
    },
    {
      id: 'obj.ch_copy_desk',
      name: 'Copyist’s Desk',
      kind: 'examine',
      at: { x: 19, y: 6 },
      examineText: 'Fair copies of the ledgers, drying. The Steward’s seal sits beside them, unattended.',
    },
  ],
  exits: [exit([{ x: 27, y: 10 }, { x: 27, y: 11 }, { x: 27, y: 12 }], 'zone.outer_courtyard', { x: 1, y: 12 }, 'e')],
  arena: 'arena.stone_ring',
  spawn: { x: 25, y: 11 },
  ambience: 'hall',
};
