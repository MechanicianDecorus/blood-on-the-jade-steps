/**
 * @module engine/assets/sprites/props/lights
 * Props that carry a point light (docs/02 §3.4): paper lanterns, the lantern
 * post, stone lanterns and the bronze incense burner. Their glowing keys are
 * emissive, so bloom catches them even when the light itself is culled.
 */
import type { PixelArtDef } from '../../schema.ts';
import { GLOW, INK, STONE, WOOD, propArt } from './common.ts';

export const PAPER_LANTERN: PixelArtDef = propArt(
  'sprite.prop_paper_lantern',
  [
    '...oooo...',
    '..oRRRRo..',
    '.oLLLLLLo.',
    'oLLLLLLLLo',
    'oLlLLLLlLo',
    'oLlLLLLlLo',
    'oLLLLLLLLo',
    'oLlLLLLlLo',
    'oLLLLLLLLo',
    '.oLLLLLLo.',
    '..oRRRRo..',
    '...oyyo...',
    '....oo....',
    '...oWWo...',
    '...oWWo...',
    '...oWWo...',
    '...owWo...',
    '..oWWWwo..',
    '.oWWWWwwo.',
    '.oooooooo.',
  ],
  { ...INK, ...GLOW, ...WOOD, R: '#a3242b', y: '#c9a24a' },
  { emissive: ['L', 'l'], normals: 'sphere' },
);

export const LANTERN_POST: PixelArtDef = propArt(
  'sprite.prop_lantern_post',
  [
    '...oooooo...',
    '..oyyyyyYo..',
    '.oyyyyyyyYo.',
    'ooooooooooo.',
    '..oLLLLLLo..',
    '..oLlLLlLo..',
    '..oLlLLlLo..',
    '..oLLLLLLo..',
    '..oooooooo..',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '...ooWwoo...',
    '..oWWWWwwo..',
    '...ooWwoo...',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '....oWwo....',
    '...oAAado...',
    '..oAAaaado..',
    '..oooooooo..',
  ],
  { ...INK, ...GLOW, ...WOOD, ...STONE, y: '#3a3440', Y: '#26222c' },
  { emissive: ['L', 'l'] },
);

export const STONE_LANTERN: PixelArtDef = propArt(
  'sprite.prop_stone_lantern',
  [
    '......oo......',
    '.....oAao.....',
    '....oAAaao....',
    '..ooAAAaaaoo..',
    '.oAAAAAaaaaao.',
    'oddddddddddddo',
    '.oooooooooooo.',
    '..oAaoLLoado..',
    '..oAaoLLoado..',
    '..oAaoLLoado..',
    '..oAaaaaaado..',
    '.oAAaaaaaaddo.',
    '.oooooooooooo.',
    '....oAaado....',
    '....oAaado....',
    '....oAaado....',
    '....oAaado....',
    '....oAaado....',
    '...oAAaaddo...',
    '..oAAAaaaddo..',
    '.oAAAaaaaaddo.',
    '.oooooooooooo.',
  ],
  { ...INK, ...GLOW, ...STONE },
  { emissive: ['L'] },
);

export const INCENSE_BURNER: PixelArtDef = propArt(
  'sprite.prop_incense_burner',
  [
    '.......k......',
    '......k.......',
    '......k.......',
    '.......k......',
    '.oo...k....oo.',
    '.oZo..k...oZo.',
    'ooZooooooooZoo',
    'oZZZEEEEEEZZZo',
    'oZZZZZZZzzzzzo',
    '.oZZZZZzzzzzo.',
    '.oZZZZZzzzzzo.',
    '..oZZZZzzzzo..',
    '...oooooooo...',
    '...oZo..oZo...',
    '..oZo....oZo..',
    '..ooo....ooo..',
  ],
  { ...INK, Z: '#9a7a44', z: '#5e4626', E: '#ff9a52', k: '#a8a398' },
  { emissive: ['E'] },
);

export const LIGHT_PROP_ART: readonly PixelArtDef[] = [PAPER_LANTERN, LANTERN_POST, STONE_LANTERN, INCENSE_BURNER];
