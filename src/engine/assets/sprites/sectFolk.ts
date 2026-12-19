/**
 * @module engine/assets/sprites/sectFolk
 * The sect's elders, officials and traders (docs/02 §6, docs/03 §6), built by
 * paper-doll from the disciple body: palette swaps plus accessory layers (caps,
 * beards, staffs, satchels). Layer coordinates are canvas pixels on the 32-px
 * canvas (body box at BODY_X; head top row 1, feet on row 22). They keep only
 * their overworld animations: they stand at their posts in the diorama.
 */
import type { PixelArtDef } from '../schema.ts';
import { OUTER_DISCIPLE } from './outerDisciple.ts';
import { BODY_X, variant, type Rows } from './paperDoll.ts';

const WALKER = ['idle', 'walk'];
/** A staff or crutch shaft: `rows` copies of one row (feet-planted layers). */
const shaft = (row: string, n: number): Rows => Array.from({ length: n }, () => row);

/** Instructor Kuang (邝): cropped hair under a red headband, a black beard, a long staff. */
export const INSTRUCTOR_KUANG: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.instructor_kuang',
  anims: WALKER,
  remap: { p: 'h' },
  palette: {
    h: '#1f1d24',
    H: '#3d3a45',
    r: '#6d6c74', // iron-grey training robe
    R: '#52515a',
    j: '#38373f',
    b: '#a8412f', // red sash
    B: '#77291e',
    d: '#b8382c', // headband
    D: '#7d2219',
    g: '#1f1d24', // beard
    W: '#8a6038', // staff
  },
  layers: [
    { x: BODY_X, y: 4, rows: ['.....odddddddodD', '..............dD', '...............D'] },
    { x: BODY_X, y: 8, rows: ['......oggggo....', '.......ggg......'] },
    { x: BODY_X + 13, y: 0, rows: ['.o.', ...shaft('oWo', 22)], follow: 'feet', anims: ['idle'] },
  ],
  hideBack: { g: 'h' },
  fps: 1,
});

/** Pill Master Ouyang (欧阳): an alchemist's round cap, a long grey beard, ochre robes, a gourd. */
export const PILL_MASTER_OUYANG: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.pill_master_ouyang',
  anims: WALKER,
  palette: {
    h: '#9d978c',
    H: '#c4beb3',
    r: '#c48a4c', // ochre robe
    R: '#9c6a36',
    j: '#684523',
    w: '#efe2c6',
    b: '#5a3a26',
    B: '#3d281a',
    c: '#6b4a2c', // cap
    C: '#8f6a44',
    y: '#d9b04a', // cap knob and band
    g: '#ddd8cd', // beard
    u: '#d6ad52', // gourd
    U: '#94722f',
  },
  layers: [
    { x: BODY_X + 6, y: 0, rows: ['...oyo..', '..occCo.', '_occcCCo', 'occccCCo', 'oyyyyyyo'] },
    { x: BODY_X, y: 7, rows: ['......ggggg.....', '......ogggo.....', '.......ggg......', '.......ggo......', '........g.......'] },
    { x: BODY_X + 11, y: 14, rows: ['..o..', '.ouo.', '.oUo.', 'ouuUo', 'ouuUo', '.ooo.'], follow: 'feet' },
  ],
  hideBack: { g: 'h' },
  fps: 1,
});

/** Physician Su (苏): a white ribbon in the bun, long hair, pale robes with a teal collar, a medicine satchel. */
export const PHYSICIAN_SU: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.physician_su',
  anims: WALKER,
  palette: {
    h: '#221c24',
    H: '#4a3a4e',
    p: '#efe9dc', // white ribbon knot
    f: '#efe9dc',
    r: '#dbe6e0', // pale physician's robe
    R: '#aec7bf',
    j: '#6d8f87',
    w: '#4e8f87', // teal collar
    b: '#4e8f87',
    B: '#356961',
    M: '#8a5a3a', // satchel
    m: '#61402a',
    K: '#c0392b', // red cross
  },
  layers: [
    { x: BODY_X + 12, y: 1, rows: ['.ff', 'ff.', '.f.'] },
    { x: BODY_X + 12, y: 5, rows: ['oho', 'ohho', '.oho', '..o'] },
    { x: BODY_X + 10, y: 14, rows: ['.oooo', 'oMKMo', 'oKKKo', 'oMKmo', 'ooooo'], follow: 'feet' },
  ],
  fps: 1,
});

