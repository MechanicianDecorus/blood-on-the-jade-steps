/**
 * @module engine/assets/sprites/props/common
 * Shared colour ramps and the constructor for prop sprites (docs/02 §3.1 step
 * 6 and §8.2). A prop sprite stands on its anchor (bottom centre by default);
 * the manifest decides whether it is a camera-facing billboard or a flat
 * ground decal.
 */
import type { Hex, PixelArtDef } from '../../schema.ts';
import type { SpriteId } from '../../../../core/schema/primitives.ts';
import type { Rows } from '../paperDoll.ts';

export const INK = { o: '#1b1a22' } as const satisfies Record<string, Hex>;
/** Weathered granite: lit, mid, shadow. */
export const STONE = { A: '#aaa69c', a: '#7f7b73', d: '#57544f' } as const satisfies Record<string, Hex>;
/** Old timber: lit, shadow. */
export const WOOD = { W: '#8a5a34', w: '#5e3c22' } as const satisfies Record<string, Hex>;
/** Paper glowing from within: emissive keys for bloom. */
export const GLOW = { L: '#ffd98a', l: '#e0a858' } as const satisfies Record<string, Hex>;

export interface PropArtOptions {
  readonly anchor?: { readonly x: number; readonly y: number };
  readonly normals?: PixelArtDef['normals'];
  readonly emissive?: readonly string[];
  readonly castsShadow?: boolean;
  /** Extra animations beyond the single idle frame. */
  readonly frames?: PixelArtDef['frames'];
  readonly fps?: number;
}

/** Builds a one-frame prop sprite; size comes from the rows themselves. */
export function propArt(
  id: SpriteId,
  rows: Rows,
  palette: Readonly<Record<string, Hex>>,
  opts: PropArtOptions = {},
): PixelArtDef {
  const width = rows[0]?.length ?? 0;
  const height = rows.length;
  return {
    id,
    width,
    height,
    palette,
    frames: opts.frames ?? { idle: [rows] },
    fps: opts.fps ?? 1,
    anchor: opts.anchor ?? { x: width >> 1, y: height - 1 },
    ...(opts.emissive ? { emissive: opts.emissive } : {}),
    normals: opts.normals ?? 'bevel',
    castsShadow: opts.castsShadow ?? true,
  };
}
