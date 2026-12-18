/**
 * @module engine/assets/sprites/npcs
 * Named characters and background figures built by paper-doll from the
 * disciple body (docs/02 §6): palette swaps plus accessory layers. Layer
 * coordinates are in the base idle frame (head top at row 1, feet on row 22),
 * offset by BODY_X into the 32-px canvas. Townsfolk keep only their overworld
 * animations; the bandit keeps the battle poses (sabre drawn).
 */
import type { PixelArtDef } from '../schema.ts';
import { OUTER_DISCIPLE } from './outerDisciple.ts';
import { BODY_X, variant } from './paperDoll.ts';

/** Steward Pang (庞福): black gauze official's cap, moustache, plum robes. */
export const STEWARD_PANG: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.steward_pang',
  anims: ['idle', 'walk'],
  remap: { r: 'v', R: 'V', j: 'J' },
  palette: {
    v: '#8d6478', // plum robe, lit
    V: '#6b4559', // plum robe, mid
    J: '#472c3c', // plum robe, shadow
    c: '#2b2a33', // gauze cap
    C: '#45434f', // cap sheen
    y: '#8a6a2c', // cap band
    m: '#6e5f5a', // thin moustache
  },
  layers: [
    {
      x: BODY_X,
      y: 0,
      rows: [
        '.........ooo....',
        '.......oocCCo...',
        '......occcccCo..',
        '.....occcccccCo.',
        '.....oyyyyyyyo..',
      ],
    },
    // Forehead under the cap band (the base has a fringe there that read as spectacles).
    { x: BODY_X, y: 5, rows: ['......sss.......'] },
    { x: BODY_X, y: 7, rows: ['......m.mm......'] },
  ],
  hideBack: { m: 'h' },
});

/** The bandit cultivator: a washed-out disciple under a straw hat, masked, sabre at the hip. */
export const BANDIT_CULTIVATOR: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.bandit_cultivator',
  anims: ['idle', 'walk', 'ready', 'attack', 'hurt', 'stagger'],
  alias: { ready: 'stance_sword' },
  remap: { p: 'h' }, // no jade pin under the hat
  palette: {
    r: '#9a9480', // faded robe, lit
    R: '#77725f',
    j: '#4f4b3e',
    b: '#6b4a3a', // rope belt
    B: '#4a3226',
    t: '#b59a62', // straw hat
    T: '#7f6a40', // straw shadow
    M: '#465260', // slate face cloth
    N: '#333c48', // cloth shadow
    W: '#7a2a2a', // sabre grip wrap
    G: '#b08d3c', // brass guard
    A: '#3e3630', // scabbard
    x: '#b9b4a6', // notched sabre, dull
    z: '#cfcabb',
    i: '#b08d3c',
    n: '#7a2a2a',
  },
  layers: [
    {
      x: BODY_X,
      y: 1,
      rows: [
        '.........oo.....',
        '.......ootToo...',
        '.....oottttTTo..',
        '...ootttttttTToo',
        '....ooooooooooo.',
      ],
    },
    { x: BODY_X, y: 7, rows: ['......MMMMN.....', '.......MMNN.....'] },
    {
      x: BODY_X + 13,
      y: 11,
      rows: ['.o.', 'oWo', 'oGo', 'oAo', 'oAo', 'oAo', 'oAo', 'oAo', '.o.'],
      anims: ['idle', 'walk'],
    },
  ],
  hideBack: { M: 'h', N: 'h' },
});

/** Old Bai the sweeper: white hair and beard, a wooden pin, hands clasped behind him. */
export const SWEEPER_BAI: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.sweeper_bai',
  anims: ['idle', 'walk'],
  palette: {
    h: '#bdb7ab', // white hair
    H: '#ece8df',
    p: '#8a6a2c', // wooden pin
    s: '#deb593', // weathered skin
    S: '#a97e60',
    r: '#a08f72', // brown hemp robe
    R: '#7d6e56',
    j: '#55493a',
    b: '#5e5040',
    B: '#40372b',
    g: '#ebe7de', // beard
  },
  layers: [
    { x: BODY_X, y: 7, rows: ['......ggggg.....', '......ogggo.....', '.......ggo......', '.......go.......'] },
    // Hands behind the back: the cuffs close over empty sleeves.
    { x: BODY_X + 2, y: 16, rows: ['_oo_', '.__.'], anims: ['idle'] },
  ],
  hideBack: { g: 'h' },
  fps: 1,
});

/** A fellow outer disciple with a red hair ribbon, reading a scroll in the courtyard. */
export const DISCIPLE_READING: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.disciple_reading',
  anims: ['idle'],
  palette: {
    p: '#c44a3a', // red ribbon
    P: '#efe6cf', // scroll paper
    q: '#9a917c', // brushed lines
    u: '#8a6a2c', // scroll rollers
  },
  layers: [
    { x: BODY_X + 1, y: 12, rows: ['.oooooo.', 'ouPqPquo', 'ouPPqPuo', '.oooooo.'] },
    { x: BODY_X + 2, y: 16, rows: ['_oo_', '.__.'] },
  ],
  backViews: false,
  fps: 1,
});

/** A disciple in lotus on the terrace, a blue ribbon in the hair. Only ever sits. */
export const DISCIPLE_MEDITATING: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.disciple_meditating',
  anims: ['meditate'],
  idleFrom: 'meditate',
  palette: { p: '#5f86c4', h: '#3a2b26', H: '#62483c' },
  backViews: false,
  fps: 1,
});

export const NPC_ART: readonly PixelArtDef[] = [
  STEWARD_PANG,
  BANDIT_CULTIVATOR,
  SWEEPER_BAI,
  DISCIPLE_READING,
  DISCIPLE_MEDITATING,
];
