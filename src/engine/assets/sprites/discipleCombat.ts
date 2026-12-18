/**
 * @module engine/assets/sprites/discipleCombat
 * Battle poses for the disciple body (docs/02 §6, docs/05 §4): the four
 * stances, a three-beat attack, hurt, stagger and cast. Poses are composed,
 * not painted whole: a skirt (bottom-aligned, so the feet stay planted), the
 * armless torso and the head (shifted together by `sink` and `dx`), the front
 * arm, and weapon or Qi layers. Paper-doll variants (bandit, enforcer,
 * assassin, chanter) inherit every pose and recolour or erase the blade keys:
 *
 *   x blade · z blade tip third (erased for daggers) · i guard · n grip
 *   Q / E Qi glow (emissive) · L / l talisman paper and glyph · Y swing smear
 *
 * Coordinates are 32-px frame columns: the 16-px body box starts at BODY_X (8).
 * Composition itself lives in engine/assets/sprites/poses.ts.
 * Battle sprites face screen-left (toward the enemy side, docs/02 §4).
 */
import type { PixelFrame } from '../schema.ts';
import { BODY_X, CHARACTER_WIDTH, type Rows } from './paperDoll.ts';
import { composeAnims, type Body, type Part, type Pose, type WeaponKit } from './poses.ts';

/** The torso with the front sleeve removed (rows 9–14, body-box columns). */
const TORSO: Rows = [
  '....orrwwrRRo...',
  '....orrrwrRRjo..',
  '....orrrrwRRjo..',
  '....orrrrrRRjo..',
  '....obbbbbbbBo..',
  '....obbbbbbBBo..',
];

// ── Skirts (rows 15–22, frame columns) ───────────────────────────────────────
const STAND: Rows = [
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '............orrrrrrRjo..........',
  '............orrrrrRRjo..........',
  '............orrrrrRRjo..........',
  '............orrrrrRRjo..........',
  '............oooooooooo..........',
  '.............okkookko...........',
];
/** Forward stance: hem flared, front foot out toward the foe. */
const WIDE: Rows = [
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '...........orrrrrrrRjo..........',
  '..........orrrrrrrRRjo..........',
  '.........orrrrrrrrRRRjo.........',
  '........orrrrrrrrrRRRjjo........',
  '.......oooooooooooooooooo.......',
  '.......okkko........okkko.......',
];
/** Light footwork: weight on the back foot, the front toe reaching. */
const LIGHT: Rows = [
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '...........orrrrrrrRjo..........',
  '..........orrrrrrrRRjo..........',
  '.........orrrrrrrrRRjo..........',
  '........orrrrrrrrrRRRjo.........',
  '.......ooooooooooooooooo........',
  '......okko........okkko.........',
];
/** Deep lunge: the front foot far forward, the back leg long. */
const LUNGE: Rows = [
  '............orrrrrrBjo..........',
  '...........orrrrrrrBjo..........',
  '..........orrrrrrrrRjo..........',
  '.........orrrrrrrrRRRjo.........',
  '........orrrrrrrrrRRRRjo........',
  '......orrrrrrrrrrrRRRRjjo.......',
  '.....ooooooooooooooooooooo......',
  '.....okkko............okkko.....',
];
/** Kneeling: one knee down, the front foot flat (used with sink 4–5). */
const KNEEL: Rows = [
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '............orrrrrrBjo..........',
  '...........orrrrrrrRRjo.........',
  '..........orrrrrrrrRRRjo........',
  '.........oooooooooooooooo.......',
  '.........okkkko.....okkko.......',
];

