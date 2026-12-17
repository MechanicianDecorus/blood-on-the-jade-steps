/**
 * @module engine/sprites/pixelArt
 * Rasterises text-authored pixel art into RGBA bytes. Pure (no DOM), so it is
 * unit-tested in Vitest; engine code wraps the bytes in a THREE.DataTexture
 * with NearestFilter. See docs/02 §8.2 for the authoring format.
 */
import type { Hex, PixelArtDef, PixelFrame } from '../assets/schema.ts';

export interface RasterImage {
  readonly width: number;
  readonly height: number;
  /** Row-major RGBA, top row first. */
  readonly data: Uint8ClampedArray;
}

export function parseHex(hex: Hex): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || m[1] === undefined) throw new Error(`bad colour "${hex}" (expected #rrggbb)`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Returns a list of human-readable problems; empty = valid. */
export function validatePixelArt(def: PixelArtDef): string[] {
  const problems: string[] = [];
  if ('.' in def.palette) problems.push(`palette must not define '.' (reserved transparent)`);
  for (const key of Object.keys(def.palette)) {
    if (key.length !== 1) problems.push(`palette key "${key}" must be one character`);
  }
  if (!def.frames['idle'] || def.frames['idle'].length === 0) problems.push(`missing 'idle' animation`);
  for (const [anim, frames] of Object.entries(def.frames)) {
    frames.forEach((frame, fi) => {
      if (frame.length !== def.height) {
        problems.push(`${anim}[${fi}]: ${frame.length} rows, expected ${def.height}`);
      }
      frame.forEach((row, y) => {
        if (row.length !== def.width) problems.push(`${anim}[${fi}] row ${y}: ${row.length} cols, expected ${def.width}`);
        for (const ch of row) {
          if (ch !== '.' && !(ch in def.palette)) problems.push(`${anim}[${fi}] row ${y}: unknown key "${ch}"`);
        }
      });
    });
  }
  return problems;
}

export function rasterizeFrame(def: PixelArtDef, frame: PixelFrame): RasterImage {
  const data = new Uint8ClampedArray(def.width * def.height * 4);
  const cache = new Map<string, [number, number, number]>();
  for (let y = 0; y < def.height; y++) {
    const row = frame[y] ?? '';
    for (let x = 0; x < def.width; x++) {
      const key = row[x] ?? '.';
      if (key === '.') continue;
      const hex = def.palette[key];
      if (hex === undefined) continue;
      let rgb = cache.get(key);
      if (!rgb) {
        rgb = parseHex(hex);
        cache.set(key, rgb);
      }
      const i = (y * def.width + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  return { width: def.width, height: def.height, data };
}

/** Packs every frame of every animation into one horizontal strip (atlas row per animation). */
export function rasterizeAtlas(def: PixelArtDef): {
  image: RasterImage;
  animations: Record<string, { row: number; frames: number }>;
} {
  const anims = Object.entries(def.frames);
  const cols = Math.max(...anims.map(([, f]) => f.length));
  const width = cols * def.width;
  const height = anims.length * def.height;
  const data = new Uint8ClampedArray(width * height * 4);
  const animations: Record<string, { row: number; frames: number }> = {};
  anims.forEach(([name, frames], row) => {
    animations[name] = { row, frames: frames.length };
    frames.forEach((frame, col) => {
      const img = rasterizeFrame(def, frame);
      for (let y = 0; y < def.height; y++) {
        const src = y * def.width * 4;
        const dst = ((row * def.height + y) * width + col * def.width) * 4;
        data.set(img.data.subarray(src, src + def.width * 4), dst);
      }
    });
  });
  return { image: { width, height, data }, animations };
}
