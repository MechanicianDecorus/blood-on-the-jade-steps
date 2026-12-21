/**
 * @module engine/assets/arenas
 * Battle arena stages (docs/02 §4). Each arena is a small text-authored stage
 * built by the diorama's own column builder, so battles share the zones'
 * HD-2D look: textured columns over a cut-away plinth, sprite props, framing
 * bamboo, and the run's own time of day and weather. Enemies stand on the left
 * (−x) and allies on the right (+x). Slot 0 is the front; the back row sits
 * 1.5 units further out and 0.5 units higher, on the stage's raised terraces
 * (FORMATION_SLOTS: 4 allies, 6 enemies). The stage is 24 × 16 tiles; its
 * centre is the world origin.
 */
import type { ArenaId } from '../../core/schema/primitives.ts';
import { MOON_POOL_DISC, MOON_POOL_PROPS, MOON_POOL_SHOTS, MOON_POOL_STAGE } from './arenaMoonPool.ts';
import { JADE_SUMMIT_PROPS, JADE_SUMMIT_SHOTS, JADE_SUMMIT_STAGE, JADE_SUMMIT_TINTS } from './arenaSummit.ts';
import type { ArenaDef, ArenaStage, CameraShot, Vec3 } from './schema.ts';

/** Front row then back row; `side` −1 = enemies (left), +1 = allies (right). */
function formation(side: -1 | 1, front: number, back: number): Vec3[] {
  const rowZ = (n: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 1.6);
  return [
    ...rowZ(front).map((z): Vec3 => [side * 2.2, 0, z]),
    ...rowZ(back).map((z): Vec3 => [side * 3.7, 0.5, z + 0.4]),
  ];
}

const ENEMIES = formation(-1, 3, 3);
const ALLIES = formation(1, 2, 2);

/**
 * Establishing: the whole ring from the front, high. Command: over the allies'
 * shoulder from the front-right, both lines in frame above the HUD panel.
 * Counter: a low two-shot in close on the front lines (slid along z to the
 * fighter a Counter-Art answered). Focus distances are world units from the camera.
 */
const SHOTS: { establishing: CameraShot; command: CameraShot; counter: CameraShot } = {
  establishing: { position: [0, 5.6, 15.5], target: [0, 0.15, 0], fov: 30, focusDistance: 15.8, bokehScale: 1.2 },
  command: { position: [4.4, 3.3, 11.8], target: [-0.6, 0.35, 0], fov: 28, focusDistance: 12.4, bokehScale: 2 },
  counter: { position: [-0.2, 1.2, 7.2], target: [-0.4, 0.3, 0], fov: 34, focusDistance: 7.4, bokehScale: 3 },
};

/** The sect's sparring ring: a sunken flagstone floor between two terraces, a hall behind. */
const STONE_RING_STAGE: ArenaStage = {
  legend: {
    H: { terrain: 'wall', roof: 'ring_hall' },
    B: { terrain: 'bamboo' },
    o: { terrain: 'flagstone' },
    m: { terrain: 'moss' },
    '"': { terrain: 'grass' },
  },
  terrain: [
    'BBHHHHHHHHHHHHHHHHHHHHBB',
    'BBHHHHHHHHHHHHHHHHHHHHBB',
    'BBoooooooooooooooooooo""',
    'BBooomoooooooooooooooom"',
    'BBoomooooooooooomooooo""',
    'BBoomoomoooooooooomooom"',
    'BBoooooooooooooooomoom""',
    'BBooooomoooooooooooooo"m',
    'BBooooooooooooooomoooo""',
    '""oooomooooooooooommoom"',
    '""ooomoooooooooooooooo"m',
    '""omooooooooooooooomoom"',
    '""oooooooooooooooooooo""',
    '""""ooooooooooooommm""m"',
    '""""ooomoooooooooooo""""',
    '""""mooomooooooooomo"""m',
  ],
  heights: [
    '117777777777777777777711',
    '117777777777777777777711',
    '222222222222222222222222',
    '221111111000000111111111',
    '221111111000000111111111',
    '221111111000000111111111',
    '221111111000000111111111',
    '221111111000000111111111',
    '221111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
  ],
};

