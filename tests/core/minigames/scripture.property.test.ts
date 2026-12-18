/**
 * Scripture Study generator properties (docs/04 §5.2, docs/08 M4 gate), over
 * 10,000 seeds per copy kind, cycling the four manuals and the five tiers:
 *   - a clean copy has exactly one solution;
 *   - an inverted_meridian or tampered_line copy has exactly one solution, and
 *     it is NOT the true one;
 *   - a missing_verse copy has exactly two, one of them the true one;
 *   - restoring the doctored verses (a correct mark_tamper) leaves the true
 *     solution as the only one.
 */
import { describe, expect, it } from 'vitest';
import { LATTICE_FLAWS, type LatticeFlaw } from '../../../src/core/minigames/framework';
import { generateReading, restoredLattice } from '../../../src/core/minigames/scripture/generate';
import { sameSolution, solveLattice } from '../../../src/core/minigames/scripture/solve';
import { deriveState } from '../../../src/core/rng/prng';
import type { ScriptureStudyParams } from '../../../src/core/schema';
import { content } from '../../helpers/run';

const SEEDS = 10_000;
const MANUALS = content.manuals.all;
const DELTAS = content.minigames.get('scripture_study').tiers.map((t) => (t.params as ScriptureStudyParams).givensDelta);

function reading(i: number, flaw: LatticeFlaw | null): ReturnType<typeof generateReading> {
  const manual = MANUALS[i % MANUALS.length]!;
  const delta = DELTAS[Math.floor(i / MANUALS.length) % DELTAS.length] ?? 0;
  return generateReading(manual.puzzle.glyphs, manual.puzzle, delta, deriveState(`scripture-${i}`, `${flaw ?? 'clean'}`), flaw);
}

function sweep(flaw: LatticeFlaw | null, check: (r: ReturnType<typeof generateReading>, i: number) => string | null): { problems: string[]; fallbacks: number } {
  const problems: string[] = [];
  let fallbacks = 0;
  for (let i = 0; i < SEEDS && problems.length < 5; i++) {
    const r = reading(i, flaw);
    if (r.flaw !== flaw) {
      fallbacks++;
      continue;
    }
    const why = check(r, i);
    if (why) problems.push(`seed ${i}: ${why}`);
    const restored = solveLattice(restoredLattice(r), 2);
    if (restored.length !== 1 || !sameSolution(restored[0]!, r.clean)) problems.push(`seed ${i}: the restored copy is not uniquely true`);
  }
  return { problems, fallbacks };
}

describe('scripture study: lattices are unique, doctored copies behave as specified', () => {
  it('the manuals cover both glyph sets', () => {
    expect(new Set(MANUALS.map((m) => m.puzzle.glyphs))).toEqual(new Set(['wuxing', 'bagua']));
    expect(MANUALS.length).toBeGreaterThanOrEqual(4);
  });

  it(`a clean copy has exactly one solution (${SEEDS.toLocaleString('en')} seeds)`, () => {
    const { problems, fallbacks } = sweep(null, (r) => {
      const sols = solveLattice(r.lattice, 3);
      if (sols.length !== 1) return `${sols.length} solutions`;
      return sameSolution(sols[0]!, r.clean) ? null : 'the unique solution is not the planted one';
    });
    expect(problems).toEqual([]);
    expect(fallbacks).toBe(0);
  });

  it.each(['inverted_meridian', 'tampered_line'] as const)(`%s: exactly one solution, not the true one (${SEEDS.toLocaleString('en')} seeds)`, (flaw) => {
    const { problems, fallbacks } = sweep(flaw, (r) => {
      const sols = solveLattice(r.lattice, 3);
      if (sols.length !== 1) return `${sols.length} solutions`;
      if (sameSolution(sols[0]!, r.clean)) return 'the doctored copy still solves to the truth';
      if (r.tamperRow === null) return 'no tampered row recorded';
      return sameSolution(sols[0]!, r.solutions[0]!) ? null : 'solutions disagree with the reading';
    });
    expect(problems).toEqual([]);
    // A doctoring that fails every regeneration falls back to a clean copy: rare by construction.
    expect(fallbacks).toBeLessThan(SEEDS / 100);
  });

  it(`missing_verse: exactly two solutions, one of them true (${SEEDS.toLocaleString('en')} seeds)`, () => {
    const { problems, fallbacks } = sweep('missing_verse', (r) => {
      const sols = solveLattice(r.lattice, 3);
      if (sols.length !== 2) return `${sols.length} solutions`;
      return sols.some((s) => sameSolution(s, r.clean)) ? null : 'neither reading is the truth';
    });
    expect(problems).toEqual([]);
    expect(fallbacks).toBeLessThan(SEEDS / 100);
  });

  it('every flaw kind the scripture game knows is swept here', () => {
    expect([...LATTICE_FLAWS].sort()).toEqual(['inverted_meridian', 'missing_verse', 'tampered_line']);
  });
});
