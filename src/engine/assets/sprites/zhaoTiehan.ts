/**
 * @module engine/assets/sprites/zhaoTiehan
 * Zhao Tiehan (赵铁汉), the courtyard bruiser: "shoulders like a temple door"
 * (src/data/enemies.ts). The second paper-doll base body (docs/02 §6): broad,
 * bare-armed, a leather vest, a blood-red headband with a fluttering tail.
 * Front three-quarter view, on the 32-px canvas since M3, with battle poses
 * (engine/assets/sprites/poses.ts): ready, attack, hurt, stagger. He swings a
 * broad dao (斩: the heavy vermilion telegraph).
 */
import type { PixelArtDef } from '../schema.ts';
import { COMBAT_PALETTE, SMEAR } from './discipleCombat.ts';
import { BODY_X, CHARACTER_WIDTH, frame, widen, type Rows } from './paperDoll.ts';
import { composeAnims, type Body, type Part, type Pose } from './poses.ts';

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

// ── Battle body: head, the torso without its front arm, legs blocks ──────────
const HEAD: Rows = BODY.slice(0, 9);
const TORSO: Rows = [
  '....oSSvvvVSsso.',
  '....oSvvvvVVSsso',
  '....oSvvvvVVoSSo',
  '....ovvvvvVVoSSo',
  '....obbbbbBboSSo',
  '....oKKKKKKKoSSo',
  '....oKKKKKKKoSSo',
  '....oKKKKKKKosso',
];
const STAND: Rows = [
  '............oKKKoKKKooo.........',
  '............oKKKoKKKo...........',
  '............oKKKoKKKo...........',
  '............oKKKoKKKo...........',
  '...........okkkkokkkko..........',
  '...........ooooo.ooooo..........',
];
const WIDE: Rows = [
  '............oKKKoKKKooo.........',
  '...........oKKKo.oKKKo..........',
  '..........oKKKo...oKKKo.........',
  '.........oKKKo.....oKKKo........',
  '........okkkko.....okkkko.......',
  '........oooooo.....oooooo.......',
];
const KNEEL: Rows = [
  '............oKKKoKKKooo.........',
  '............oKKKoKKKo...........',
  '...........oKKKKoKKKKo..........',
  '..........oKKKKKKKKKKKo.........',
  '.........okkkkkoKKKKKKKo........',
  '.........oooooooookkkkkko.......',
];

// ── Front arm (bare, heavy) and the broad dao ────────────────────────────────
const ARM_HANG: Part = { x: 8, y: 9, rows: ['..oss', '.osss', 'osss', 'ossS', 'ossS', 'oSsS', 'oSSS', 'ossS', '.oooo'] };
const ARM_FORWARD: Part = { x: 4, y: 9, rows: ['......ooss', '...ooosssS', '.oossSSSSo', 'osSSoooooo', 'oSSo......', '.oo.......'] };
const ARM_RAISED: Part = { x: 8, y: 1, rows: ['.oo..', 'osSo.', 'oSSo.', 'osSo.', 'osSo.', 'osSo.', 'osSSo', '.osSo', '.osss', '..oss'] };
const ARM_CUT: Part = { x: 5, y: 10, rows: ['.....ooss', '....osssS', '...osssS.', '..ossSo..', '.osSo....', '..oo.....'] };
const ARM_FLUNG: Part = { x: 9, y: 5, rows: ['oo...', 'sSo..', 'osSo.', '.osSo', '..oss'] };
const ARM_LEAN: Part = { x: 7, y: 11, rows: ['...oss', '..osss', '.osssS', 'osSSo.', 'oSSo..', '.oo...'] };

const DAO_RAISED: Part = {
  weapon: true,
  x: 0,
  y: 3,
  rows: ['zz.....', 'zxX....', '.xxX...', '.xxX...', '..xxX..', '..xxX..', '...xXi.', '....ii.', '.....n.'],
};
const DAO_OVERHEAD: Part = { weapon: true, x: 9, y: 0, rows: ['.Xxxxxxzz', 'iixxxxxz.', 'n........'] };
const DAO_CUTTING: Part = { weapon: true, x: 0, y: 14, rows: ['.......i', '......xX', '.....xX.', '....xX..', '..zxX...', '.zz.....'] };
const DAO_LOW: Part = { weapon: true, x: 0, y: 16, rows: ['......xi', 'zzxxxxX.'] };
const DAO_PLANTED: Part = { weapon: true, x: 8, y: 15, rows: ['.n.', '.i.', 'xX.', 'xX.', 'xX.', 'xX.', 'zz.', 'z..'], fixed: true };

const POSES: Readonly<Record<string, readonly Pose[]>> = {
  ready: [
    { sink: 0, skirt: WIDE, arm: [ARM_FORWARD], front: [DAO_RAISED] },
    { sink: 1, skirt: WIDE, arm: [ARM_FORWARD], front: [DAO_RAISED] },
  ],
  attack: [
    { sink: 1, dx: 1, skirt: WIDE, arm: [ARM_RAISED], front: [DAO_OVERHEAD] },
    { sink: 2, dx: -1, skirt: WIDE, arm: [ARM_CUT], front: [SMEAR, DAO_CUTTING] },
    { sink: 2, dx: -1, skirt: WIDE, arm: [ARM_CUT], front: [DAO_LOW] },
  ],
  hurt: [
    { sink: 0, dx: 2, skirt: STAND, arm: [ARM_FLUNG], wince: true },
    { sink: 1, dx: 1, skirt: STAND, arm: [ARM_HANG], wince: true },
  ],
  stagger: [
    { sink: 2, skirt: KNEEL, arm: [ARM_LEAN], front: [DAO_PLANTED], wince: true },
    { sink: 3, skirt: KNEEL, arm: [ARM_LEAN], front: [DAO_PLANTED], wince: true },
  ],
};

const BATTLE_BODY: Body = { width: CHARACTER_WIDTH, height: 24, head: HEAD, torso: TORSO, x: BODY_X, torsoY: 9, skirtY: 17 };

export const ZHAO_TIEHAN: PixelArtDef = {
  id: 'sprite.zhao_tiehan',
  width: CHARACTER_WIDTH,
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
    ...COMBAT_PALETTE,
    x: '#c4c8cf', // broad dao, oiled
    X: '#7b8190',
    z: '#e6e9ee',
    i: '#8a6a2c', // iron guard
    n: '#5a2a22', // red-cord grip
  },
  frames: { idle: [widen(frame(BODY)), widen(frame(BREATH))], ...composeAnims(BATTLE_BODY, POSES) },
  fps: 2,
  anchor: { x: 16, y: 22 },
  normals: 'bevel',
  castsShadow: true,
};
