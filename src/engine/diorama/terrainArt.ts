/**
 * @module engine/diorama/terrainArt
 * Procedural 16×16 terrain textures, 16 texels per world unit (docs/02 §1 and
 * §3.1). Pure and deterministic (an engine-local PRNG seeded per tile, never
 * the sim RNG). Each terrain kind gets a strip of six tiles:
 *
 *   [top 0][top 1][top 2][cliff][deep][plinth]
 *
 * Tops are picked per tile by a hash of its position. `cliff` is the first unit
 * below a column's top edge and carries the lip (grass fringe, slab edge, roof
 * beam). `deep` repeats below that, and `plinth` is the diorama's cut-away
 * cross-section under ground level (y < 0). Palette: ink `#1b1a22`, jade accents.
 */
import type { TerrainKind } from '../../core/schema/world.ts';
import { parseHex, type RasterImage } from '../sprites/pixelArt.ts';

export const TILE = 16;
export const STRIP = ['top0', 'top1', 'top2', 'cliff', 'deep', 'plinth'] as const;
export type StripTile = (typeof STRIP)[number];

type RGB = readonly [number, number, number];
const hex = (h: `#${string}`): RGB => parseHex(h);
const INK = hex('#1b1a22');

/** mulberry32: a tiny presentation PRNG (engine-local, never touches run.rng). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a string hash for seeding. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** A 16×16 painter over RGB cells. */
class Tile {
  readonly px: RGB[] = Array.from({ length: TILE * TILE }, () => INK);
  readonly rnd: () => number;
  constructor(seed: string) {
    this.rnd = prng(hash(seed));
  }
  set(x: number, y: number, c: RGB): void {
    if (x >= 0 && y >= 0 && x < TILE && y < TILE) this.px[y * TILE + x] = c;
  }
  get(x: number, y: number): RGB {
    return this.px[(((y % TILE) + TILE) % TILE) * TILE + (((x % TILE) + TILE) % TILE)] ?? INK;
  }
  /** Fills with a ramp, each texel nudged one step up or down at random. */
  mottle(ramp: readonly RGB[], base: number, jitter = 0.35): void {
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const r = this.rnd();
        const k = r < jitter / 2 ? base - 1 : r > 1 - jitter / 2 ? base + 1 : base;
        this.set(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, k))] ?? INK);
      }
    }
  }
  speckle(c: RGB, count: number, rows: [number, number] = [0, TILE]): void {
    for (let i = 0; i < count; i++) this.set(Math.floor(this.rnd() * TILE), rows[0] + Math.floor(this.rnd() * (rows[1] - rows[0])), c);
  }
  int(n: number): number {
    return Math.floor(this.rnd() * n);
  }
}

// ── Ramps (dark → light) ─────────────────────────────────────────────────────
const STONE = ['#4a4740', '#6f6b62', '#8a867b', '#a39f94', '#bab6aa'].map((h) => hex(h as `#${string}`));
const EARTH = ['#3e2f22', '#5e4834', '#7a5f42', '#8a6e4e', '#9c7f5b'].map((h) => hex(h as `#${string}`));
const GRASS = ['#2f4f22', '#3c6128', '#4d7a34', '#5d8a3e', '#6fa04a', '#8cbf5a'].map((h) => hex(h as `#${string}`));
const MOSS = ['#2a4234', '#355a42', '#3f6a4a', '#4f7a4f', '#62905a'].map((h) => hex(h as `#${string}`));
const WOOD = ['#3a2616', '#5a3a22', '#74502f', '#86592f', '#9a6b42', '#a87a4e'].map((h) => hex(h as `#${string}`));
const BED = ['#22343a', '#2f474c', '#3d5a5c', '#4f6e6a', '#6a8a80'].map((h) => hex(h as `#${string}`));
const ROCK = ['#3c3e45', '#55575e', '#6a6c72', '#7d7f85', '#9a9ca2'].map((h) => hex(h as `#${string}`));
const PLASTER = ['#9d9686', '#b9b2a0', '#d0c8b4', '#ddd5c1'].map((h) => hex(h as `#${string}`));
const LITTER = ['#24301e', '#2f3a24', '#3e4a2e', '#55603a', '#6e6a3e'].map((h) => hex(h as `#${string}`));
const SOIL = ['#17151a', '#221d20', '#2e2723', '#3b322a'].map((h) => hex(h as `#${string}`));
const JADE = hex('#4fae8a');
const FLOWERS = [hex('#e8e2d0'), hex('#e0c25a'), hex('#d98aa0')];

const pick = <T,>(arr: readonly T[], i: number): T => arr[Math.max(0, Math.min(arr.length - 1, i))] as T;

