/**
 * @module engine/assets/arenaSummit
 * The Jade Summit (docs/03 §5.4, docs/06 §7, docs/02 §4): where Day 30's
 * Afternoon bracket is fought. A jade-paved court on the mountain's crown; behind
 * it a grand flight of jade steps climbs to the elders' dais, where Examiner Yan
 * sits between the sect's elders under a sweeping roof. Petals fall through crisp
 * daylight. The stage is deeper than the others (24 × 20) so the dais and the
 * steps sit behind the same formations: the court's sunken centre takes the
 * front rows and its raised flanks the back.
 */
import type { ArenaStage, CameraShot, Hex, Vec3 } from './schema.ts';
import type { TerrainKind } from '../../core/schema/world.ts';

export const JADE_SUMMIT_STAGE: ArenaStage = {
  legend: {
    D: { terrain: 'wall', roof: 'elders_dais' },
    R: { terrain: 'rock' },
    j: { terrain: 'flagstone' },
    S: { terrain: 'stairs' },
    m: { terrain: 'moss' },
    '"': { terrain: 'grass' },
  },
  terrain: [
    'RRRRRRDDDDDDDDDDDDRRRRRR',
    'RRRRRRDDDDDDDDDDDDRRRRRR',
    'RRRjjjjjjjjjjjjjjjjjjRRR',
    'RRRSSSSSSSSSSSSSSSSSSRRR',
    'RRRSSSSSSSSSSSSSSSSSSRRR',
    'RRRSSSSSSSSSSSSSSSSSSRRR',
    '"R"jjjjjjjjjjjjjjjjjj"R"',
    '""mjjjjjjjjjjjjjjjjjjm""',
    '"m"jjjjjjjjjjjjjjjjjj"""',
    '"""jjjjjjjjjjjjjjjjjj"m"',
    '""mjjjjjjjjjjjjjjjjjj"""',
    '"""jjjjjjjjjjjjjjjjjjm""',
    'R""jjjjjjjjjjjjjjjjjj""R',
    '"""jjjjjjjjjjjjjjjjjj"""',
    '""mjjjjjjjjjjjjjjjjjj"m"',
    '"""jjjjjjjjjjjjjjjjjj"""',
    '"""mjjjjjjjjjjjjjjjjm"""',
    '""""jjjjjjjjjjjjjjjj""""',
    '"m""mjjjjjjjjjjjjjjm""m"',
    '"""""mmjjjjjjjjjjmm""R""',
  ],
  heights: [
    '999998999999999999899999',
    '899999999999999999999998',
    '888555555555555555555888',
    '777444444444444444444777',
    '766333333333333333333667',
    '665222222222222222222566',
    '121111111000000111111121',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '211111111000000111111112',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111111111111111111',
    '111111111111111111111111',
    '111111111111111111111211',
  ],
};

/** Jade paving: the court and the steps take a pale green cast over their stone. */
export const JADE_SUMMIT_TINTS: Readonly<Partial<Record<TerrainKind, Hex>>> = {
  flagstone: '#b8e4da',
  stairs: '#a2dccb',
};

/**
 * The shared arena shots, widened a little and lifted toward the dais, so the
 * judges stand clear of the turn-order bar while the duellists stay above the
 * command panel.
 */
export const JADE_SUMMIT_SHOTS: { establishing: CameraShot; command: CameraShot; counter: CameraShot } = {
  establishing: { position: [0, 5.2, 15.8], target: [0, 0.6, -0.4], fov: 34, focusDistance: 16.2, bokehScale: 1 },
  command: { position: [4.4, 3.1, 12.2], target: [-0.6, 0.75, -0.4], fov: 33, focusDistance: 12.8, bokehScale: 1.6 },
  counter: { position: [-0.2, 1.2, 7.2], target: [-0.4, 0.3, 0], fov: 34, focusDistance: 7.4, bokehScale: 3 },
};

/** The dais (row 2: z −7.5, 2.5 units up), the foot of the steps, the court's flanks. */
export const JADE_SUMMIT_PROPS: readonly { readonly prop: string; readonly position: Vec3 }[] = [
  { prop: 'npc_examiner_yan', position: [0, 0, -7.45] },
  { prop: 'npc_elder_wen', position: [-2, 0, -7.55] },
  { prop: 'npc_instructor_kuang', position: [2, 0, -7.55] },
  { prop: 'npc_steward_pang', position: [3.9, 0, -7.6] },
  { prop: 'incense_burner', position: [-3.8, 0, -7.6] },
  { prop: 'sect_banner', position: [-6.4, 0, -7.7] },
  { prop: 'sect_banner', position: [6.4, 0, -7.7] },
  { prop: 'stone_lantern', position: [-8.4, 0, -3.6] },
  { prop: 'stone_lantern', position: [8.4, 0, -3.6] },
  { prop: 'drum', position: [-9.9, 0, -0.6] },
  { prop: 'bamboo_clump', position: [10.7, 0, 1.2] },
  { prop: 'bamboo_clump', position: [-10.8, 0, 3.4] },
  { prop: 'mossy_root', position: [9.8, 0, 4.4] },
];
