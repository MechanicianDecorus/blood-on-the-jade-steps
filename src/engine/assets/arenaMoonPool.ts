/**
 * @module engine/assets/arenaMoonPool
 * The Moon-Drinking Pool (docs/02 §4, docs/04 §8): the ninth landing as a battle
 * stage, for a guardian of the Inheritance. A flagstone landing whose sunken
 * centre takes the front rows; behind it, a broad still pool ringed in stone
 * between rocks and bamboo, and on the water the drowned moon: a giant pixel
 * disc, offset from the pool's middle and mirrored like the one on the landing
 * (Water.tsx draws it from `moonDisc`). Lit low and cold.
 */
import type { ArenaStage, CameraShot, Vec3 } from './schema.ts';

export const MOON_POOL_STAGE: ArenaStage = {
  legend: {
    B: { terrain: 'bamboo' },
    R: { terrain: 'rock' },
    o: { terrain: 'flagstone' },
    m: { terrain: 'moss' },
    '"': { terrain: 'grass' },
    '~': { terrain: 'water' },
  },
  // The pool (rows 1–2) sits behind a raised stone lip (row 3): its lowest bank is the lip, so the
  // surface stands above its bed (plan.ts waterPlan). The front rows' sunken pit begins at row 4.
  terrain: [
    'BBBBBBBBBBBBBBBBBBBBBBBB',
    'BBR~~~~~~~~~~~~~~~~~~RBB',
    'BBm~~~~~~~~~~~~~~~~~~mBB',
    'B"moooooooooooooooooom"B',
    'BB""moooooooooooooooom""',
    'BB"moooooooooooooooom"""',
    'B""oooomoooooooooooooo""',
    'B""ooooooooooooooomooo"m',
    '"m"oooooooooooooooooom""',
    '"""omoooooooooooooooooo"',
    '""moooooooooomooooooom""',
    '"""ooooooooooooooooooo""',
    '""""oomoooooooooooooo"m"',
    '"m""""oooooooooooooo""""',
    '""""m""mooooooooom"""m""',
    '""""""""m"""""""""m"""""',
  ],
  heights: [
    '444444444444444444444444',
    '445000000000000000000544',
    '441000000000000000000144',
    '411111111111111111111114',
    '441111111000000111111111',
    '441111111000000111111111',
    '411111111000000111111111',
    '411111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
  ],
};

/** The giant reflection: centred world x/z, pushed right of the pool's middle; its bite on the wrong side. */
export const MOON_POOL_DISC = { at: [1.7, -6.0] as const, radius: 0.95 } as const;

/**
 * Higher than the ring's: the pool lies behind the fighters, and a low camera sees only its lip.
 * Command and counter keep the shared framing of the front lines.
 */
export const MOON_POOL_SHOTS: { establishing: CameraShot; command: CameraShot; counter: CameraShot } = {
  establishing: { position: [0, 8.6, 14.2], target: [0, 0.1, -1.6], fov: 31, focusDistance: 17.2, bokehScale: 1 },
  command: { position: [4.4, 4.6, 11.6], target: [-0.6, 0.3, -0.6], fov: 30, focusDistance: 12.8, bokehScale: 1.8 },
  counter: { position: [-0.2, 1.2, 7.2], target: [-0.4, 0.3, 0], fov: 34, focusDistance: 7.4, bokehScale: 3 },
};

export const MOON_POOL_PROPS: readonly { readonly prop: string; readonly position: Vec3 }[] = [
  { prop: 'stone_lantern', position: [-6.6, 0, -3.6] },
  { prop: 'stone_lantern', position: [7.6, 0, -3.6] },
  { prop: 'stone_marker', position: [-9.5, 0, -5.5] },
  { prop: 'bamboo_clump', position: [-10.2, 0, -2.2] },
  { prop: 'bamboo_clump', position: [10.4, 0, -1.4] },
  { prop: 'bamboo_clump', position: [-10.6, 0, 3.6] },
  { prop: 'mossy_root', position: [9.6, 0, 4.2] },
  { prop: 'leaf_pile', position: [-3.2, 0, 4.6] },
];