/** Flagstone slabs: running-bond mortar, bevelled slab edges, per-slab shade. */
function slabs(t: Tile, rows: readonly number[], cols: readonly (readonly number[])[], moss: number): void {
  const bounds = [0, ...rows, TILE];
  for (let r = 0; r + 1 < bounds.length; r++) {
    const y0 = bounds[r] ?? 0;
    const y1 = bounds[r + 1] ?? TILE;
    const cuts = [0, ...(cols[r] ?? []), TILE];
    for (let c = 0; c + 1 < cuts.length; c++) {
      const x0 = cuts[c] ?? 0;
      const x1 = cuts[c + 1] ?? TILE;
      const shade = 2 + t.int(3) - 1;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const edgeHi = y === y0 + 1 || x === x0 + 1;
          const edgeLo = y === y1 - 1 || x === x1 - 1;
          const mortar = y === y0 || x === x0;
          const n = t.rnd() < 0.2 ? -1 : 0;
          t.set(x, y, mortar ? pick(STONE, 0) : pick(STONE, shade + n + (edgeHi ? 1 : 0) - (edgeLo ? 1 : 0)));
        }
      }
    }
  }
  for (let i = 0; i < moss; i++) {
    const x = t.int(TILE);
    const y = t.int(TILE);
    if (t.get(x, y) === pick(STONE, 0)) t.set(x, y, pick(MOSS, 2 + t.int(2)));
  }
}

/** Ashlar blocks for stone walls and terrace faces. */
function ashlar(t: Tile, lip: boolean): void {
  for (let y = 0; y < TILE; y++) {
    const course = Math.floor(y / 5);
    const offset = course % 2 === 0 ? 0 : 4;
    for (let x = 0; x < TILE; x++) {
      const joint = y % 5 === 4 || (x + offset) % 8 === 7;
      t.set(x, y, joint ? pick(STONE, 0) : pick(STONE, 1 + (t.rnd() < 0.3 ? 1 : 0) + (y % 5 === 0 ? 1 : 0)));
    }
  }
  if (lip) for (let x = 0; x < TILE; x++) {
    t.set(x, 0, pick(STONE, 4));
    t.set(x, 1, pick(STONE, 3));
    t.set(x, 2, pick(STONE, 0));
  }
}

/** Earth strata with stones; `lip` paints a top fringe in the given ramp. */
function earthFace(t: Tile, lipRamp: readonly RGB[] | null, ramp: readonly RGB[] = EARTH): void {
  t.mottle(ramp, 2, 0.4);
  for (let y = 3; y < TILE; y += 5) for (let x = 0; x < TILE; x++) if (t.rnd() < 0.6) t.set(x, y, pick(ramp, 1));
  for (let i = 0; i < 3; i++) {
    const x = t.int(TILE - 1);
    const y = 4 + t.int(TILE - 5);
    t.set(x, y, pick(STONE, 3));
    t.set(x + 1, y, pick(STONE, 2));
    t.set(x, y + 1, pick(STONE, 0));
  }
  if (lipRamp) {
    for (let x = 0; x < TILE; x++) {
      const len = 2 + (t.rnd() < 0.4 ? 1 : 0) + (t.rnd() < 0.15 ? 1 : 0);
      for (let y = 0; y < len; y++) t.set(x, y, pick(lipRamp, y === 0 ? lipRamp.length - 2 : 2));
      t.set(x, len, pick(ramp, 0));
    }
  }
}

function planks(t: Tile, vertical: boolean): void {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const along = vertical ? x : y;
      const across = vertical ? y : x;
      const plank = Math.floor(along / 4);
      const gap = along % 4 === 3;
      const grain = (across + plank * 5) % 7 === 0 ? -1 : 0;
      const nail = !vertical && (across === 1 || across === 14) && along % 4 === 1;
      t.set(x, y, gap ? pick(WOOD, 0) : nail ? pick(WOOD, 1) : pick(WOOD, 3 + (plank % 2) + grain + (t.rnd() < 0.15 ? 1 : 0)));
    }
  }
}

