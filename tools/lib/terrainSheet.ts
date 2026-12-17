/**
 * Terrain review sheet for `node tools/render-sprite.ts --terrain` (docs/02
 * §3.1, docs/08 M2): one row per terrain kind with its six strip tiles, the
 * normal map beside it, and a 3×3 tiled patch of top variants to check seams.
 */
import { TERRAIN_KINDS } from '../../src/core/world/zones.ts';
import { STRIP, TILE, terrainStrip } from '../../src/engine/diorama/terrainArt.ts';
import { terrainNormalMap } from '../../src/engine/sprites/normals.ts';
import type { RasterImage } from '../../src/engine/sprites/pixelArt.ts';
import { Canvas } from './png.ts';

function sub(img: RasterImage, x0: number, w: number): RasterImage {
  const data = new Uint8ClampedArray(w * img.height * 4);
  for (let y = 0; y < img.height; y++) data.set(img.data.subarray((y * img.width + x0) * 4, (y * img.width + x0 + w) * 4), y * w * 4);
  return { width: w, height: img.height, data };
}

export function renderTerrainSheet(scale: number): Canvas {
  const kinds = TERRAIN_KINDS.filter((k) => k !== 'void');
  const pad = scale * 2;
  const stripW = STRIP.length * TILE * scale;
  const patch = 3 * TILE * scale;
  const rowH = Math.max(TILE * scale, patch) + pad;
  const canvas = new Canvas(stripW * 2 + patch + pad * 4, kinds.length * rowH + pad, [0x23, 0x22, 0x2b]);
  kinds.forEach((kind, r) => {
    const strip = terrainStrip(kind);
    const y = pad + r * rowH;
    canvas.blit(strip, pad, y, scale);
    canvas.blit(terrainNormalMap(strip), pad * 2 + stripW, y, scale);
    for (let ty = 0; ty < 3; ty++) {
      for (let tx = 0; tx < 3; tx++) {
        canvas.blit(sub(strip, ((tx + ty * 2) % 3) * TILE, TILE), pad * 3 + stripW * 2 + tx * TILE * scale, y + ty * TILE * scale, scale);
      }
    }
  });
  return canvas;
}