// ── Front arms (frame columns; the shoulder is near column 12, row 10) ───────
/** Hanging sleeve with the hand at the cuff (the idle arm). */
const ARM_HANG: Part = {
  x: 10,
  y: 10,
  rows: ['.o....', 'orr...', 'orrj..', 'orrj..', 'orrj..', 'oRRjo.', 'osSoo.', '.oo...'],
};
/** Reaching forward at chest height, fist closed on a grip. */
const ARM_FORWARD: Part = { x: 6, y: 10, rows: ['...ooooo', '.ooRRRRj', 'osSoRRj.', '.oo.ooo.'] };
/** Forearm up across the chest, the fist before the face (guard). */
const ARM_GUARD: Part = { x: 8, y: 11, rows: ['.oo...', 'osSo..', 'oRRRo.', '.oRRjo', '..ooo.'] };
/** Open palm thrust forward at shoulder height. */
const ARM_PALM: Part = { x: 5, y: 10, rows: ['....oooo', 'osSRRRRj', '.oooooo.'] };
/** Raised overhead, the fist above the brow (windup, cast). */
const ARM_RAISED: Part = { x: 8, y: 2, rows: ['.oo.', 'osSo', 'oRRo', 'oRRo', 'oRRo', 'oRRo', '.oRRo', '.oRRo', '.oRRj', '..oRj'] };
/** Cutting down and forward: the fist low before the body. */
const ARM_CUT: Part = { x: 6, y: 11, rows: ['....oooo', '...oRRRj', '..oRRRj.', '.osSoo..', '..oo....'] };
/** Flung back and up in recoil. */
const ARM_FLUNG: Part = { x: 9, y: 7, rows: ['oo..', 'sSo.', 'oRRo', '.oRRo', '..oRj'] };
/** Leaning on a planted blade: the fist low at the hip. */
const ARM_LEAN: Part = { x: 8, y: 12, rows: ['..oooo', '.oRRRj', 'oRRRj.', 'osSo..', '.oo...'] };

// ── Weapons and effects ──────────────────────────────────────────────────────
/** Sword raised forward at a steep slant (sword stance). */
const SWORD_RAISED: Part = { weapon: true, x: 2, y: 3, rows: ['z.....', 'zX....', '.xX...', '.xX...', '..xX..', '..xX..', '...xX.', '...xX.', '...ii.'] };
/** Blade upright before the face (guard). */
const SWORD_UPRIGHT: Part = { weapon: true, x: 8, y: 2, rows: ['.z.', '.z.', '.zX', '.xX', '.xX', '.xX', '.xX', '.xX', 'iii'] };
/** Reverse grip, blade trailing low behind the back (footwork). */
const SWORD_TRAILING: Part = { weapon: true, x: 21, y: 13, rows: ['oSi....', '.o.xX..', '....xX.', '.....xz', '......z'] };
/** Point down along the back leg (disrupt, cast). */
const SWORD_DOWN: Part = { weapon: true, x: 21, y: 14, rows: ['oSo', '.i.', '.xX', '.xX', '.xX', '.z.', '.z.'] };
/** Overhead, the blade laid back over the crown (windup). */
const SWORD_OVERHEAD: Part = { weapon: true, x: 9, y: 0, rows: ['.ixxxxzzz', 'ni.......'] };
/** Mid-cut, the blade slanting down toward the foe. */
const SWORD_CUTTING: Part = { weapon: true, x: 0, y: 13, rows: ['......i', '.....x.', '....x..', '...x...', '..z....', '.z.....'] };
/** Follow-through: the blade low and level. */
const SWORD_LOW: Part = { weapon: true, x: 0, y: 15, rows: ['.....xi', 'zzxxx..'] };
/** Planted in the ground, the tip on the ground row. */
const SWORD_PLANTED: Part = { weapon: true, x: 9, y: 16, rows: ['n', 'i', 'x', 'x', 'x', 'z', 'z'], fixed: true };
/** The pale arc a cut leaves behind (one frame of smear). */
export const SMEAR: Part = { x: 1, y: 3, rows: ['...YYY..', '.YY.....', 'Y.......', 'Y.......', 'Y.......', '.Y......', '..Y.....'] };
/** Qi gathering in an open palm. */
const GLOW_SMALL: Part = { x: 2, y: 10, rows: ['.Q.', 'QEQ', '.Q.'] };
const GLOW_BIG: Part = { x: 1, y: 9, rows: ['..Q..', '.QEQ.', 'QEEEQ', '.QEQ.', '..Q..'] };
/** A talisman held aloft (cast), and the same paper flaring. */
const TALISMAN: Part = { x: 7, y: 0, rows: ['LLL', 'LlL', 'LlL', 'LLL'] };
const TALISMAN_FLARE: Part = { x: 6, y: 0, rows: ['QEEQ.', 'ELlLE', 'QLlLQ', '.QEQ.'] };

