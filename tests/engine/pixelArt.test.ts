import { describe, expect, it } from 'vitest';
import type { PixelArtDef } from '../../src/engine/assets/schema';
import { OUTER_DISCIPLE } from '../../src/engine/assets/sprites/outerDisciple';
import { parseHex, rasterizeAtlas, rasterizeFrame, validatePixelArt } from '../../src/engine/sprites/pixelArt';

describe('text-authored pixel art (TAPA)', () => {
  it('the sample disciple sprite is valid', () => {
    expect(validatePixelArt(OUTER_DISCIPLE)).toEqual([]);
  });

  it('rasterises to RGBA with transparency for "."', () => {
    const frame = OUTER_DISCIPLE.frames['idle']![0]!;
    const img = rasterizeFrame(OUTER_DISCIPLE, frame);
    expect(img.width).toBe(32);
    expect(img.height).toBe(24);
    expect(img.data.length).toBe(32 * 24 * 4);
    expect(img.data[3]).toBe(0); // (0,0) is '.'
    // (14,2) is the jade hairpin 'p' = #4fae8a (the 16-px body box starts at column 8)
    const i = (2 * 32 + 14) * 4;
    expect([img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]).toEqual([0x4f, 0xae, 0x8a, 255]);
  });

  it('packs an atlas: one row per animation, one column per frame', () => {
    const { image, animations } = rasterizeAtlas(OUTER_DISCIPLE);
    // idle, walk, meditate, eight battle poses, idle_n, walk_n: thirteen rows; four frames set the width.
    expect(image.width).toBe(4 * 32);
    expect(image.height).toBe(13 * 24);
    expect(animations['idle']).toEqual({ row: 0, frames: 2 });
    expect(animations['walk']).toEqual({ row: 1, frames: 4 });
    expect(animations['attack']).toEqual({ row: 7, frames: 3 });
    expect(animations['walk_n']).toEqual({ row: 12, frames: 4 });
  });

  it('is deterministic (same input → identical bytes)', () => {
    const frame = OUTER_DISCIPLE.frames['idle']![1]!;
    expect(rasterizeFrame(OUTER_DISCIPLE, frame).data).toEqual(rasterizeFrame(OUTER_DISCIPLE, frame).data);
  });

  it('reports malformed art precisely', () => {
    const broken: PixelArtDef = {
      ...OUTER_DISCIPLE,
      palette: { ...OUTER_DISCIPLE.palette, '.': '#000000' },
      frames: { walk: [['..!', '...']] },
    };
    const problems = validatePixelArt(broken);
    expect(problems).toContain(`palette must not define '.' (reserved transparent)`);
    expect(problems).toContain(`missing 'idle' animation`);
    expect(problems.some((p) => p.includes('unknown key "!"'))).toBe(true);
    expect(problems.some((p) => p.includes('expected 24'))).toBe(true);
  });

  it('parseHex accepts #rrggbb only', () => {
    expect(parseHex('#ff8000')).toEqual([255, 128, 0]);
    expect(() => parseHex('#f80')).toThrow();
  });
});
