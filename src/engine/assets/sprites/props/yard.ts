/**
 * @module engine/assets/sprites/props/yard
 * Courtyard and garden props: the well, the notice board, the stone basin,
 * Old Bai's broom, a leaf pile, firewood, and the bamboo clump (also reused,
 * instanced, for the diorama's perimeter framing, docs/02 §3.1).
 */
import type { PixelArtDef, PixelFrame } from '../../schema.ts';
import { overlay } from '../paperDoll.ts';
import { INK, STONE, WOOD, propArt } from './common.ts';

export const WELL: PixelArtDef = propArt(
  'sprite.prop_well',
  [
    '..oooooooooooooooo..',
    '..oWWWWWWWWWWWWWwo..',
    '..oooooooooooooooo..',
    '..oWo....u.....oWo..',
    '..oWo....u.....oWo..',
    '..oWo....u.....oWo..',
    '..oWo...oooo...oWo..',
    '..oWo...oWwo...oWo..',
    '..oWo...oooo...oWo..',
    '..oooooooooooooooo..',
    '.oAAAAAAAAAAAAAAaao.',
    'oAAkkkkkkkkkkkkkkaao',
    'oAkkkkkkkkkkkkkkkkao',
    'oAAkkkkkkkkkkkkkkaao',
    'oAAAAAAAAAAAAAAaaado',
    'oAAAdAAAAdAAAAdaaado',
    'oAAAAAAAAAAAAAaaaddo',
    'oAAdAAAAdAAAAdAaaado',
    'oAAAAAAAAAAAAAaaaddo',
    '.oAAAdAAAAdAAAaaado.',
    '..oooooooooooooooo..',
  ],
  { ...INK, ...STONE, ...WOOD, k: '#1e2a30', u: '#c9b27a' },
);

export const NOTICE_BOARD: PixelArtDef = propArt(
  'sprite.prop_notice_board',
  [
    '....oooooooooooooooo....',
    '..ooyyyyyyyyyyyyyyyyoo..',
    'ooyyyyyyyyyyyyyyyyyyyyoo',
    '.oooooooooooooooooooooo.',
    '..oWo..............oWo..',
    '.oWWWWWWWWWWWWWWWWWWWWo.',
    '.oWbbbbbbbbbbbbbbbbbbWo.',
    '.oWbPPPPbbQQQQbbPPPbbWo.',
    '.oWbPppPbbQqqQbbPpPbbWo.',
    '.oWbPPPPbbQQQQbbPPPbbWo.',
    '.oWbPppPbbQqqQbbbbbbbWo.',
    '.oWbPPPPbbQQQQbPPPPbbWo.',
    '.oWbbbbbbbbbbbbPppPbbWo.',
    '.oWbbbbbbbbbbbbPPPPbbWo.',
    '.oWWWWWWWWWWWWWWWWWWWWo.',
    '.oooooooooooooooooooooo.',
    '..oWo..............oWo..',
    '..oWo..............oWo..',
    '..oWo..............oWo..',
    '..oWo..............oWo..',
    '..oWo..............oWo..',
    '..oWo..............oWo..',
    '..ooo..............ooo..',
  ],
  { ...INK, ...WOOD, y: '#3c4a52', b: '#4a3322', P: '#e8e0c8', p: '#8a8070', Q: '#c4402e', q: '#f0d0a0' },
);

export const STONE_BASIN: PixelArtDef = propArt(
  'sprite.prop_stone_basin',
  [
    '...oooooooooo...',
    '.ooAAAAAAAAaaoo.',
    'oAAqqqqqqqqqqaao',
    'oAqQQqqqqqqqqqao',
    'oAAqqqqqqqqqqaao',
    'oAAAAAAAAaaaaddo',
    'oAAAAAAAaaaaaddo',
    '.oAAAAAAaaaaddo.',
    '..oAAAAaaaaddo..',
    '...oooooooooo...',
    '.....oaaado.....',
    '....oooooooo....',
  ],
  { ...INK, ...STONE, q: '#4f7f92', Q: '#9fd0da' },
);

