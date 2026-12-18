/**
 * @module engine/assets/arenas
 * Battle arena stages (docs/02 §4). Enemies stand on the left (−x) and allies
 * on the right (+x). Slot 0 is the front; the back row sits 1.5 units further
 * out and 0.5 units higher (FORMATION_SLOTS: 4 allies, 6 enemies). The battle
 * scene arrives in M3; M2 ships the data so every ArenaId in content resolves.
 */
import type { ArenaId } from '../../core/schema/primitives.ts';
import type { ArenaDef, CameraShot, Vec3 } from './schema.ts';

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

const SHOTS: { establishing: CameraShot; command: CameraShot; counter: CameraShot } = {
  establishing: { position: [0, 7, 15], target: [0, 0.8, 0], fov: 26, focusDistance: 15, bokehScale: 1.5 },
  command: { position: [6, 3.2, 7], target: [-2.2, 1, 0], fov: 24, focusDistance: 9.5, bokehScale: 3 },
  counter: { position: [-0.5, 1.4, 4], target: [-2.2, 1.1, 0], fov: 30, focusDistance: 4.5, bokehScale: 3 },
};

const LIST: readonly ArenaDef[] = [
  {
    id: 'arena.stone_ring',
    name: 'The Stone Ring',
    biome: 'stone_ring',
    ground: '#8d877a',
    props: [
      { prop: 'weapon_rack', position: [-6, 0, -4] },
      { prop: 'weapon_rack', position: [6, 0, -4] },
      { prop: 'sect_banner', position: [0, 0, -5.5] },
      { prop: 'stone_lantern', position: [-5.5, 0, 3.5] },
      { prop: 'stone_lantern', position: [5.5, 0, 3.5] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    lighting: { sun: { color: '#fff1d6', intensity: 2.4, azimuthDeg: 170, elevationDeg: 70 } },
    music: 'spar',
  },
  {
    id: 'arena.forest_clearing',
    name: 'A Clearing in the Misty Foothills',
    biome: 'forest_clearing',
    ground: '#4f5e3c',
    props: [
      { prop: 'bamboo_clump', position: [-6.5, 0, -4] },
      { prop: 'bamboo_clump', position: [-4.5, 0, -5] },
      { prop: 'bamboo_clump', position: [5.5, 0, -4.5] },
      { prop: 'mossy_root', position: [3, 0, 3.5] },
      { prop: 'leaf_pile', position: [-3, 0, 3] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    music: 'danger',
  },
  {
    id: 'arena.back_alley',
    name: 'Behind the Dormitories',
    biome: 'back_alley',
    ground: '#4a4a4e',
    props: [
      { prop: 'red_lantern', position: [-5, 2.2, -3] },
      { prop: 'red_lantern', position: [-2, 2.2, -3.5] },
      { prop: 'red_lantern', position: [1, 2.2, -3.5] },
      { prop: 'red_lantern', position: [4, 2.2, -3] },
      { prop: 'red_lantern', position: [6.5, 2.2, -2] },
      { prop: 'crate', position: [-6, 0, 2] },
      { prop: 'crate', position: [-6.6, 0.8, 2.2] },
      { prop: 'firewood_stack', position: [6, 0, 2.5] },
    ],
    allySlots: ALLIES,
    enemySlots: ENEMIES,
    shots: SHOTS,
    lighting: { lanternMult: 1 },
    music: 'danger',
  },
];

export const ARENAS: Readonly<Record<ArenaId, ArenaDef>> = Object.fromEntries(LIST.map((a) => [a.id, a]));
