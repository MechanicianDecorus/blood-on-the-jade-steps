/**
 * @module data/zones/mountainGate
 * The Mountain Gate & Misty Foothills 山门·雾麓 (docs/03 §7): the gate plaza, the
 * foothill trail (expeditions), the 99 Jade Steps climbing between misted
 * bamboo slopes to the ninth landing, where the Moon-Drinking Pool waits for
 * the Drowned Moon's window (docs/06 §5). South back to the Courtyard.
 */
import type { TileDef, ZoneDef } from '../../core/schema/index.ts';
import { OUTDOOR, exit, legendFor } from './common.ts';

// prettier-ignore
const TERRAIN: readonly string[] = [
  'RRRRRRRRRRRRRRRRRRRRRRRRRRRR',
  'RRRRRRRRRRLLLLLLLLLLLLLLLLLR',
  'RRRRRRRRRRLooOoooooooOoo~~LR',
  'RRRRRRRRRRLoooooooooooooooLR',
  'RRRRRRRRRRLLooooLLLLLLLLLLLR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLooooLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLooooLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLooooLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RBBBBBBBBBBLjjjjLBBBBBBBBBBR',
  'RoooOooooooAooooA,,,,,,,,",,',
  'Roooomooooooooooo,,,m,,,,,,,',
  'Ro"oooooomooooooo,,,,,,,m,,,',
  'RooooooOooooooooooooooOooooR',
  'RRRRRRRRRRRRRooRRRRRRRRRRRRR',
];

// prettier-ignore
const HEIGHTS: readonly string[] = [
  '9999999999999999999999999999',
  '9999999999999999999999999999',
  '9999999999999999999999998899',
  '9999999999999999999999999999',
  '9999999999999999999999999999',
  '9777777777798888977777777779',
  '9777777777798888977777777779',
  '9666666666697777966666666669',
  '9666666666686666866666666669',
  '9555555555576666755555555559',
  '9555555555575555755555555559',
  '9444444444464444644444444449',
  '9444444444454444544444444449',
  '9333333333353333533333333339',
  '9333333333342222433333333339',
  '9222222222222222222222222222',
  '9222222222222222222222222222',
  '9222222222222222222222222222',
  '9222222222222222222222222229',
  '9999999999999229999999999999',
];

const LEGEND = legendFor(TERRAIN, OUTDOOR, {
  A: { terrain: 'flagstone', walkable: false },
  j: { terrain: 'stairs', walkable: true },
} satisfies Record<string, TileDef>);

export const MOUNTAIN_GATE: ZoneDef = {
  id: 'zone.mountain_gate',
  name: 'Mountain Gate',
  hanzi: '山门',
  summary: 'The sect’s great gate over the foothill trail, and the 99 Jade Steps climbing into the mist. Old Bai sweeps them at dawn. On the thirtieth day the Examiner waits at the top.',
  map: { width: 28, height: 20, legend: LEGEND, terrain: TERRAIN, heights: HEIGHTS },

  props: [
    { prop: 'gate_archway', at: { x: 13, y: 15 } },
    { prop: 'stone_lantern', at: { x: 4, y: 15 } },
    { prop: 'stone_lantern', at: { x: 7, y: 18 } },
    { prop: 'stone_lantern', at: { x: 22, y: 18 } },
    { prop: 'stone_marker', at: { x: 26, y: 16 } },
    { prop: 'stone_lantern', at: { x: 13, y: 2 } },
    { prop: 'stone_marker', at: { x: 21, y: 2 } },
    { prop: 'leaf_pile', at: { x: 15, y: 12 } },
    { prop: 'broom', at: { x: 12, y: 9 } },
  ],
  interactables: [
    {
      id: 'obj.gate_archway',
      name: 'Mountain Gate',
      kind: 'examine',
      at: { x: 11, y: 15 },
      examineText: 'Two pillars of green-veined stone under a tiled roof. The plaque reads 玉阶 — the Jade Steps — in the founder’s hand.',
    },
    {
      id: 'obj.gate_jade_steps',
      name: 'The 99 Jade Steps',
      kind: 'activity',
      at: { x: 13, y: 12 },
      activity: 'sect_chore',
      examineText: 'Ninety-nine steps, worn into shallow bowls. On the thirtieth day every disciple climbs them, and the Examiner watches who stumbles. Until then, someone has to sweep them.',
    },
    {
      id: 'obj.gate_foothill_trail',
      name: 'Foothill Trail',
      kind: 'activity',
      at: { x: 26, y: 16 },
      activity: 'expedition',
      examineText: 'The trail drops east into the mist: the foothills, Bandit Ridge, and further down, the Drowned Valley. Set out and the slot is spent.',
    },
    {
      id: 'obj.gate_sentry_post',
      name: 'Sentry Post',
      kind: 'examine',
      at: { x: 4, y: 15 },
      examineText: 'The night sentry’s lantern and a ledger of who went down the mountain, and when they came back.',
    },
    {
      id: 'obj.gate_ninth_stele',
      name: 'Ninth-Landing Stele',
      kind: 'examine',
      at: { x: 21, y: 2 },
      examineText: 'Weathered to a whisper: a constellation and a pool. The numeral beneath has been chipped away by someone in a hurry.',
    },
    {
      id: 'obj.moon_drinking_pool',
      name: 'Moon-Drinking Pool',
      kind: 'qiyu_spot',
      at: { x: 24, y: 2 },
      examineText: 'A still, dark basin on the ninth landing. The water does not ripple when the wind blows.',
    },
  ],
  exits: [exit([{ x: 13, y: 19 }, { x: 14, y: 19 }], 'zone.outer_courtyard', { x: 9, y: 1 }, 's')],
  arena: 'arena.forest_clearing',
  spawn: { x: 13, y: 18 },
  ambience: 'mountain',
};
