/**
 * @module engine/assets/sprites/fx
 * World-space effect sprites (docs/02 §7). The suspicion shimmer: a few faint
 * glints that drift over an item, a site or a person whose perceived verdict
 * is `suspicious` (and only then). Emissive, so the bloom gives them a halo.
 */
import type { PixelArtDef } from '../schema.ts';
import { frame } from './paperDoll.ts';

const A = frame([
  '................',
  '................',
  '..........l.....',
  '.........lLl....',
  '..........l.....',
  '................',
  '...l............',
  '................',
  '................',
  '................',
  '............l...',
  '................',
  '....l...........',
  '...lLl..........',
  '....l...........',
  '................',
  '................',
  '..........l.....',
]);
const B = frame([
  '................',
  '.....l..........',
  '................',
  '................',
  '..........l.....',
  '................',
  '..l.............',
  '.lLl............',
  '..l.............',
  '................',
  '................',
  '...........l....',
  '..........lLl...',
  '...........l....',
  '................',
  '................',
  '.....l..........',
  '................',
]);
const C = frame([
  '................',
  '................',
  '................',
  '......l.........',
  '.....lLl........',
  '......l.........',
  '................',
  '.............l..',
  '................',
  '................',
  '..l.............',
  '................',
  '................',
  '................',
  '........l.......',
  '.......lLl......',
  '........l.......',
  '................',
]);

export const SHIMMER: PixelArtDef = {
  id: 'sprite.fx_shimmer',
  width: 16,
  height: 24,
  palette: { L: '#fff3cf', l: '#c9b8ff' },
  frames: { idle: [A, B, C] },
  fps: 3,
  anchor: { x: 8, y: 23 },
  emissive: ['L', 'l'],
  normals: 'flat',
  castsShadow: false,
};

export const FX_ART: readonly PixelArtDef[] = [SHIMMER];
