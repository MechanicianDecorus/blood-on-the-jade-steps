/**
 * @module engine/diorama/plan
 * The pure half of the ASCII zone builder (docs/02 §3.1): turns a ZoneDef into
 * plain instance lists that `Terrain.tsx`, `Water.tsx` and `Billboards.tsx` upload to three.js. No three.js here,
 * so Vitest pins the geometry decisions (culling, ramps, water levels, roofs).
 *
 * World space: tile (x, y) has its centre at (x + 0.5, ·, y + 0.5); grid y runs
 * south along +z; one height digit is HEIGHT_STEP_UNITS (0.5) world units.
 * Columns run from PLINTH_Y up to their top, so the map's outer faces show the
 * diorama's cut-away cross-section.
 */
import type { TerrainKind, ZoneDef } from '../../core/schema/world.ts';
import type { Facing, TilePos } from '../../core/schema/primitives.ts';
import {
  DIRECTION_DELTAS,
  HEIGHT_STEP_UNITS,
  heightAt,
  inBounds,
  stairsProfile,
  standingHeight,
  tileAt,
} from '../../core/world/zones.ts';
import { TILE, hash } from './terrainArt.ts';

export const PLINTH_Y = -1.25;
/** The water surface sits this far below its lowest bank (docs/03 §7). */
export const WATER_DROP = 0.15;
/** Cull-mask bits: a set bit means that side face is visible. */
export const FACE_BIT: Readonly<Record<Facing, number>> = { n: 1, e: 2, s: 4, w: 8 };
const SIDES: readonly Facing[] = ['n', 'e', 's', 'w'];

export interface ColumnInstance {
  readonly x: number;
  readonly z: number;
  readonly kind: TerrainKind;
  /** World y of the top face. */
  readonly top: number;
  /** Which top texture (0–2), from a position hash. */
  readonly variant: number;
  /** FACE_BIT mask of visible side faces. */
  readonly sides: number;
  readonly roof: string | null;
  /** A wall on the camera-facing (south or east) edge of its roof group: fades with the roof. */
  readonly frontWall: boolean;
}

export interface RampInstance {
  readonly x: number;
  readonly z: number;
  readonly low: number;
  readonly high: number;
  readonly toward: Facing;
}

export interface WaterTile {
  readonly x: number;
  readonly z: number;
  readonly surface: number;
  readonly body: number;
}

export interface RoofPlan {
  readonly key: string;
  /** Inclusive tile bounds of every tile carrying the roof key. */
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** World y of the eaves (the tallest wall top in the group). */
  readonly eave: number;
  /** The ridge runs along the group's longer side. */
  readonly ridge: 'x' | 'z';
}

export interface PlacedProp {
  readonly prop: string;
  readonly x: number;
  readonly z: number;
  /** World y the prop stands on. */
  readonly y: number;
  /** Interactable it belongs to, if any (labels and clicks). */
  readonly interactable: string | null;
}

export interface FramingInstance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly flip: boolean;
}

export interface DioramaPlan {
  readonly zoneId: string;
  readonly width: number;
  readonly depth: number;
  readonly columns: readonly ColumnInstance[];
  readonly ramps: readonly RampInstance[];
  readonly water: readonly WaterTile[];
  /** Shore distance per texel (width·16 × depth·16, row-major): 0 on land, 1–6 texels into water. */
  readonly shore: Uint8Array;
  readonly roofs: readonly RoofPlan[];
  readonly props: readonly PlacedProp[];
  readonly bamboo: readonly FramingInstance[];
  readonly maxTop: number;
}

const isWater = (k: TerrainKind | undefined): boolean => k === 'water' || k === 'shallow_water';

/** World y of a tile's top face (stairs: the low landing), or null outside / void. */
function topOf(zone: ZoneDef, x: number, y: number): number | null {
  const t = tileAt(zone, x, y);
  const h = heightAt(zone, x, y);
  if (!t || h === null || t.terrain === 'void') return null;
  return h * HEIGHT_STEP_UNITS;
}