const POSES: Readonly<Record<string, readonly Pose[]>> = {
  // 剑 Sword: forward stance, the point raised toward the foe.
  stance_sword: [
    { sink: 0, skirt: WIDE, arm: [ARM_FORWARD], front: [SWORD_RAISED] },
    { sink: 1, skirt: WIDE, arm: [ARM_FORWARD], front: [SWORD_RAISED] },
  ],
  // 壁 Guard: braced low, the blade upright before the face.
  stance_guard: [
    { sink: 1, skirt: WIDE, arm: [ARM_GUARD], front: [SWORD_UPRIGHT] },
    { sink: 2, skirt: WIDE, arm: [ARM_GUARD], front: [SWORD_UPRIGHT] },
  ],
  // 云 Evade: light on the back foot, palm out, blade trailing behind.
  stance_evade: [
    { sink: 1, dx: 1, skirt: LIGHT, arm: [ARM_PALM], behind: [SWORD_TRAILING] },
    { sink: 0, dx: 1, skirt: LIGHT, arm: [ARM_PALM], behind: [SWORD_TRAILING] },
  ],
  // 截 Disrupt: Qi gathering in the open palm, the blade held down.
  stance_disrupt: [
    { sink: 0, skirt: STAND, arm: [ARM_PALM], behind: [SWORD_DOWN], front: [GLOW_SMALL] },
    { sink: 1, skirt: STAND, arm: [ARM_PALM], behind: [SWORD_DOWN], front: [GLOW_BIG] },
  ],
  // Windup → cut (with smear) → follow-through.
  attack: [
    { sink: 1, dx: 1, skirt: WIDE, arm: [ARM_RAISED], front: [SWORD_OVERHEAD] },
    { sink: 2, dx: -1, skirt: LUNGE, arm: [ARM_CUT], front: [SMEAR, SWORD_CUTTING] },
    { sink: 2, dx: -1, skirt: LUNGE, arm: [ARM_CUT], front: [SWORD_LOW] },
  ],
  hurt: [
    { sink: 0, dx: 2, skirt: STAND, arm: [ARM_FLUNG], wince: true },
    { sink: 1, dx: 1, skirt: STAND, arm: [ARM_HANG], wince: true },
  ],
  // 崩 Staggered: down on one knee, leaning on the planted blade.
  stagger: [
    { sink: 4, skirt: KNEEL, arm: [ARM_LEAN], front: [SWORD_PLANTED], wince: true },
    { sink: 5, skirt: KNEEL, arm: [ARM_LEAN], front: [SWORD_PLANTED], wince: true },
  ],
  // A talisman raised, then flaring.
  cast: [
    { sink: 0, skirt: STAND, arm: [ARM_RAISED], behind: [SWORD_DOWN], front: [TALISMAN] },
    { sink: 0, skirt: STAND, arm: [ARM_RAISED], behind: [SWORD_DOWN], front: [TALISMAN_FLARE] },
  ],
};

/** Palette keys the battle poses add to the body's own. */
export const COMBAT_PALETTE = {
  x: '#dfe3ea', // blade
  X: '#8f97a8', // blade shadow
  z: '#f4f6fa', // blade tip
  i: '#c9a24a', // guard
  n: '#3a2f3a', // grip wrap
  E: '#e9fff6', // Qi core (emissive)
  L: '#e8cf7a', // talisman paper
  l: '#b3322d', // talisman glyph
  Y: '#f1eee4', // swing smear
} as const;

/** Every battle animation of a disciple-type body with the given head, armed with `kit`. */
export function discipleCombatAnims(head: Rows, kit: WeaponKit = 'sword'): Record<string, PixelFrame[]> {
  const body: Body = { width: CHARACTER_WIDTH, height: 24, head, torso: TORSO, x: BODY_X, torsoY: 9, skirtY: 15 };
  return composeAnims(body, POSES, kit);
}

/** The animation names the battle scene asks of the player (docs/05 §4). */
export const COMBAT_ANIMS = ['stance_sword', 'stance_guard', 'stance_evade', 'stance_disrupt', 'attack', 'hurt', 'stagger', 'cast'] as const;
