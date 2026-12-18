/**
 * @module core/minigames/scripture/generate
 * Scripture lattices from a reading seed (docs/04 §5.2), all solved exactly:
 *
 *   clean           a random Latin square S over the reading's glyphs, every
 *                   justified verse mark and `givens` random givens; givens are
 *                   added where a second solution differs until S is unique,
 *                   then up to THIN_TRIES verses are dropped while it stays so.
 *   inverted_meridian / tampered_line
 *                   S' is S with one intercalate (a 2 × 2 sub-square) swapped.
 *                   The copy shows S's verses except those S' breaks, row r of
 *                   the swap carries S''s horizontal verses, and no given sits
 *                   on the four swapped cells. It then has exactly one
 *                   solution, S' ≠ S; restoring row r's true verses gives S.
 *   missing_verse   the same swap, but the copy simply lacks the verses S' breaks:
 *                   exactly two solutions (S and S'); one restored verse gives S.
 *
 * Givens added while doctoring agree with both readings. If a square has no
 * usable intercalate the reading is regenerated from a forked seed (bounded;
 * property-tested over 10,000 seeds in tests/core/minigames/scripture.property.test.ts).
 */
import { Rng } from '../../rng/prng.ts';
import type { RngState, ScripturePuzzleSpec } from '../../schema/index.ts';
import type { LatticeFlaw } from '../framework.ts';
import { latticeSize, pickGlyphs, type GlyphSet } from './glyphs.ts';
import { marksOf, sameSolution, solveLattice, type Lattice, type Solution, type VerseMark } from './solve.ts';

export const THIN_TRIES = 8;
const PIN_STEPS = 16;
const REGENERATE = 24;

export interface Reading {
  /** The lattice as this copy shows it (doctored verses included). */
  readonly lattice: Lattice;
  /** The true lattice's solution. */
  readonly clean: Solution;
  /** Solutions of the copy as shown: [S] clean, [S'] tampered, [S, S'] missing verse. */
  readonly solutions: readonly Solution[];
  /** The doctored row, or null for a clean copy. */
  readonly tamperRow: number | null;
  /** Verses a correct `mark_tamper` writes back (they replace row r's horizontal verses). */
  readonly trueRowMarks: readonly VerseMark[];
  readonly flaw: LatticeFlaw | null;
}

const rowOf = (size: number, cell: number): number => Math.floor(cell / size);
const isRowMark = (size: number, row: number, m: VerseMark): boolean => m.b === m.a + 1 && rowOf(size, m.a) === row;
const sameMark = (m: VerseMark, n: VerseMark): boolean => m.a === n.a && m.b === n.b && m.rel === n.rel;
const withGiven = (l: Lattice, cell: number, glyph: number | null): Lattice => {
  const givens = l.givens.slice();
  givens[cell] = glyph;
  return { ...l, givens };
};

/** A uniformly shuffled backtracking fill (not a cyclic square: those of odd order have no intercalates). */
function randomLatinSquare(size: number, glyphs: readonly number[], rng: Rng): number[] {
  const out = new Array<number>(size * size).fill(-1);
  const fill = (cell: number): boolean => {
    if (cell === size * size) return true;
    const r = rowOf(size, cell);
    const c = cell % size;
    for (const g of rng.shuffle(glyphs)) {
      let clash = false;
      for (let k = 0; k < size && !clash; k++) clash = out[r * size + k] === g || out[k * size + c] === g;
      if (clash) continue;
      out[cell] = g;
      if (fill(cell + 1)) return true;
      out[cell] = -1;
    }
    return false;
  };
  fill(0);
  return out;
}

/**
 * Add givens agreeing with every `keep` reading until the lattice has exactly
 * those solutions and `extra` (a second condition, e.g. on the restored copy)
 * reports no stray solution either.
 */
function pin(
  l: Lattice,
  keep: readonly Solution[],
  rng: Rng,
  extra?: { readonly clean: Solution; readonly restore: (l: Lattice) => Lattice },
): Lattice | null {
  const first = keep[0] as Solution;
  const agreeing = extra ? [...keep, extra.clean] : keep;
  const agree = (c: number): boolean => agreeing.every((k) => k[c] === first[c]);
  let out = l;
  for (let step = 0; step <= PIN_STEPS + l.givens.length; step++) {
    const sols = solveLattice(out, keep.length + 1);
    if (!keep.every((k) => sols.some((s) => sameSolution(s, k)))) return null;
    const stray = sols.find((s) => !keep.some((k) => sameSolution(k, s))) ?? (extra ? restoredStray(extra.restore(out), extra.clean) : null);
    if (!stray) return out;
    const cell = rng.shuffle([...first.keys()]).find((c) => agree(c) && out.givens[c] === null && stray[c] !== first[c]);
    if (cell === undefined) return null;
    out = withGiven(out, cell, first[cell] as number);
  }
  return null;
}

export function generateClean(set: GlyphSet, spec: ScripturePuzzleSpec, givensDelta: number, rng: Rng): { lattice: Lattice; solution: Solution } {
  const size = latticeSize(set, spec.size);
  const glyphs = pickGlyphs(set, size, rng);
  const solution = randomLatinSquare(size, glyphs, rng);
  const cells = size * size;
  const target = Math.max(0, Math.min(cells - 2, Math.round(spec.givens + givensDelta)));
  const givens = new Array<number | null>(cells).fill(null);
  for (const c of rng.shuffle([...Array(cells).keys()]).slice(0, target)) givens[c] = solution[c] as number;
  let lattice: Lattice = { set, size, glyphs, givens, marks: marksOf(set, size, solution) };
  lattice = pin(lattice, [solution], rng) ?? { ...lattice, givens: solution.slice() };
  const drop = new Set<number>();
  for (const i of rng.shuffle([...lattice.marks.keys()]).slice(0, THIN_TRIES)) {
    drop.add(i);
    if (solveLattice({ ...lattice, marks: lattice.marks.filter((_, j) => !drop.has(j)) }, 2).length !== 1) drop.delete(i);
  }
  return { lattice: { ...lattice, marks: lattice.marks.filter((_, j) => !drop.has(j)) }, solution };
}

