/**
 * @module engine/assets/sprites/outerDisciple
 * Sample text-authored sprite: an Outer Sect disciple in grey-green robes,
 * 16×24 px, two-frame idle (breathing). Proof of the TAPA format (docs/02 §8.2).
 */
import type { PixelArtDef } from '../schema.ts';

const IDLE_A = [
  '......hhhh......',
  '.....hhhhhh.....',
  '.....hsssshh....',
  '.....sseesh.....',
  '.....ssssss.....',
  '......ssss......',
  '.....jrrrrj.....',
  '....rrrjjrrr....',
  '...rrrrjjrrrr...',
  '...rsrrjjrrsr...',
  '...ss.rbbr.ss...',
  '......rrrr......',
  '.....rrrrrr.....',
  '.....rrrrrr.....',
  '.....rrrrrr.....',
  '....rrrrrrrr....',
  '....rrrrrrrr....',
  '....rrr..rrr....',
  '....rrr..rrr....',
  '.....kk..kk.....',
  '.....kk..kk.....',
  '....kkk..kkk....',
  '................',
  '................',
] as const;

const IDLE_B = [
  '................',
  '......hhhh......',
  '.....hhhhhh.....',
  '.....hsssshh....',
  '.....sseesh.....',
  '.....ssssss.....',
  '......ssss......',
  '.....jrrrrj.....',
  '....rrrjjrrr....',
  '...rrrrjjrrrr...',
  '...rsrrjjrrsr...',
  '...ss.rbbr.ss...',
  '.....rrrrrr.....',
  '.....rrrrrr.....',
  '.....rrrrrr.....',
  '....rrrrrrrr....',
  '....rrrrrrrr....',
  '....rrr..rrr....',
  '....rrr..rrr....',
  '.....kk..kk.....',
  '.....kk..kk.....',
  '....kkk..kkk....',
  '................',
  '................',
] as const;

export const OUTER_DISCIPLE: PixelArtDef = {
  id: 'sprite.outer_disciple',
  width: 16,
  height: 24,
  palette: {
    h: '#1b1a22', // hair
    s: '#e8c39e', // skin
    e: '#2a2633', // eyes
    r: '#6f8f7a', // jade-grey robe
    j: '#3f5e52', // robe shadow / collar
    b: '#c9a24a', // belt sash
    k: '#2b2b30', // cloth boots
  },
  frames: { idle: [IDLE_A, IDLE_B] },
  fps: 2,
  anchor: { x: 8, y: 21 },
  normals: 'bevel',
  castsShadow: true,
};