function roofGroups(zone: ZoneDef): RoofPlan[] {
  const groups = new Map<string, { minX: number; maxX: number; minZ: number; maxZ: number; eave: number }>();
  for (let y = 0; y < zone.map.height; y++) {
    for (let x = 0; x < zone.map.width; x++) {
      const t = tileAt(zone, x, y);
      if (!t?.roof) continue;
      const g = groups.get(t.roof) ?? { minX: x, maxX: x, minZ: y, maxZ: y, eave: 0 };
      g.minX = Math.min(g.minX, x);
      g.maxX = Math.max(g.maxX, x);
      g.minZ = Math.min(g.minZ, y);
      g.maxZ = Math.max(g.maxZ, y);
      if (t.terrain === 'wall') g.eave = Math.max(g.eave, topOf(zone, x, y) ?? 0);
      groups.set(t.roof, g);
    }
  }
  return [...groups].map(([key, g]) => ({ key, ...g, ridge: g.maxX - g.minX >= g.maxZ - g.minZ ? 'x' : 'z' }));
}

/** Water bodies by flood fill; each surface sits WATER_DROP below its lowest bank. */
function waterPlan(zone: ZoneDef): WaterTile[] {
  const { width: w, height: h } = zone.map;
  const body = new Int32Array(w * h).fill(-1);
  const out: WaterTile[] = [];
  let next = 0;
  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      if (body[sy * w + sx] !== -1 || !isWater(tileAt(zone, sx, sy)?.terrain)) continue;
      const id = next++;
      const tiles: TilePos[] = [];
      const queue: TilePos[] = [{ x: sx, y: sy }];
      body[sy * w + sx] = id;
      let bank = Infinity;
      while (queue.length > 0) {
        const p = queue.pop() as TilePos;
        tiles.push(p);
        for (const d of SIDES) {
          const nx = p.x + DIRECTION_DELTAS[d].dx;
          const ny = p.y + DIRECTION_DELTAS[d].dy;
          if (!inBounds(zone, nx, ny)) continue;
          if (isWater(tileAt(zone, nx, ny)?.terrain)) {
            if (body[ny * w + nx] === -1) {
              body[ny * w + nx] = id;
              queue.push({ x: nx, y: ny });
            }
          } else {
            const top = topOf(zone, nx, ny);
            if (top !== null) bank = Math.min(bank, top);
          }
        }
      }
      const surface = (Number.isFinite(bank) ? bank : 0.5) - WATER_DROP;
      for (const p of tiles) out.push({ x: p.x, z: p.y, surface, body: id });
    }
  }
  return out;
}

/** Texel distance into the water from the nearest land texel, capped at 6 (chamfer, two passes). */
function shoreDistance(zone: ZoneDef): Uint8Array {
  const W = zone.map.width * TILE;
  const H = zone.map.height * TILE;
  const d = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) d[y * W + x] = isWater(tileAt(zone, Math.floor(x / TILE), Math.floor(y / TILE))?.terrain) ? 6 : 0;
  }
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 6 : (d[y * W + x] ?? 0));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (d[i] !== 0) d[i] = Math.min(d[i] ?? 6, at(x - 1, y) + 1, at(x, y - 1) + 1);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (d[i] !== 0) d[i] = Math.min(d[i] ?? 6, at(x + 1, y) + 1, at(x, y + 1) + 1);
  }
  return d;
}

/**
 * Bamboo framing: one clump per bamboo tile. Clumps on the far (north and
 * west) edges stand tall; those within three tiles of the near (south and
 * east) edges are cut short so they never hide the play area.
 */
