/**
 * @module engine/sprites/normals
 * Procedural normal and roughness maps (docs/02 §3.3). Pure (no DOM, no
 * three.js), so Vitest checks them; engine code uploads the bytes as
 * DataTextures. Results are cached per key.
 *
 *  - bevel:  chamfer distance to the alpha edge (capped at 2 px) → height → Sobel
 *  - sphere: height = √(1 − r²) inside the opaque pixels' bounding ellipse
 *  - flat:   (0, 0, 1)
 *  - terrain: luminance as height, Sobel strength 1.5, wrapping (tiles repeat)
 *
 * Encoding: tangent space, +x = right (u), +y = up (v), RGB = n·0.5 + 0.5. Image
 * rows run top-down while v runs up, hence the sign on the y gradient.
 */
import type { RasterImage } from './pixelArt.ts';

export type NormalStyle = 'bevel' | 'sphere' | 'flat';

function luma(data: Uint8ClampedArray, i: number): number {
  return (0.2126 * (data[i] ?? 0) + 0.7152 * (data[i + 1] ?? 0) + 0.0722 * (data[i + 2] ?? 0)) / 255;
}

/** Chamfer (city-block plus diagonal) distance from each opaque pixel to the nearest transparent one. */
export function chamferDistance(img: RasterImage): Float32Array {
  const { width: w, height: h, data } = img;
  const INF = 1e6;
  const d = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) d[i] = (data[i * 4 + 3] ?? 0) > 127 ? INF : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0));
  const D = 1.4142;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = d[i] ?? 0;
      if (v === 0) continue;
      d[i] = Math.min(v, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      const v = d[i] ?? 0;
      if (v === 0) continue;
      d[i] = Math.min(v, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D);
    }
  }
  return d;
}

function heightField(img: RasterImage, style: NormalStyle): Float32Array {
  const { width: w, height: h, data } = img;
  const out = new Float32Array(w * h);
  if (style === 'flat') return out;
  if (style === 'bevel') {
    const d = chamferDistance(img);
    for (let i = 0; i < w * h; i++) {
      const inside = (data[i * 4 + 3] ?? 0) > 127;
      out[i] = inside ? Math.min(d[i] ?? 0, 2) / 2 + 0.15 * luma(data, i * 4) : 0;
    }
    return out;
  }
  // sphere: the bounding ellipse of the opaque pixels.
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((data[(y * w + x) * 4 + 3] ?? 0) <= 127) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return out;
  const cx = (x0 + x1 + 1) / 2;
  const cy = (y0 + y1 + 1) / 2;
  const rx = (x1 - x0 + 1) / 2;
  const ry = (y1 - y0 + 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const r2 = nx * nx + ny * ny;
      out[y * w + x] = r2 < 1 ? Math.sqrt(1 - r2) * 2 : 0;
    }
  }
  return out;
}

/** Sobel gradients of a height field → encoded tangent-space normals. */
export function sobelNormals(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  wrap: boolean,
  alpha?: Uint8ClampedArray,
): RasterImage {
  const data = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number): number => {
    if (wrap) return height[((y + h) % h) * w + ((x + w) % w)] ?? 0;
    return height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))] ?? 0;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      // Normal ∝ (−∂h/∂u, −∂h/∂v, 1) with ∂/∂v = −∂/∂y(image).
      let nx = (-gx * strength) / 4;
      let ny = (gy * strength) / 4;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = alpha ? (alpha[i + 3] ?? 255) : 255;
    }
  }
  return { width: w, height: h, data };
}

/** Normal map for a sprite or prop, from its alpha mask (and a little luminance). */
export function spriteNormalMap(img: RasterImage, style: NormalStyle): RasterImage {
  return sobelNormals(heightField(img, style), img.width, img.height, 2, false, img.data);
}

/**
 * Normal map for terrain art laid out as a strip of square tiles: luminance is
 * height, and each tile wraps on itself so its edges meet when it repeats.
 */
export function terrainNormalMap(img: RasterImage, tile = 16, strength = 1.5): RasterImage {
  const out = new Uint8ClampedArray(img.width * img.height * 4);
  for (let ty = 0; ty < img.height; ty += tile) {
    for (let tx = 0; tx < img.width; tx += tile) {
      const hf = new Float32Array(tile * tile);
      for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) hf[y * tile + x] = luma(img.data, ((ty + y) * img.width + tx + x) * 4);
      const n = sobelNormals(hf, tile, tile, strength, true);
      for (let y = 0; y < tile; y++) out.set(n.data.subarray(y * tile * 4, (y + 1) * tile * 4), ((ty + y) * img.width + tx) * 4);
    }
  }
  return { width: img.width, height: img.height, data: out };
}

/**
 * Roughness in the green channel (three.js reads G): `1 − 0.6·luma` for matte
 * stone, wood and cloth, a flat 0.2 for glossy water and lacquer.
 */
export function roughnessMap(img: RasterImage, finish: 'matte' | 'glossy'): RasterImage {
  const data = new Uint8ClampedArray(img.data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = finish === 'glossy' ? 0.2 : 1 - 0.6 * luma(img.data, i);
    const v = Math.round(r * 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = 0;
    data[i + 3] = 255;
  }
  return { width: img.width, height: img.height, data };
}

const cache = new Map<string, RasterImage>();

/** Memoises a derived map by key (sprite id + style, terrain kind …). */
export function cached(key: string, make: () => RasterImage): RasterImage {
  let hit = cache.get(key);
  if (!hit) {
    hit = make();
    cache.set(key, hit);
  }
  return hit;
}
