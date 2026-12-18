/**
 * @module engine/assets/sprites/zhaoTiehan
 * Zhao Tiehan (赵铁汉), the courtyard bruiser: "shoulders like a temple door"
 * (src/data/samples.ts). The second paper-doll base body (docs/02 §6): broad,
 * bare-armed, a leather vest, a blood-red headband with a fluttering tail.
 * Front three-quarter view only; battle stances arrive with the battle scene.
 */
import type { PixelArtDef } from '../schema.ts';
import { frame, type Rows } from './paperDoll.ts';

const BODY: Rows = [
  '................',
  '......ooooo.....',
  '.....ohhHhhoo...',
  '....ohhhhhhhho..',
  '....oddddddddo..',
  '....oseseshhhoD.',
  '....osssssShhoD.',
  '....oSsssSSSo...',
  '...ooSSSSSSoo...',
  '..ossSSvvvVSsso.',
  '.osssSvvvvVVSsso',
  'osssoSvvvvVVoSSo',
  'ossSovvvvvVVoSSo',
  'ossSobbbbbBboSSo',
  'oSsSoKKKKKKKoSSo',
  'oSSSoKKKKKKKoSSo',
  'ossSoKKKKKKKosso',
  '.ooooKKKoKKKooo.',
  '....oKKKoKKKo...',
  '....oKKKoKKKo...',
  '....oKKKoKKKo...',
  '...okkkkokkkko..',
  '...ooooo.ooooo..',
];

/** Breath: everything above the knees sinks a pixel; the boots stay planted. */
const BREATH: Rows = ['................', ...BODY.slice(0, 18), ...BODY.slice(19)];

export const ZHAO_TIEHAN: PixelArtDef = {
  id: 'sprite.zhao_tiehan',
  width: 16,
  height: 24,
  palette: {
    o: '#1b1a22', // ink outline
    h: '#231d20', // cropped hair
    H: '#4a3e3c', // hair sheen
    d: '#a3242b', // headband (blood red)
    D: '#6e1a20', // headband tail
    s: '#d9a07a', // sun-browned skin
    S: '#a86e52', // skin shadow
    e: '#231f2c', // eyes
    v: '#6a5038', // leather vest
    V: '#47352a', // vest shadow
    b: '#2a2a31', // belt
    B: '#c9a24a', // brass buckle
    K: '#3d4150', // trousers
    k: '#24232b', // boots
  },
  frames: { idle: [frame(BODY), frame(BREATH)] },
  fps: 2,
  anchor: { x: 8, y: 22 },
  normals: 'bevel',
  castsShadow: true,
};
