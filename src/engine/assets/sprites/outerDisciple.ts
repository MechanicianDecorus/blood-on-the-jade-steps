/**
 * @module engine/assets/sprites/outerDisciple
 * The player: an Outer Sect disciple in jade-grey robes, 16×24 px TAPA art
 * (docs/02 §6 and §8.2). Ink outline, topknot with a jade pin, two-pixel eyes,
 * wide hanging sleeves, a crossed collar, an ochre sash with tails, planted
 * feet. Reviewed with `node tools/render-sprite.ts` (docs/02 §8.1).
 *
 * Facings (docs/02 §3.2): the camera sits at yaw 45° to the south-east, so
 * walking S or E comes TOWARD the viewer and N or W goes away. Two views:
 * `idle`/`walk` (front three-quarter, turned to screen-left = S) and
 * `idle_n`/`walk_n` (back three-quarter, turned to screen-right = N). E and W
 * mirror them with scale.x = -1 (engine/sprites/facing.ts). The back view is
 * derived from the front (mirrored, face repainted as hair, sash knot), so both
 * silhouettes always agree.
 *
 * Since M3 the canvas is 32 px wide (the body box at column 8) and carries the
 * battle poses (engine/assets/sprites/discipleCombat.ts): stance_sword,
 * stance_guard, stance_evade, stance_disrupt, attack, hurt, stagger, cast.
 */
import type { PixelArtDef, PixelFrame } from '../schema.ts';
import { COMBAT_PALETTE, discipleCombatAnims } from './discipleCombat.ts';
import { frame, widen, withBackViews, type Rows } from './paperDoll.ts';

/** Front three-quarter head: rows 0–8, bun and pin at the back (screen-right). */
export const HEAD: Rows = [
  '................',
  '.........ooo....',
  '......ppohHho...',
  '......ohhhhhho..',
  '.....ohhhhhhHo..',
  '.....ohsshhhho..',
  '.....osesesSho..',
  '.....osssssSho..',
  '......oSsssSo...',
];

/** Shoulders to sash (rows 9–14): crossed collar, front sleeve on the left. */
const TORSO: Rows = [
  '....orrwwrRRo...',
  '...orrrrwrRRjo..',
  '..orrrrrrwRRjo..',
  '..orrjrrrrRRjo..',
  '..orrjbbbbbbBo..',
  '..orrjbbbbbBBo..',
];

/**
 * Below the sash, standing (rows 15–22): sleeve cuff and hand, the robe
 * skirt with the sash tail, the hem, and the feet on the anchor row.
 */
const LEGS_STAND: Rows = [
  '..oRRjorrrrBjo..',
  '..osSoorrrrBjo..',
  '...oo.orrrrRjo..',
  '.....orrrrRRjo..',
  '.....orrrrRRjo..',
  '....orrrrrRRjo..',
  '....oooooooooo..',
  '.....okkookko...',
];
/** The same with the body sunk one pixel (row 17 dropped): hem and feet stay. */
const LEGS_SUNK: Rows = [...LEGS_STAND.slice(0, 2), ...LEGS_STAND.slice(3)];

const BLANK = '................';
/** Upright pose: head at row 1, feet on row 22. */
const up = (legs: Rows) => frame([...HEAD, ...TORSO, ...legs]);
/** Sunk pose: everything above the hem drops a pixel. */
const sunk = (legs: Rows) => frame([BLANK, ...HEAD, ...TORSO, ...legs]);

const IDLE_A = up(LEGS_STAND);
// Breath: head and shoulders sink a pixel; the hem and feet stay planted.
const IDLE_B = sunk(LEGS_SUNK);

// Walk: contact (stride, body sunk) → passing (feet under, body up) → contact → passing.
const WALK = [
  sunk([
    '..oRRjorrrrBjo..',
    '..osSoorrrrBjo..',
    '...oo.orrrrRjo..',
    '....orrrrrRRjo..',
    '...orrrrrRRRjo..',
    '..oooooooooooo..',
    '..okko....okko..',
  ]),
  up([
    '..oRRjorrrrBjo..',
    '..osSoorrrrBjo..',
    '...oo.orrrrRjo..',
    '.....orrrrRRjo..',
    '.....orrrrRRjo..',
    '.....orrrrRRjo..',
    '.....ooooooooo..',
    '......okkokko...',
  ]),
  sunk([
    '..oRRjorrrrBjo..',
    '..osSoorrrrBjo..',
    '...oo.orrrrRjo..',
    '.....orrrrRRjo..',
    '....orrrrrRRRjo.',
    '...ooooooooooooo',
    '...okko....okko.',
  ]),
  up([
    '..oRRjorrrrBjo..',
    '..osSoorrrrBjo..',
    '...oo.orrrrRjo..',
    '.....orrrrRRjo..',
    '.....orrrrRRjo..',
    '....orrrrrRRjo..',
    '....oooooooooo..',
    '....okko.okko...',
  ]),
];

// Seated in lotus, hands in the lap; the dantian glows on the second frame.
const SEATED: Rows = [
  '....orrwwrRRo...',
  '...orrrrwrRRjo..',
  '..orrrrrrwRRjjo.',
  '..orrjbbbbbbjjo.',
  '.orrrjosSsojRjjo',
  'orrrrrrrrrrRRRjo',
  'orrrrrrrrrRRRjjo',
  '.ooooooooooooooo',
  BLANK,
];
const MEDITATE = [
  frame([BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, ...HEAD, ...SEATED]),
  frame([BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, ...HEAD, ...SEATED.slice(0, 4), '.orrrjosQsojRjjo', ...SEATED.slice(5)]),
];

const wide = (frames: readonly PixelFrame[]) => frames.map((f) => widen(f));

export const OUTER_DISCIPLE: PixelArtDef = {
  id: 'sprite.outer_disciple',
  width: 32,
  height: 24,
  palette: {
    o: '#1b1a22', // ink outline
    h: '#2e2735', // hair
    H: '#5a4c6e', // hair sheen
    p: '#4fae8a', // jade hairpin
    s: '#ecc8a2', // skin
    S: '#c3927a', // skin shadow
    e: '#231f2c', // eyes
    w: '#ebe5d3', // crossed inner collar
    r: '#a9bfb2', // robe, lit
    R: '#7c9a88', // robe, mid
    j: '#4b6a5d', // robe, shadow
    b: '#c9a24a', // sash
    B: '#8a6a2c', // sash shadow, knot and tails
    k: '#2a2a31', // cloth shoes
    Q: '#9ff2d0', // Qi glow (emissive)
    ...COMBAT_PALETTE,
  },
  frames: withBackViews({
    idle: wide([IDLE_A, IDLE_B]),
    walk: wide(WALK),
    meditate: wide(MEDITATE),
    ...discipleCombatAnims(HEAD),
  }),
  fps: 2,
  anchor: { x: 16, y: 22 },
  emissive: ['Q', 'E'],
  normals: 'bevel',
  castsShadow: true,
};
