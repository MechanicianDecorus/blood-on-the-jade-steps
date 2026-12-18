/**
 * Minimal PNG encoder for the art tools (docs/02 §8.1): 8-bit RGBA, filter 0,
 * zlib from Node. No dependencies, so `node tools/render-sprite.ts` runs under
 * plain type stripping.
 */
import { crc32, deflateSync } from 'node:zlib';

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
}

/** Encode row-major RGBA (top row first) as a PNG file. */
export function encodePng(width: number, height: number, rgba: Uint8Array | Uint8ClampedArray): Buffer {
  if (rgba.length !== width * height * 4) throw new Error(`encodePng: expected ${width * height * 4} bytes, got ${rgba.length}`);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]);
}

/** A mutable RGBA canvas with nearest-neighbour blits, for contact sheets. */
export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  constructor(width: number, height: number, fill: readonly [number, number, number] = [0, 0, 0]) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    this.fillRect(0, 0, width, height, fill);
  }

  fillRect(x0: number, y0: number, w: number, h: number, rgb: readonly [number, number, number]): void {
    for (let y = Math.max(0, y0); y < Math.min(this.height, y0 + h); y++) {
      for (let x = Math.max(0, x0); x < Math.min(this.width, x0 + w); x++) {
        const i = (y * this.width + x) * 4;
        this.data[i] = rgb[0];
        this.data[i + 1] = rgb[1];
        this.data[i + 2] = rgb[2];
        this.data[i + 3] = 255;
      }
    }
  }

  /** Alpha-composite an RGBA image at (x0, y0), scaled by `scale`, optionally mirrored or flattened to one colour. */
  blit(
    img: { width: number; height: number; data: Uint8Array | Uint8ClampedArray },
    x0: number,
    y0: number,
    scale: number,
    opts: { mirror?: boolean; tint?: readonly [number, number, number] } = {},
  ): void {
    for (let sy = 0; sy < img.height; sy++) {
      for (let sx = 0; sx < img.width; sx++) {
        const src = (sy * img.width + (opts.mirror ? img.width - 1 - sx : sx)) * 4;
        const a = (img.data[src + 3] ?? 0) / 255;
        if (a === 0) continue;
        const rgb = opts.tint ?? [img.data[src] ?? 0, img.data[src + 1] ?? 0, img.data[src + 2] ?? 0];
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const x = x0 + sx * scale + dx;
            const y = y0 + sy * scale + dy;
            if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue;
            const i = (y * this.width + x) * 4;
            for (let c = 0; c < 3; c++) this.data[i + c] = Math.round((rgb[c] ?? 0) * a + (this.data[i + c] ?? 0) * (1 - a));
            this.data[i + 3] = 255;
          }
        }
      }
    }
  }

  png(): Buffer {
    return encodePng(this.width, this.height, this.data);
  }
}
