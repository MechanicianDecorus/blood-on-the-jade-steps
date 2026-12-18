/**
 * @module core/minigames/scripture/solve
 * Exact solution counting for scripture lattices (docs/04 §5.2): a bitmask
 * backtracking solver with minimum-remaining-values cell choice. Constraints:
 * every row and column holds each glyph once, givens are fixed, and every verse
 * mark between neighbours must hold (an absent mark constrains nothing).
 *
 * `solveLattice(l, limit)` returns up to `limit` solutions, so uniqueness is
 * `solveLattice(l, 2).length === 1`. Lattices are at most 6 × 6.
 */
import { holds, type GlyphSet, type VerseRelation } from './glyphs.ts';

export interface VerseMark {
  /** Left or upper cell (row-major index). */
  readonly a: number;
  /** Right or lower cell. */
  readonly b: number;
  readonly rel: VerseRelation;
}

export interface Lattice {
  readonly set: GlyphSet;
  readonly size: number;
  /** Glyph ids in play. */
  readonly glyphs: readonly number[];
  /** Row-major; a glyph id or null. */
  readonly givens: readonly (number | null)[];
  readonly marks: readonly VerseMark[];
}

export type Solution = readonly number[];

const popcount = (x: number): number => {
  let n = 0;
  for (let v = x; v; v &= v - 1) n++;
  return n;
};

const REL_INDEX: Readonly<Record<VerseRelation, number>> = { sheng: 0, ke: 1, dui: 2 };
const RELATIONS: readonly VerseRelation[] = ['sheng', 'ke', 'dui'];

export function solveLattice(l: Lattice, limit: number): Solution[] {
  const n = l.size;
  const cells = n * n;
  let full = 0;
  for (const g of l.glyphs) full |= 1 << g;
  // partner[(rel * 2 + side) * 8 + g]: glyphs the OTHER cell may hold when this one holds g
  // (side 0: this cell is the mark's left/upper end).
  const partner = new Int32Array(3 * 2 * 8);
  RELATIONS.forEach((rel, ri) => {
    for (const g of l.glyphs)
      for (const h of l.glyphs) {
        if (holds(l.set, rel, g, h)) partner[(ri * 2 + 0) * 8 + g]! |= 1 << h;
        if (holds(l.set, rel, h, g)) partner[(ri * 2 + 1) * 8 + g]! |= 1 << h;
      }
  });
  // Per cell: [other, tableBase] pairs, where tableBase indexes `partner` by the OTHER cell's glyph.
  const linkStart = new Int32Array(cells + 1);
  for (const mk of l.marks) {
    linkStart[mk.a + 1]! += 1;
    linkStart[mk.b + 1]! += 1;
  }
  for (let c = 0; c < cells; c++) linkStart[c + 1]! += linkStart[c]!;
  const fill = linkStart.slice(0, cells);
  const linkOther = new Int32Array(linkStart[cells]!);
  const linkBase = new Int32Array(linkStart[cells]!);
  for (const mk of l.marks) {
    const r = REL_INDEX[mk.rel];
    // For cell a, the other (b) is the lower end: when b holds v, a may hold partner[(r*2+1)*8+v].
    linkOther[fill[mk.a]!] = mk.b;
    linkBase[fill[mk.a]!++] = (r * 2 + 1) * 8;
    linkOther[fill[mk.b]!] = mk.a;
    linkBase[fill[mk.b]!++] = (r * 2 + 0) * 8;
  }

  const val = new Int32Array(cells).fill(-1);
  const rowUsed = new Int32Array(n);
  const colUsed = new Int32Array(n);
  const rowOf = new Int32Array(cells);
  const colOf = new Int32Array(cells);
  for (let c = 0; c < cells; c++) {
    rowOf[c] = Math.floor(c / n);
    colOf[c] = c % n;
  }
  const out: Solution[] = [];

  const candidates = (c: number): number => {
    let m = full & ~rowUsed[rowOf[c]!]! & ~colUsed[colOf[c]!]!;
    for (let k = linkStart[c]!, end = linkStart[c + 1]!; k < end; k++) {
      const v = val[linkOther[k]!]!;
      if (v >= 0) m &= partner[linkBase[k]! + v]!;
    }
    return m;
  };
  const toggle = (c: number, g: number): void => {
    rowUsed[rowOf[c]!]! ^= 1 << g;
    colUsed[colOf[c]!]! ^= 1 << g;
  };

  // Givens first; a contradiction among them means no solutions.
  for (let c = 0; c < cells; c++) {
    const g = l.givens[c];
    if (g === null || g === undefined) continue;
    if (!(candidates(c) & (1 << g))) return [];
    val[c] = g;
    toggle(c, g);
  }

  const search = (): boolean => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let c = 0; c < cells; c++) {
      if (val[c]! >= 0) continue;
      const m = candidates(c);
      if (m === 0) return false;
      const k = popcount(m);
      if (k < bestCount) {
        best = c;
        bestMask = m;
        bestCount = k;
        if (k === 1) break;
      }
    }
    if (best < 0) {
      out.push(Array.from(val));
      return out.length >= limit;
    }
    for (let m = bestMask; m; m &= m - 1) {
      const g = 31 - Math.clz32(m & -m);
      val[best] = g;
      toggle(best, g);
      const stop = search();
      toggle(best, g);
      val[best] = -1;
      if (stop) return true;
    }
    return false;
  };
  if (limit > 0) search();
  return out;
}

/** Every verse a full solution would justify between neighbours. */
export function marksOf(set: GlyphSet, size: number, solution: Solution): VerseMark[] {
  const marks: VerseMark[] = [];
  const rel = (a: number, b: number): void => {
    const r = relationOfCells(set, solution, a, b);
    if (r) marks.push({ a, b, rel: r });
  };
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (c + 1 < size) rel(i, i + 1);
      if (r + 1 < size) rel(i, i + size);
    }
  return marks;
}

function relationOfCells(set: GlyphSet, s: Solution, a: number, b: number): VerseRelation | null {
  const x = s[a];
  const y = s[b];
  if (x === undefined || y === undefined) return null;
  for (const rel of ['sheng', 'ke', 'dui'] as const) if (holds(set, rel, x, y)) return rel;
  return null;
}

export const sameSolution = (a: Solution, b: Solution): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