interface Intercalate {
  readonly cells: readonly [number, number, number, number];
  readonly rows: readonly [number, number];
}

function intercalates(size: number, s: Solution): Intercalate[] {
  const out: Intercalate[] = [];
  for (let r1 = 0; r1 < size; r1++)
    for (let r2 = r1 + 1; r2 < size; r2++)
      for (let c1 = 0; c1 < size; c1++)
        for (let c2 = c1 + 1; c2 < size; c2++) {
          const a = r1 * size + c1;
          const b = r1 * size + c2;
          const c = r2 * size + c1;
          const d = r2 * size + c2;
          if (s[a] === s[d] && s[b] === s[c]) out.push({ cells: [a, b, c, d], rows: [r1, r2] });
        }
  return out;
}

function swapped(s: Solution, x: Intercalate): Solution {
  const out = s.slice();
  const [a, b, c, d] = x.cells;
  out[a] = s[b] as number;
  out[b] = s[a] as number;
  out[c] = s[d] as number;
  out[d] = s[c] as number;
  return out;
}

/** null if `want` is the restored lattice's only solution, else a solution that is not `want`. */
function restoredStray(l: Lattice, want: Solution): Solution | null {
  const sols = solveLattice(l, 2);
  if (sols.length === 0 || (sols.length === 1 && !sameSolution(sols[0] as Solution, want)))
    throw new Error('scripture: a restored copy lost its true reading');
  return sols.find((s) => !sameSolution(s, want)) ?? null;
}

/** Doctor the clean reading with an intercalate swap (see the module header). */
function doctor(base: Lattice, clean: Solution, flaw: LatticeFlaw, rng: Rng): Omit<Reading, 'flaw' | 'clean'> | null {
  const size = base.size;
  const all = marksOf(base.set, size, clean);
  for (const x of rng.shuffle(intercalates(size, clean)).slice(0, 8)) {
    const alt = swapped(clean, x);
    const altMarks = marksOf(base.set, size, alt);
    const holdsInAlt = (m: VerseMark): boolean => altMarks.some((n) => sameMark(m, n));
    const broken = all.filter((m) => !holdsInAlt(m));
    if (broken.length === 0) continue;
    // Shown verses: the base's, minus those S' breaks; no givens on the swapped cells.
    const shared = base.marks.filter(holdsInAlt);
    const givens = base.givens.slice();
    for (const c of x.cells) givens[c] = null;
    if (flaw === 'missing_verse') {
      const missing = rng.pick(broken);
      const restore = (l: Lattice): Lattice => ({ ...l, marks: [...l.marks, missing] });
      const lattice = pin({ ...base, givens, marks: shared }, [clean, alt], rng, { clean, restore });
      if (lattice) return { lattice, solutions: [clean, alt], tamperRow: rowOf(size, missing.a), trueRowMarks: [missing] };
      continue;
    }
    for (const row of rng.shuffle([...x.rows])) {
      const altRow = altMarks.filter((m) => isRowMark(size, row, m));
      const trueRow = all.filter((m) => isRowMark(size, row, m));
      if (altRow.length === trueRow.length && altRow.every((m) => trueRow.some((n) => sameMark(m, n)))) continue;
      const shown: Lattice = { ...base, givens, marks: [...shared.filter((m) => !isRowMark(size, row, m)), ...altRow] };
      const restore = (l: Lattice): Lattice => ({ ...l, marks: [...l.marks.filter((m) => !isRowMark(size, row, m)), ...trueRow] });
      const lattice = pin(shown, [alt], rng, { clean, restore });
      if (lattice) return { lattice, solutions: [alt], tamperRow: row, trueRowMarks: trueRow };
    }
  }
  return null;
}

/** One reading of a manual: the clean lattice, or a copy doctored by `flaw`. */
export function generateReading(
  set: GlyphSet,
  spec: ScripturePuzzleSpec,
  givensDelta: number,
  seed: RngState,
  flaw: LatticeFlaw | null,
): Reading {
  let first: Reading | null = null;
  for (let attempt = 0; attempt < REGENERATE; attempt++) {
    const rng = Rng.fromState(seed).fork(attempt === 0 ? 'lattice' : `lattice:${attempt}`);
    const { lattice, solution } = generateClean(set, spec, givensDelta, rng);
    const plain: Reading = { lattice, clean: solution, solutions: [solution], tamperRow: null, trueRowMarks: [], flaw: null };
    first ??= plain;
    if (flaw === null) return plain;
    const doctored = doctor(lattice, solution, flaw, Rng.fromState(seed).fork(`${flaw}:${attempt}`));
    if (doctored) return { ...doctored, clean: solution, flaw };
  }
  return first as Reading;
}

/** The copy with its doctored verses restored (a correct `mark_tamper`). */
export function restoredLattice(r: Reading): Lattice {
  if (r.tamperRow === null) return r.lattice;
  if (r.flaw === 'missing_verse') return { ...r.lattice, marks: [...r.lattice.marks, ...r.trueRowMarks] };
  const size = r.lattice.size;
  const row = r.tamperRow;
  return { ...r.lattice, marks: [...r.lattice.marks.filter((m) => !isRowMark(size, row, m)), ...r.trueRowMarks] };
}
