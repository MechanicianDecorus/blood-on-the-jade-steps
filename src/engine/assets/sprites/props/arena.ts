/**
 * @module engine/assets/sprites/props/arena
 * Battle arena set pieces (docs/02 §4): the Stone Ring's weapon racks, sect
 * banner and straw training post; the forest's mossy root; the back alley's
 * crates and strung red lanterns. Same text-authored pixel art as every other
 * prop, so the arenas read as the same HD-2D world as the diorama.
 */
import type { PixelArtDef } from '../../schema.ts';
import { GLOW, INK, WOOD, propArt } from './common.ts';

const STEEL = { S: '#c9ced6', s: '#8a919c' } as const;

export const WEAPON_RACK: PixelArtDef = propArt(
  'sprite.prop_weapon_rack',
  [
    '..o.......o.......o.....',
    '.oSo.....oSo.....oyo....',
    '.oSo.....oSo.....oyo....',
    '.oSo....oSSSo....oyo....',
    '.oSo.....oSo.....oyo....',
    'oooooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWWWWo',
    'oooooooooooooooooooooooo',
    '.oso.....oso.....oyo....',
    '.oso.....oso.....oyo....',
    'ooRoo...ooRoo....oyo....',
    '.oro.....oro.....oyo....',
    '.oro.....oro.....oyo....',
    '.ooo.....ooo....oyyyo...',
    'oooooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWWWWo',
    'oooooooooooooooooooooooo',
    '.oWo..............oWo...',
    '.oWo..............oWo...',
    '.oWo..............oWo...',
    'ooWoo............ooWoo..',
    'owwwo............owwwo..',
  ],
  { ...INK, ...WOOD, ...STEEL, R: '#9c2a24', r: '#5e1f1c', y: '#b08a52' },
);

export const SECT_BANNER: PixelArtDef = propArt(
  'sprite.prop_sect_banner',
  [
    '....oyo.....',
    '....oyo.....',
    'oooooooooooo',
    'oyyyyyyyyyyo',
    'oooooooooooo',
    '.oJJJJJJJJo.',
    '.oJJJJJJJJo.',
    '.oJJjjjjJJo.',
    '.oJjPPPPjJo.',
    '.oJjPJJPjJo.',
    '.oJjPPPPjJo.',
    '.oJjJPJJjJo.',
    '.oJjPPPPjJo.',
    '.oJJjjjjJJo.',
    '.oJJJJJJJJo.',
    '.oJJJyyJJJo.',
    '.oJJyJJyJJo.',
    '.oJJJyyJJJo.',
    '.oJJJJJJJJo.',
    '.oJJJJJJJJo.',
    '.ojJJJJJJjo.',
    '.ojJJJJJJjo.',
    '.ojjJJJJjjo.',
    '.oJjJjjJjJo.',
    '.ooJo..oJoo.',
    '..oo....oo..',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '....oWo.....',
    '...ooWoo....',
    '..oAAAAAo...',
    '.oAAaaaaao..',
    '.oooooooo...',
  ],
  { ...INK, ...WOOD, J: '#3f7a64', j: '#2a5546', P: '#e8dcb8', y: '#c9a24a', A: '#9a968c', a: '#6c6962' },
);

export const TRAINING_POST: PixelArtDef = propArt(
  'sprite.prop_training_post',
  [
    '....oooo....',
    '...oTTTto...',
    '...oTTTto...',
    '....oWwo....',
    '..ooTTTtoo..',
    '.oTTTTTTtto.',
    'ooooTTTtoooo',
    '...oTTTto...',
    '...oRRRro...',
    '...oTTTto...',
    '...oTTTto...',
    '...oTTTto...',
    '...oRRRro...',
    '...oTTTto...',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '..ooWWwwoo..',
    '.owwwwwwwwo.',
  ],
  { ...INK, ...WOOD, T: '#d8c07a', t: '#a8904e', R: '#9c2a24', r: '#5e1f1c' },
);

export const CRATE: PixelArtDef = propArt(
  'sprite.prop_crate',
  [
    'oooooooooooooooo',
    'oWWWWWWWWWWWWWwo',
    'oWoooooooooooWwo',
    'oWoWWwWWWwWWoWwo',
    'oWoWwWWWWWwWoWwo',
    'oWoWWwWWWwWWoWwo',
    'oWoWWWwWwWWWoWwo',
    'oWoWWWWwWWWWoWwo',
    'oWoWWWwWwWWWoWwo',
    'oWoWWwWWWwWWoWwo',
    'oWoWwWWWWWwWoWwo',
    'oWoooooooooooWwo',
    'oWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwo',
    'oooooooooooooooo',
  ],
  { ...INK, W: '#8a6038', w: '#5a3c22' },
);

/** A red paper lantern hanging from its cord (the anchor is the cord's top knot). */
export const RED_LANTERN: PixelArtDef = propArt(
  'sprite.prop_red_lantern',
  [
    '....oo....',
    '....oo....',
    '....oo....',
    '...oyyo...',
    '..oRRRRo..',
    '.oRLLLLRo.',
    'oRLLlLLLRo',
    'oRLlLLLLRo',
    'oRLlLLLLRo',
    'oRLLlLLLRo',
    '.oRLLLLRo.',
    '..oRRRRo..',
    '...oyyo...',
    '....yy....',
    '...y..y...',
  ],
  { ...INK, ...GLOW, R: '#b02a22', y: '#c9a24a' },
  { emissive: ['L', 'l'], normals: 'sphere', castsShadow: false, anchor: { x: 5, y: 0 } },
);

export const MOSSY_ROOT: PixelArtDef = propArt(
  'sprite.prop_mossy_root',
  [
    '..........oooo..........',
    '.......oooMMMMoo........',
    '....ooMMMmmMMMMMoo......',
    '..ooMMmmBBBBmmMMMMoo....',
    '.oMMmBBBBbbBBBBmmMMMoo..',
    'oMmBBBbbBBBBBbbBBBBmMMo.',
    'oBBbBBBBBBbBBBBBBbBBBBBo',
    'oBBBBbBBoooooBBBBBbBBBBo',
    '.oBBBBBo.....ooBBBBBBoo.',
    '..ooooo........oooooo...',
  ],
  { ...INK, M: '#6e8a48', m: '#4b6234', B: '#6a5038', b: '#4a3626' },
  { normals: 'sphere' },
);

export const ARENA_PROP_ART: readonly PixelArtDef[] = [WEAPON_RACK, SECT_BANNER, TRAINING_POST, CRATE, RED_LANTERN, MOSSY_ROOT];
