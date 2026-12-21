/**
 * @module engine/diorama/moonPool
 * Where the drowned moon sits on the water (docs/02 §3.5, docs/04 §8.2). On an
 * active night the Moon-Drinking Pool shows a pixel moon disc that is OFFSET
 * from the pool's middle and MIRRORED (its shadowed bite on the wrong side):
 * the diegetic hint that the Inheritance Trial answers left as right. Pure (no
 * three.js), so Vitest pins the placement; Water.tsx draws it in its shader.
 */
import type { TilePos } from '../../core/schema/primitives.ts';
import type { DioramaPlan } from './plan.ts';

export interface MoonDisc {
  /** World x/z of the disc's centre on the water. */
  readonly x: number;
  readonly z: number;
  /** World units (16 px = 1). */
  readonly radius: number;
  /** +1: the bite is on the disc's right (a mirrored waxing moon); −1 on its left. */
  readonly bite: 1 | -1;
}

/** The reflection is pushed this far toward +x of the pool's centre: not where a true reflection would lie. */
export const MOON_OFFSET = { x: 0.32, z: -0.06 } as const;
export const MOON_RADIUS = 0.3;

/**
 * The disc for a spot: over the water body the spot tiles touch (8-neighbours),
 * at the centroid of that body's tiles plus MOON_OFFSET; null without water.
 */
export function moonDiscFor(plan: DioramaPlan, spot: readonly TilePos[], radius = MOON_RADIUS): MoonDisc | null {
  const near = plan.water.filter((w) => spot.some((t) => Math.abs(w.x - t.x) <= 1 && Math.abs(w.z - t.y) <= 1));
  const body = near[0]?.body;
  if (body === undefined) return null;
  const tiles = plan.water.filter((w) => w.body === body);
  const cx = tiles.reduce((s, w) => s + w.x + 0.5, 0) / tiles.length;
  const cz = tiles.reduce((s, w) => s + w.z + 0.5, 0) / tiles.length;
  return { x: cx + MOON_OFFSET.x, z: cz + MOON_OFFSET.z, radius, bite: 1 };
}