/** Elder Wen (温): a black scholar's cap, white hair and a long white beard, ink-blue robes. */
export const ELDER_WEN: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.elder_wen',
  anims: WALKER,
  palette: {
    h: '#cfcac0',
    H: '#eeeae2',
    r: '#56658a', // ink-blue robe
    R: '#41506e',
    j: '#2b3550',
    b: '#b9a77a', // pale gold sash
    B: '#857652',
    c: '#24232b', // scholar's cap
    C: '#44424f',
    g: '#f0ece4', // beard
  },
  layers: [
    { x: BODY_X + 6, y: 0, rows: ['.oooooo.', 'occccCCo', 'occccCCo', 'oooooooo'] },
    {
      x: BODY_X,
      y: 7,
      rows: ['......ggggg.....', '......ogggo.....', '......gggg......', '.......ggg......', '.......ggo......', '........g.......'],
    },
  ],
  hideBack: { g: 'h' },
  fps: 1,
});

/** Auntie Rong (荣): grey hair, a long gold pin, maroon robes, a jeweller's loupe at her eye. */
export const AUNTIE_RONG: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.auntie_rong',
  anims: WALKER,
  palette: {
    h: '#77727f',
    H: '#a5a0ad',
    p: '#d8ac4a', // gold pin
    r: '#83434f', // maroon robe
    R: '#62303b',
    j: '#401c26',
    w: '#d9c7a8',
    b: '#2e2b33',
    B: '#1c1a20',
    G: '#e8c25a', // loupe rim
  },
  layers: [
    { x: BODY_X + 4, y: 1, rows: ['pp...', '.p...'] },
    { x: BODY_X, y: 6, rows: ['..........G.....', '...........G....'] },
  ],
  hideBack: { G: 'h' },
  fps: 1,
});

/** Lame Feng (冯): a blue headband, an eye patch, patched brown robes, a crutch under the arm. */
export const LAME_FENG: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.lame_feng',
  anims: WALKER,
  remap: { p: 'h' },
  palette: {
    h: '#3a3530',
    H: '#5c554c',
    r: '#8b7a5e', // patched brown robe
    R: '#6b5d47',
    j: '#463d2f',
    w: '#cfc2a4',
    b: '#5e3f2a',
    B: '#3d281a',
    d: '#3c4a6a', // headband
    M: '#17161c', // eye patch
    q: '#5e6b52', // patches
    W: '#7a5a3a', // crutch
  },
  layers: [
    { x: BODY_X, y: 4, rows: ['.....odddddddo..', '...........M....', '.........MM.....'] },
    { x: BODY_X, y: 17, rows: ['..........qq....', '..........qq....'], follow: 'feet', anims: ['idle'] },
    { x: BODY_X - 2, y: 10, rows: ['oWWWo', ...shaft('.oWo.', 11), '.ooo.'], follow: 'feet', anims: ['idle'] },
  ],
  hideBack: { M: 'h' },
  fps: 1,
});

/**
 * Examiner Yan (严): a winged black official's cap with a gold band, white
 * robes over a crimson collar, a long thin beard, and the jade tablet (笏) of
 * his office held before his chest while he stands in judgement.
 */
export const EXAMINER_YAN: PixelArtDef = variant(OUTER_DISCIPLE, {
  id: 'sprite.examiner_yan',
  anims: WALKER,
  palette: {
    h: '#23202a',
    H: '#45404f',
    r: '#e4e0d4', // white examiner's robe
    R: '#bdb7a5',
    j: '#857e6b',
    w: '#a3302c', // crimson collar
    b: '#c9a24a', // gold sash
    B: '#8f6f2c',
    c: '#1f1e26', // cap
    C: '#3b3946',
    y: '#c9a24a', // cap band
    m: '#3a3440', // beard
    g: '#a8dcc0', // jade tablet, lit
    G: '#5f9a80', // jade tablet, edge
  },
  layers: [
    {
      x: BODY_X,
      y: 0,
      rows: ['.......oooo.....', '......occCCo....', '......occcCo....', '.oo..occccCCo.oo', 'oCCooyyyyyyyooCo', '.oo...........o.'],
    },
    // Brow under the cap band: the fringe there read as spectacles.
    { x: BODY_X, y: 5, rows: ['......sss.......'] },
    { x: BODY_X, y: 7, rows: ['......m.mm......'] },
    { x: BODY_X, y: 8, rows: ['.......mm.......', '........m.......'] },
    { x: BODY_X, y: 10, rows: ['..oo....', '.ogGo...', '.ogGo...', '.ogGo...', '.ogGo...', '.osSo...'], anims: ['idle'] },
  ],
  hideBack: { m: 'h', g: 'r', G: 'R' },
  fps: 1,
});

export const SECT_FOLK_ART: readonly PixelArtDef[] = [
  INSTRUCTOR_KUANG,
  PILL_MASTER_OUYANG,
  PHYSICIAN_SU,
  ELDER_WEN,
  AUNTIE_RONG,
  LAME_FENG,
  EXAMINER_YAN,
];
