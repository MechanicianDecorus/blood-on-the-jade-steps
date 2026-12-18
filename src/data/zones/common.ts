/**
 * @module data/zones/common
 * Shared zone-authoring helpers (docs/03 §7). Each zone is a pair of text grids,
 * legend keys over height digits (one digit = 0.5 world units), checked by
 * core/world/zoneValidate.ts (legal, walkable steps, reachable from spawn,
 * bidirectional exits).
 *
 * Authoring conventions:
 *  - Camera sits to the south-east, so tall things (bamboo groves, halls) go
 *    north and west; low things (streams, ledges) south and east.
 *  - Uppercase legend keys mark prop footprints: the same ground, not walkable.
 *  - Raised floors are bordered by a balustrade (`L`) except at `=` stairs, so
 *    every walkable neighbour pair stays climbable (no invisible walls).
 *  - Water digits are the bed; the surface floats just below the banks.
 */
import type { Facing, TileDef, TilePos, ZoneExitDef, ZoneId } from '../../core/schema/index.ts';

export function exit(tiles: readonly TilePos[], to: ZoneId, arrive: TilePos, facing: Facing): ZoneExitDef {
  return { tiles, to, arrive, facing };
}

/** Ground every outdoor zone shares. */
export const OUTDOOR: Readonly<Record<string, TileDef>> = {
  B: { terrain: 'bamboo', walkable: false },
  R: { terrain: 'rock', walkable: false },
  ',': { terrain: 'packed_earth', walkable: true },
  P: { terrain: 'packed_earth', walkable: false },
  '"': { terrain: 'grass', walkable: true },
  G: { terrain: 'grass', walkable: false },
  m: { terrain: 'moss', walkable: true },
  o: { terrain: 'flagstone', walkable: true },
  O: { terrain: 'flagstone', walkable: false },
  L: { terrain: 'flagstone', walkable: false },
  '=': { terrain: 'stairs', walkable: true },
  '~': { terrain: 'shallow_water', walkable: false },
  w: { terrain: 'water', walkable: false },
  d: { terrain: 'wood_deck', walkable: true },
};

/** Only the legend keys a map actually uses (validateZone refuses unused keys). */
export function legendFor(rows: readonly string[], ...tables: readonly Readonly<Record<string, TileDef>>[]): Record<string, TileDef> {
  const used = new Set(rows.join(''));
  const out: Record<string, TileDef> = {};
  for (const table of tables) for (const [k, v] of Object.entries(table)) if (used.has(k)) out[k] = v;
  return out;
}