/** A glade in the foothills: a trampled hollow, grass banks, a pond, rocks and bamboo. */
const FOREST_STAGE: ArenaStage = {
  legend: {
    B: { terrain: 'bamboo' },
    R: { terrain: 'rock' },
    m: { terrain: 'moss' },
    '"': { terrain: 'grass' },
    ',': { terrain: 'packed_earth' },
    '~': { terrain: 'shallow_water' },
  },
  terrain: [
    'BBBBBBBBBBBBBBBBBBBBBBBB',
    'BBBBBBRRBBBBBBBBRBBBBBBB',
    'BBBBBBRRBBBBBBBBRBBBBBBB',
    'BBBm"""m""""mm,"""""mBBB',
    'BBB""""m"m,"","""""""BBB',
    'BBB""""m"mm"",m"m"mm"BBB',
    'BBB""m""""m,,,,"m"""mBBB',
    'BBB""m""",,m,,m""m""""""',
    'BBB""""m""mm,,,"""""""""',
    'BBB"m"""m,,,mm,mm"""m"""',
    'BBB""m"m""",,"""m"m"""""',
    'BBB"m"m"""""",,""""~~~~"',
    'RRRm""""m,",""""m""~~~~"',
    '"""m"""""",,mmm"""m~~~~"',
    '""""m""""m",m,,mm""~~~~"',
    '""""m"""m,,""",""m""""""',
  ],
  heights: [
    '111111111111111111111111',
    '111111551111111141111111',
    '222222552222222242222222',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111111111',
    '111111111000000111100001',
    '333111111000000111100001',
    '111111111000000111100001',
    '111111111000000111100001',
    '111111111000000111111111',
  ],
};

/** Behind the dormitories: wet flags between two shuttered houses, porches either side. */
const BACK_ALLEY_STAGE: ArenaStage = {
  legend: {
    A: { terrain: 'wall', roof: 'alley_west' },
    C: { terrain: 'wall', roof: 'alley_east' },
    W: { terrain: 'wall' },
    L: { terrain: 'wall' },
    o: { terrain: 'flagstone' },
    ',': { terrain: 'packed_earth' },
    d: { terrain: 'wood_deck' },
  },
  terrain: [
    'AAAAAAAAAAAAWCCCCCCCCCCC',
    'AAAAAAAAAAAA,CCCCCCCCCCC',
    'WWdddddddo,oo,,dddddddLL',
    'WWdddddoooo,o,,oodddddLL',
    'WWdddddooo,,o,ooodddddLL',
    'WWooooooooooo,ooooooooLL',
    'WWoooooooo,oooooooooooLL',
    'WWoooooooo,,,oooooooooLL',
    'WWoooooooo,o,oooooooooLL',
    'WWoooooooooo,oooooooooLL',
    'WWooooooooooo,,oooooooLL',
    'WWooooooooo,o,ooooooooLL',
    'WWoooooooo,,ooooooooooLL',
    'WWoooooooooooo,oooooooLL',
    'WWoooooooo,oo,ooooooooLL',
    'WWooooooo,ooo,ooooooooLL',
  ],
  heights: [
    '666666666666666666666666',
    '666666666666066666666666',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
    '661111111000000111111122',
  ],
};

