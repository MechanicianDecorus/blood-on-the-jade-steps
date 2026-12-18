/**
 * @module core/minigames/scripture/glyphs
 * Glyph sets and verse relations of the scripture lattice (docs/04 §5.2,
 * docs/05 §3.4). Glyph ids are stable small integers:
 *
 *   wuxing  0 wood 木 · 1 fire 火 · 2 earth 土 · 3 metal 金 · 4 water 水 (ELEMENTS order)
 *           生 sheng: the left/upper glyph generates the other (index + 1 mod 5)
 *           克 ke:    the left/upper glyph overcomes the other (index + 2 mod 5)
 *   bagua   0 乾 · 1 兑 · 2 离 · 3 震 · 4 巽 · 5 坎 · 6 艮 · 7 坤 (Fu Xi order)
 *           对 dui:   the two trigrams are opposed (a + b = 7)
 *
 * A lattice of size N uses N glyphs: four or five elements, or two or three
 * opposed trigram pairs (so bagua lattices are 4 or 6 wide).
 */
import type { Rng } from '../../rng/prng.ts';

export type GlyphSet = 'wuxing' | 'bagua';
export type VerseRelation = 'sheng' | 'ke' | 'dui';

export const GLYPH_HANZI: Readonly<Record<GlyphSet, readonly string[]>> = {
  wuxing: ['木', '火', '土', '金', '水'],
  bagua: ['乾', '兑', '离', '震', '巽', '坎', '艮', '坤'],
};

export const RELATION_HANZI: Readonly<Record<VerseRelation, string>> = { sheng: '生', ke: '克', dui: '对' };

/** The relation the verse between `a` (left/upper) and `b` states, if any. */
export function relationOf(set: GlyphSet, a: number, b: number): VerseRelation | null {
  if (set === 'bagua') return a + b === 7 ? 'dui' : null;
  const d = (b - a + 5) % 5;
  return d === 1 ? 'sheng' : d === 2 ? 'ke' : null;
}

export function holds(set: GlyphSet, rel: VerseRelation, a: number, b: number): boolean {
  return relationOf(set, a, b) === rel;
}

/** The lattice width actually used: bagua needs an even width. */
export function latticeSize(set: GlyphSet, size: number): number {
  const n = Math.max(4, Math.min(6, Math.round(size)));
  if (set === 'wuxing') return Math.min(5, n);
  return n % 2 === 0 ? n : n - 1;
}

/** The N glyph ids of one reading, drawn from the seed. */
export function pickGlyphs(set: GlyphSet, size: number, rng: Rng): number[] {
  if (set === 'wuxing') {
    const all = [0, 1, 2, 3, 4];
    return size >= 5 ? all : rng.shuffle(all).slice(0, size).sort((a, b) => a - b);
  }
  const pairs = rng.shuffle([0, 1, 2, 3]).slice(0, size / 2);
  return pairs.flatMap((p) => [p, 7 - p]).sort((a, b) => a - b);
}