export const BROOM: PixelArtDef = propArt(
  'sprite.prop_broom',
  [
    '......oo',
    '.....oWo',
    '.....oWo',
    '.....oWo',
    '....oWo.',
    '....oWo.',
    '....oWo.',
    '....oWo.',
    '...oWo..',
    '...oWo..',
    '...oWo..',
    '...oWo..',
    '..oWo...',
    '..oWo...',
    '..oWo...',
    '.oooo...',
    '.oBBo...',
    'oYYYYo..',
    'oYyYyYo.',
    'oYyYYyYo',
    'oyYyYyYo',
    'oYyYyYYo',
    'oooooooo',
  ],
  { ...INK, W: '#8a7a4a', B: '#5a3d28', Y: '#c4a35e', y: '#94783e' },
);

export const LEAF_PILE: PixelArtDef = propArt(
  'sprite.prop_leaf_pile',
  [
    '......o.o.......',
    '....oyoFoyo.....',
    '...oFyFFyFFo....',
    '..oFFyFfFyFFoo..',
    '.oFfFFyFFfFyFFo.',
    'oFFfFFFfFFFFfFFo',
    'oooooooooooooooo',
  ],
  { ...INK, F: '#b5703a', f: '#8a4f2a', y: '#c9a24a' },
);

export const FIREWOOD_STACK: PixelArtDef = propArt(
  'sprite.prop_firewood_stack',
  [
    '.....ooo.ooo....',
    '....oCcCoCcCo...',
    '....oCCCoCCCo...',
    '...ooooooooooo..',
    '..oCcCoCcCoCcCo.',
    '..oCCCoCCCoCCCo.',
    '.ooooooooooooooo',
    'oCcCoCcCoCcCoCco',
    'oCCCoCCCoCCCoCCo',
    'oooooooooooooooo',
  ],
  { ...INK, C: '#c9a06a', c: '#8a6238' },
);

/** Leaf sprays stamped at nodes (rising right, rising left) and a crown at each stalk top. */
const SPRAY_R = ['.....ggg', '...gGGg.', '.gGGg...', 'oGg.....'];
const SPRAY_L = ['ggg.....', '.gGGg...', '...gGGg.', '.....gGo'];
const CROWN = ['..g..g..', '.gGggGg.', 'gGGgGGgg', '.gGGGGg.', '..gGGg..'];
const BAMBOO_W = 16;
const BAMBOO_H = 40;
/** Leaves grow on the upper stretch of each stalk only. */
const LEAF_LINE = 28;
/** Stalks: left column, top row, and which way the first node's spray leans. */
const STALKS: readonly { x: number; top: number; first: 'l' | 'r' }[] = [
  { x: 2, top: 8, first: 'r' },
  { x: 7, top: 2, first: 'l' },
  { x: 12, top: 11, first: 'l' },
];

/**
 * Three outlined stalks, lit on the left, with a darker node band every six
 * rows; a leaf crown on each top and sprays alternating sides at the upper
 * nodes. Built rather than typed so the rhythm of the nodes stays exact.
 */
function bambooClump(): PixelFrame {
  let rows: PixelFrame = Array.from({ length: BAMBOO_H }, () => '.'.repeat(BAMBOO_W));
  for (const s of STALKS) {
    const body: string[] = [];
    for (let y = s.top; y < BAMBOO_H; y++) {
      const node = (y - s.top) % 6 === 5;
      body.push(y === s.top || y === BAMBOO_H - 1 ? 'oooo' : node ? 'onno' : 'oBbo');
    }
    rows = overlay(rows, body, s.x - 1, s.top);
  }
  for (const s of STALKS) {
    let dir = s.first;
    for (let y = s.top + 5; y < LEAF_LINE; y += 6) {
      rows = dir === 'r' ? overlay(rows, SPRAY_R, s.x + 1, y - 3) : overlay(rows, SPRAY_L, s.x - 7, y - 3);
      dir = dir === 'r' ? 'l' : 'r';
    }
    rows = overlay(rows, CROWN, s.x - 3, s.top - 3);
  }
  return rows;
}

export const BAMBOO_CLUMP: PixelArtDef = propArt(
  'sprite.prop_bamboo_clump',
  bambooClump(),
  { ...INK, B: '#9cbf63', b: '#5f8040', n: '#3f5a2c', g: '#74b257', G: '#3f7a3a' },
  { normals: 'bevel' },
);

export const YARD_ART: readonly PixelArtDef[] = [
  WELL,
  NOTICE_BOARD,
  STONE_BASIN,
  BROOM,
  LEAF_PILE,
  FIREWOOD_STACK,
  BAMBOO_CLUMP,
];