function paint(kind: TerrainKind, which: StripTile): Tile {
  const t = new Tile(`${kind}:${which}`);
  const v = which === 'top0' ? 0 : which === 'top1' ? 1 : 2;
  const top = which.startsWith('top');
  if (which === 'plinth') {
    t.mottle(SOIL, 2, 0.5);
    for (let y = 2; y < TILE; y += 6) for (let x = 0; x < TILE; x++) if (t.rnd() < 0.7) t.set(x, y, pick(SOIL, 3));
    t.speckle(pick(STONE, 1), 3);
    return t;
  }
  switch (kind) {
    case 'flagstone':
      if (top) slabs(t, v === 2 ? [6] : [7], v === 0 ? [[9], [4, 12]] : v === 1 ? [[5, 12], [8]] : [[7], [3, 11]], v === 2 ? 5 : 1);
      else ashlar(t, which === 'cliff');
      break;
    case 'stairs':
      if (top) {
        // Four treads per tile, risers dark: the ramp's texture (v runs up the slope).
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
          const r = y % 4;
          t.set(x, y, r === 3 ? pick(STONE, 0) : r === 2 ? pick(STONE, 1) : pick(STONE, 3 + (r === 0 ? 1 : 0) - (t.rnd() < 0.15 ? 1 : 0)));
        }
      } else ashlar(t, which === 'cliff');
      break;
    case 'packed_earth':
      if (top) {
        t.mottle(EARTH, 3, 0.45);
        t.speckle(pick(EARTH, 4), 6);
        for (let i = 0; i < 2 + v; i++) {
          const x = t.int(TILE - 1);
          const y = t.int(TILE - 1);
          t.set(x, y, pick(STONE, 3));
          t.set(x + 1, y + 1, pick(EARTH, 1));
        }
      } else earthFace(t, which === 'cliff' ? EARTH.slice(2) : null);
      break;
    case 'grass':
      if (top) {
        t.mottle(GRASS, 2, 0.4);
        for (let i = 0; i < 14; i++) {
          const x = t.int(TILE);
          const y = 1 + t.int(TILE - 1);
          t.set(x, y, pick(GRASS, 4 + t.int(2)));
          t.set(x, y - 1, pick(GRASS, 3));
          t.set(x, y + 1, pick(GRASS, 1));
        }
        if (v === 2) for (let i = 0; i < 3; i++) t.set(t.int(TILE), t.int(TILE), pick(FLOWERS, t.int(3)));
      } else earthFace(t, which === 'cliff' ? GRASS : null);
      break;
    case 'moss':
      if (top) {
        slabs(t, [8], [[6], [11]], 0);
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (t.rnd() < 0.62 + v * 0.08) t.set(x, y, pick(MOSS, 1 + t.int(4)));
        if (v === 1) t.speckle(JADE, 2);
      } else earthFace(t, which === 'cliff' ? MOSS : null, which === 'deep' ? EARTH : STONE);
      break;
    case 'wood_deck':
      if (top) planks(t, false);
      else {
        planks(t, true);
        if (which === 'cliff') for (let x = 0; x < TILE; x++) {
          t.set(x, 0, pick(WOOD, 5));
          t.set(x, 1, pick(WOOD, 1));
        }
      }
      break;
    case 'water':
    case 'shallow_water':
      if (top) {
        t.mottle(BED, kind === 'water' ? 1 : 2, 0.5);
        for (let i = 0; i < 5; i++) {
          const x = t.int(TILE - 1);
          const y = t.int(TILE - 1);
          t.set(x, y, pick(BED, 4));
          t.set(x + 1, y + 1, pick(BED, 0));
        }
      } else earthFace(t, null, BED);
      break;
    case 'wall':
      if (top) {
        // The wall cap: dark timber beam with a tile ridge.
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) t.set(x, y, y % 8 === 7 ? INK : pick(WOOD, 1 + (y % 8 < 2 ? 1 : 0)));
      } else {
        t.mottle(PLASTER, 2, 0.25);
        for (let i = 0; i < 4; i++) t.set(t.int(TILE), 4 + t.int(TILE - 4), pick(PLASTER, 1));
        for (let y = 0; y < TILE; y++) {
          t.set(0, y, pick(WOOD, 1));
          t.set(1, y, pick(WOOD, 2));
          t.set(2, y, pick(WOOD, 0));
        }
        if (which === 'cliff') for (let x = 0; x < TILE; x++) {
          t.set(x, 0, pick(WOOD, 2));
          t.set(x, 1, pick(WOOD, 1));
          t.set(x, 2, INK);
        }
      }
      break;
    case 'bamboo':
      if (top) {
        t.mottle(LITTER, 2, 0.5);
        for (let i = 0; i < 8; i++) {
          const x = t.int(TILE - 2);
          const y = t.int(TILE);
          t.set(x, y, pick(LITTER, 4));
          t.set(x + 1, y, pick(LITTER, 3));
        }
      } else earthFace(t, which === 'cliff' ? LITTER : null);
      break;
    case 'rock':
      t.mottle(ROCK, top ? 3 : 2, 0.45);
      for (let i = 0; i < (top ? 2 : 3); i++) {
        let x = t.int(TILE);
        for (let y = top ? t.int(8) : 0; y < TILE; y++) {
          t.set(x, y, INK);
          t.set(x + 1, y, pick(ROCK, 4));
          if (t.rnd() < 0.3) x += t.rnd() < 0.5 ? -1 : 1;
          if (top && t.rnd() < 0.2) break;
        }
      }
      if (top) t.speckle(hex('#8fa07a'), 3);
      break;
    case 'void':
      break;
  }
  return t;
}

const strips = new Map<TerrainKind, RasterImage>();

/** The six-tile strip for a terrain kind (96×16 RGBA), cached. */
export function terrainStrip(kind: TerrainKind): RasterImage {
  const hit = strips.get(kind);
  if (hit) return hit;
  const width = TILE * STRIP.length;
  const data = new Uint8ClampedArray(width * TILE * 4);
  STRIP.forEach((which, ti) => {
    const t = paint(kind, which);
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const c = t.get(x, y);
        const i = (y * width + ti * TILE + x) * 4;
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = 255;
      }
    }
  });
  const img = { width, height: TILE, data };
  strips.set(kind, img);
  return img;
}

/** Water and lacquered wood shine; everything else is matte (docs/02 §3.3). */
export function terrainFinish(kind: TerrainKind): 'matte' | 'glossy' {
  return kind === 'water' || kind === 'shallow_water' ? 'glossy' : 'matte';
}