const LIST: readonly ArenaDef[] = [
  {
    id: 'arena.stone_ring',
    name: 'The Stone Ring',
    biome: 'stone_ring',
    stage: STONE_RING_STAGE,
    props: [
      { prop: 'weapon_rack', position: [-7.5, 0, -4.4] },
      { prop: 'weapon_rack', position: [7.5, 0, -4.4] },
      { prop: 'sect_banner', position: [-4.5, 0, -5.6] },
      { prop: 'sect_banner', position: [4.5, 0, -5.6] },
      { prop: 'incense_burner', position: [0, 0, -4.4] },
      { prop: 'stone_lantern', position: [-3.4, 0, -4.4] },
      { prop: 'stone_lantern', position: [3.4, 0, -4.4] },
      { prop: 'stone_lantern', position: [-6.5, 0, 5.2] },
      { prop: 'stone_lantern', position: [6.5, 0, 5.2] },
      { prop: 'training_post', position: [-8.6, 0, 2.6] },
      { prop: 'training_post', position: [8.8, 0, 1.4] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    lighting: { sunAzimuthDeg: 165, sunElevationDeg: 52 },
    music: 'spar',
  },
  {
    id: 'arena.forest_clearing',
    name: 'A Clearing in the Misty Foothills',
    biome: 'forest_clearing',
    stage: FOREST_STAGE,
    props: [
      { prop: 'bamboo_clump', position: [-6.5, 0, -4] },
      { prop: 'bamboo_clump', position: [-4.6, 0, -4.9] },
      { prop: 'bamboo_clump', position: [5.6, 0, -4.6] },
      { prop: 'bamboo_clump', position: [8.4, 0, -3.2] },
      { prop: 'mossy_root', position: [6.4, 0, -2.6] },
      { prop: 'mossy_root', position: [-6.8, 0, 2.4] },
      { prop: 'leaf_pile', position: [-2.8, 0, 3.1] },
      { prop: 'leaf_pile', position: [1.6, 0, -4.2] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    lighting: { sunAzimuthDeg: 215, sunElevationDeg: 38 },
    music: 'danger',
  },
  {
    id: 'arena.back_alley',
    name: 'Behind the Dormitories',
    biome: 'back_alley',
    stage: BACK_ALLEY_STAGE,
    props: [
      { prop: 'red_lantern', position: [-5, 2.2, -3] },
      { prop: 'red_lantern', position: [-2, 2.7, -3.5] },
      { prop: 'red_lantern', position: [1, 2.7, -3.5] },
      { prop: 'red_lantern', position: [4, 2.2, -3] },
      { prop: 'red_lantern', position: [6.5, 2.2, -2] },
      { prop: 'lantern_post', position: [-8.4, 0, -4.6] },
      { prop: 'crate', position: [-6, 0, 2] },
      { prop: 'crate', position: [-6.5, 0.85, 2.2] },
      { prop: 'crate', position: [-7.1, 0, 2.6] },
      { prop: 'firewood_stack', position: [6.2, 0, 2.5] },
      { prop: 'broom', position: [8.2, 0, -4.4] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    lighting: { sunAzimuthDeg: 200, sunElevationDeg: 30, lanternFloor: 0.85 },
    music: 'danger',
  },
  {
    id: 'arena.jade_summit',
    name: 'The Jade Summit',
    biome: 'jade_summit',
    stage: JADE_SUMMIT_STAGE,
    props: JADE_SUMMIT_PROPS,
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: JADE_SUMMIT_SHOTS,
    // High, clean sun over the right shoulder; thin mountain air.
    lighting: { sunAzimuthDeg: 150, sunElevationDeg: 58, fogMult: 1.6, saturation: 0.06 },
    tints: JADE_SUMMIT_TINTS,
    drift: 'petals',
    music: 'boss',
  },
  {
    id: 'arena.moon_pool',
    name: 'The Moon-Drinking Pool',
    biome: 'moon_pool',
    stage: MOON_POOL_STAGE,
    props: MOON_POOL_PROPS,
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: MOON_POOL_SHOTS,
    // Low, cold light across the water; the mist hangs on the ninth landing.
    lighting: { sunAzimuthDeg: 240, sunElevationDeg: 24, fogMult: 1.3, saturation: -0.08 },
    moonDisc: MOON_POOL_DISC,
    music: 'inheritance',
  },
];

export const ARENAS: Readonly<Record<ArenaId, ArenaDef>> = Object.fromEntries(LIST.map((a) => [a.id, a]));
