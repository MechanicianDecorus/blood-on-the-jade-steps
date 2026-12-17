/**
 * @module engine/sprites/atlas
 * Packs the idle frames of many sprites into one RGBA atlas (plus matching
 * normal and emissive atlases), so every prop and background figure in a zone
 * draws as one instanced billboard (docs/02 §9: "sprites with the same atlas
 * share a material and are instanced via an instanceUv attribute"). Pure.
 */
import type { PixelArtDef } from '../assets/schema.ts';
import { spriteNormalMap } from './normals.ts';
import { rasterizeFrame, type RasterImage } from './pixelArt.ts';

export interface AtlasEntry {
  /** Top-left of frame 0, in atlas pixels (top-down rows). */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Idle frames laid out left to right from (x, y). */
  readonly frames: number;
  readonly fps: number;
  readonly anchor: { readonly x: number; readonly y: number };
}

export interface SpriteAtlas {
  readonly image: RasterImage;
  readonly normals: RasterImage;
  /** Emissive pixels only (black elsewhere): lantern paper, embers, Qi glow. */
  readonly emissive: RasterImage;
  readonly entries: ReadonlyMap<string, AtlasEntry>;
}

function blank(width: number, height: number): RasterImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function blit(dst: RasterImage, src: RasterImage, x0: number, y0: number): void {
  for (let y = 0; y < src.height; y++) {
    dst.data.set(src.data.subarray(y * src.width * 4, (y + 1) * src.width * 4), ((y0 + y) * dst.width + x0) * 4);
  }
}

function emissiveOnly(def: PixelArtDef, frame: readonly string[], img: RasterImage): RasterImage {
  const out = blank(img.width, img.height);
  const keys = new Set(def.emissive ?? []);
  if (keys.size === 0) return out;
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!keys.has(row[x] ?? '.')) continue;
      const i = (y * img.width + x) * 4;
      out.data.set(img.data.subarray(i, i + 4), i);
    }
  });
  return out;
}

/** Shelf-packs each sprite's idle strip into an atlas `maxWidth` wide (rows sorted tallest first). */
export function packAtlas(defs: readonly PixelArtDef[], maxWidth = 256): SpriteAtlas {
  const unique = [...new Map(defs.map((d) => [d.id, d])).values()].sort((a, b) => b.height - a.height || a.id.localeCompare(b.id));
  const placed: { def: PixelArtDef; x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  let width = 0;
  for (const def of unique) {
    const w = def.width * (def.frames['idle']?.length ?? 1);
    if (x + w > maxWidth && x > 0) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    placed.push({ def, x, y });
    x += w;
    width = Math.max(width, x);
    shelf = Math.max(shelf, def.height);
  }
  const height = y + shelf;
  // Power-of-two sizes keep every GPU happy with NearestFilter sampling.
  const pw = 1 << Math.ceil(Math.log2(Math.max(1, width)));
  const ph = 1 << Math.ceil(Math.log2(Math.max(1, height)));
  const image = blank(pw, ph);
  const normals = blank(pw, ph);
  const emissive = blank(pw, ph);
  const entries = new Map<string, AtlasEntry>();
  for (const { def, x: px, y: py } of placed) {
    const frames = def.frames['idle'] ?? [];
    frames.forEach((f, i) => {
      const img = rasterizeFrame(def, f);
      blit(image, img, px + i * def.width, py);
      blit(normals, spriteNormalMap(img, def.normals), px + i * def.width, py);
      blit(emissive, emissiveOnly(def, f, img), px + i * def.width, py);
    });
    entries.set(def.id, { x: px, y: py, width: def.width, height: def.height, frames: frames.length, fps: def.fps, anchor: def.anchor });
  }
  return { image, normals, emissive, entries };
}