function bambooPlan(zone: ZoneDef): FramingInstance[] {
  const out: FramingInstance[] = [];
  const { width: w, height: h } = zone.map;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (tileAt(zone, x, y)?.terrain !== 'bamboo') continue;
      const r = hash(`${zone.id}:${x},${y}`);
      const near = y >= h - 3 || x >= w - 3;
      const scale = near ? 0.45 + ((r >>> 8) % 16) / 100 : 0.95 + ((r >>> 8) % 40) / 100;
      const jx = (((r >>> 16) % 9) - 4) / 20;
      const jz = (((r >>> 20) % 9) - 4) / 20;
      out.push({ x: x + 0.5 + jx, y: topOf(zone, x, y) ?? 0, z: y + 0.5 + jz, scale, flip: (r & 1) === 1 });
    }
  }
  return out;
}

export function planDiorama(zone: ZoneDef): DioramaPlan {
  const { width: w, height: h } = zone.map;
  const roofs = roofGroups(zone);
  const roofByKey = new Map(roofs.map((r) => [r.key, r]));
  const columns: ColumnInstance[] = [];
  const ramps: RampInstance[] = [];
  let maxTop = 0;
  /** The roof whose cutaway lowers this wall, or null (camera-facing walls of a roof group). */
  const cutRoof = (x: number, y: number): string | null => {
    const t = tileAt(zone, x, y);
    const g = t?.roof ? roofByKey.get(t.roof) : undefined;
    return t?.terrain === 'wall' && g !== undefined && (y === g.maxZ || x === g.maxX) ? g.key : null;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tileAt(zone, x, y);
      const top = topOf(zone, x, y);
      if (!t || top === null) continue;
      maxTop = Math.max(maxTop, top);
      const mine = cutRoof(x, y);
      let sides = 0;
      for (const d of SIDES) {
        const nx = x + DIRECTION_DELTAS[d].dx;
        const ny = y + DIRECTION_DELTAS[d].dy;
        const n = topOf(zone, nx, ny);
        // A wall the cutaway can lower hides nothing, unless it is cut together with this one.
        const theirs = cutRoof(nx, ny);
        const lowerable = theirs !== null && theirs !== mine;
        if (n === null || n < top || lowerable) sides |= FACE_BIT[d];
      }
      const frontWall = mine !== null;
      columns.push({ x, z: y, kind: t.terrain, top, variant: hash(`${x},${y}`) % 3, sides, roof: t.roof ?? null, frontWall });
      const stairs = stairsProfile(zone, x, y);
      if (stairs && stairs.high > stairs.low) {
        ramps.push({ x, z: y, low: stairs.low * HEIGHT_STEP_UNITS, high: stairs.high * HEIGHT_STEP_UNITS, toward: stairs.toward });
      }
    }
  }
  const props: PlacedProp[] = [];
  const place = (prop: string, at: TilePos, interactable: string | null) =>
    props.push({ prop, x: at.x + 0.5, z: at.y + 0.5, y: standingHeight(zone, at.x, at.y) * HEIGHT_STEP_UNITS, interactable });
  for (const p of zone.props) place(p.prop, p.at, null);
  for (const i of zone.interactables) if (i.prop) place(i.prop, i.at, i.id);
  return {
    zoneId: zone.id,
    width: w,
    depth: h,
    columns,
    ramps,
    water: waterPlan(zone),
    shore: shoreDistance(zone),
    roofs,
    props,
    bamboo: bambooPlan(zone),
    maxTop,
  };
}

/** The roof key over a tile (the player is "inside" when it is non-null). */
export function roofOver(zone: ZoneDef, tile: TilePos): string | null {
  return tileAt(zone, tile.x, tile.y)?.roof ?? null;
}

/** World position of a character standing on a tile (stairs: mid-ramp). */
export function standPoint(zone: ZoneDef, tile: TilePos): readonly [number, number, number] {
  return [tile.x + 0.5, standingHeight(zone, tile.x, tile.y) * HEIGHT_STEP_UNITS, tile.y + 0.5];
}
