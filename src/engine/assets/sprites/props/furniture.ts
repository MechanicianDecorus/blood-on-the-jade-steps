/**
 * @module engine/assets/sprites/props/furniture
 * Indoor and veranda props: the meditation mat and bedroll (flat ground decals,
 * drawn top-down), the chest, the scroll shelf, the infirmary's herb cabinet
 * and the courtyard's stone bench (camera-facing billboards).
 */
import type { PixelArtDef } from '../../schema.ts';
import { INK, STONE, WOOD, propArt } from './common.ts';

/** A woven straw cushion (蒲团) seen from above, a jade cloth at its heart. */
export const MEDITATION_MAT: PixelArtDef = propArt(
  'sprite.prop_meditation_mat',
  [
    '....oooooo....',
    '..ooyyyyyyoo..',
    '.oyyYYYYYYyyo.',
    '.oyYYyyyyYYyo.',
    'oyYYyGGGGyYYyo',
    'oyYyGGggGGyYyo',
    'oyYyGgggGGyYyo',
    'oyYyGGgGGGyYyo',
    'oyYYyGGGGyYYyo',
    '.oyYYyyyyYYyo.',
    '.oyyYYYYYYyyo.',
    '..ooyyyyyyoo..',
    '....oooooo....',
  ],
  { ...INK, y: '#c2a466', Y: '#97793f', G: '#4f8a72', g: '#3a6a57' },
  { anchor: { x: 7, y: 6 }, normals: 'sphere', castsShadow: false },
);

/** A sleeping mat seen from above: pillow, quilt folded at the foot, straw edge. */
export const BEDROLL: PixelArtDef = propArt(
  'sprite.prop_bedroll',
  [
    '.oooooooooo.',
    'oPPPPPPPPPPo',
    'oPpppppppPPo',
    '.oooooooooo.',
    'oWWWWWWWWWWo',
    'oQQdQQQQdQQo',
    'oQdQdQQdQdQo',
    'oQQdQQQQdQQo',
    'oQQQQQQQQQQo',
    'oQQdQQQQdQQo',
    'oQdQdQQdQdQo',
    'oQQdQQQQdQQo',
    'oqqqqqqqqqqo',
    'oMMMMMMMMMMo',
    'oooooooooooo',
  ],
  // An indigo-dyed quilt with a pale lattice over a straw mat: cloth, not glass.
  { ...INK, P: '#e8e0cc', p: '#bdb39a', W: '#e3dccb', Q: '#4a4f7a', d: '#d8cfb4', q: '#33375a', M: '#b39a62' },
  { anchor: { x: 6, y: 7 }, normals: 'sphere', castsShadow: false },
);

export const WOODEN_CHEST: PixelArtDef = propArt(
  'sprite.prop_wooden_chest',
  [
    '.oooooooooooooo.',
    'oWWWWWWWWWWWWwwo',
    'oWwwwwwwwwwwwwwo',
    'oGoooooGGoooooGo',
    'oGWWWWWGGWWWWwGo',
    'oGWWWWWoGoWWWwGo',
    'oGWwWWWWWWWWwwGo',
    'oGWWWWWWWWWWwwGo',
    'oGWWwWWWWWWWwwGo',
    'oGGGGGGGGGGGGGGo',
    'oooooooooooooooo',
    '.oo..........oo.',
  ],
  { ...INK, ...WOOD, G: '#b08d3c' },
);

export const SCROLL_SHELF: PixelArtDef = propArt(
  'sprite.prop_scroll_shelf',
  [
    'oooooooooooooooo',
    'oWWWWWWWWWWWWwwo',
    'oWkkkkkkkkkkkkwo',
    'oWkPPkPRkPPkkkwo',
    'oWPPPPPRPPPPkkwo',
    'oWPpPPpRPpPPpkwo',
    'oWWWWWWWWWWWWwwo',
    'oWkkkkkkkkkkkkwo',
    'oWkkPPkPPkkPPkwo',
    'oWkPPPPPPPkPPPwo',
    'oWkPpPPpPPkPpPwo',
    'oWWWWWWWWWWWWwwo',
    'oWkkkkkkkkkkkkwo',
    'oWPPkkPPkPPkkkwo',
    'oWPPPkPPPPPPkkwo',
    'oWPpPkPpPPpPkkwo',
    'oWWWWWWWWWWWWwwo',
    'oWwwwwwwwwwwwwwo',
    'oooooooooooooooo',
    '.ow..........wo.',
    '.oo..........oo.',
  ],
  { ...INK, ...WOOD, k: '#2c2420', P: '#e6dcc0', p: '#b8ab8a', R: '#a3242b' },
);

/** The infirmary's apothecary cabinet: a wall of little drawers with brass pulls. */
export const HERB_CABINET: PixelArtDef = propArt(
  'sprite.prop_herb_cabinet',
  [
    'oooooooooooooooo',
    'oDDDDDDDDDDDDDdo',
    'oooooooooooooooo',
    'oWWWWoWWWWoWWWwo',
    'oWWGWoWWGWoWWGwo',
    'oooooooooooooooo',
    'oWWWWoWWWWoWWWwo',
    'oWWGWoWWGWoWWGwo',
    'oooooooooooooooo',
    'oWWWWoWWWWoWWWwo',
    'oWWGWoWWGWoWWGwo',
    'oooooooooooooooo',
    'oWWWWoWWWWoWWWwo',
    'oWWGWoWWGWoWWGwo',
    'oooooooooooooooo',
    'oWWWWWWWWWWWWWwo',
    'oWWWWWWoGWWWWWwo',
    'oWWWWWWWWWWWWWwo',
    'oooooooooooooooo',
    '.oo..........oo.',
  ],
  { ...INK, ...WOOD, D: '#7a2e2a', d: '#521e1c', G: '#c9a24a' },
);

export const STONE_BENCH: PixelArtDef = propArt(
  'sprite.prop_stone_bench',
  [
    'oooooooooooooooo',
    'oAAAAAAAAAAAAaao',
    'oaaaaaaaaaaaaddo',
    'oooooooooooooooo',
    '.oAao......oAao.',
    '.oAao......oAdo.',
    '.oaao......oado.',
    '.oooo......oooo.',
  ],
  { ...INK, ...STONE },
);

export const FURNITURE_ART: readonly PixelArtDef[] = [
  MEDITATION_MAT,
  BEDROLL,
  WOODEN_CHEST,
  SCROLL_SHELF,
  HERB_CABINET,
  STONE_BENCH,
];
