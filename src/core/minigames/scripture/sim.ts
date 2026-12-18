/**
 * @module core/minigames/scripture/sim
 * Dao Comprehension 悟道 (docs/04 §5.2): deduce a manual's glyph lattice.
 *
 *   place      a glyph that some remaining reading of the copy allows fills
 *              the cell; any other is a mistake (a smudge; the cell stays empty).
 *              More than `mistakesAllowed` mistakes ends the study (F).
 *   clear      empties a cell the reader filled.
 *   hint       fills the first empty cell from a remaining reading (−0.1 score).
 *   mark_tamper(row)
 *              the doctored row: its true verses are restored, the flaw is
 *              revealed, cells that only the false reading allowed wash out,
 *              and study proceeds clean. Any other row: 2 mistakes.
 *   complete   the last cell filled (or `submit` on a full lattice) solves it.
 *              `submit` on an unfinished lattice fails (F).
 *   score      1 − 0.15 × mistakes − 0.1 × hints, floored at 0.
 *
 * A reading persists between sessions: cells understood in an unfinished study
 * return prefilled (`solvedCells`), and so do those remembered from a past life
 * (`prefilled`, where every reading of the copy agrees).
 *
 * Results: a solve learns the manual (corrupted if a doctored copy went
 * unmarked, and that copy's flaw consequences strike), grants mastery
 * masteryPerSolve × {S 1.5, A 1.25, B 1, C 0.6} and resets the reading;
 * otherwise the understood cells are kept (`manual_cells`).
 */
import { Rng } from '../../rng/prng.ts';
import type { Effect, Grade, MinigameContext, ScriptureStudyParams } from '../../schema/index.ts';
import { clamp01, gradeFor, routineScore, type LatticeFlaw, type MinigameSim } from '../framework.ts';
import { generateReading, restoredLattice } from './generate.ts';
import type { GlyphSet } from './glyphs.ts';
import type { Solution, VerseMark } from './solve.ts';

export const MASTERY_MULT: Readonly<Record<Grade, number>> = { S: 1.5, A: 1.25, B: 1, C: 0.6, F: 0 };
export const SCRIPTURE_SCORE = { mistake: 0.15, hint: 0.1 } as const;
export const WRONG_MARK_MISTAKES = 2;
export const SCRIPTURE_XP: Readonly<Record<Grade, number>> = { S: 6, A: 5, B: 4, C: 3, F: 1 };

export type CellOrigin = 'given' | 'memory' | 'reader' | 'hint';

export interface ScriptureState {
  readonly params: ScriptureStudyParams;
  readonly ctx: Extract<MinigameContext, { kind: 'scripture_study' }>;
  readonly set: GlyphSet;
  readonly size: number;
  readonly glyphs: readonly number[];
  readonly flaw: LatticeFlaw | null;
  /** Hidden: the doctored row and its true verses. */
  readonly tamperRow: number | null;
  readonly trueRowMarks: readonly VerseMark[];
  readonly clean: Solution;
  /** Readings still consistent with what the reader has written (hidden). */
  readonly readings: readonly Solution[];
  /** The verses as currently shown (doctored until a correct mark). */
  readonly marks: readonly VerseMark[];
  readonly cells: readonly (number | null)[];
  readonly origin: readonly (CellOrigin | null)[];
  readonly smudges: readonly { readonly cell: number; readonly glyph: number }[];
  readonly mistakes: number;
  readonly hintsUsed: number;
  readonly hintsLeft: number;
  readonly marked: { readonly row: number; readonly correct: boolean } | null;
  readonly wrongMarks: readonly number[];
  readonly moves: number;
  readonly outcome: 'open' | 'solved' | 'failed' | 'aborted';
}

const filled = (s: ScriptureState): boolean => s.cells.every((c) => c !== null);
/** Readings that agree with every cell the reader (or hints / memory) wrote. */
function consistent(s: ScriptureState, cells: readonly (number | null)[]): Solution[] {
  return s.readings.filter((r) => cells.every((v, i) => v === null || s.origin[i] === 'given' || r[i] === v));
}

function finish(s: ScriptureState): ScriptureState {
  if (s.mistakes > s.params.mistakesAllowed) return { ...s, outcome: 'failed' };
  if (filled(s)) return { ...s, outcome: 'solved' };
  return s;
}

export const scriptureSim: MinigameSim<'scripture_study', ScriptureState> = {
  kind: 'scripture_study',
  family: 'puzzle',

  init(params, _seed, ctx, mods) {
    if (ctx.kind !== 'scripture_study' || mods.setup.kind !== 'scripture_study') throw new Error('scripture_study needs its context and setup');
    const setup = mods.setup;
    const reading = generateReading(setup.spec.glyphs, setup.spec, params.givensDelta, setup.latticeSeed, setup.flaw);
    const l = reading.lattice;
    const cells = l.givens.slice();
    const origin: (CellOrigin | null)[] = cells.map((v) => (v === null ? null : 'given'));
    const first = reading.solutions[0] as Solution;
    const agreed = (c: number): boolean => reading.solutions.every((r) => r[c] === first[c]);
    for (const c of setup.solvedCells) {
      if (c >= 0 && c < cells.length && cells[c] === null && agreed(c)) {
        cells[c] = first[c] as number;
        origin[c] = 'memory';
      }
    }
    const memory = Rng.fromState(setup.latticeSeed).fork('memory');
    const open = memory.shuffle([...cells.keys()].filter((c) => cells[c] === null && agreed(c) && first[c] === reading.clean[c]));
    for (const c of open.slice(0, Math.max(0, setup.prefilled))) {
      cells[c] = first[c] as number;
      origin[c] = 'memory';
    }
    const s: ScriptureState = {
      params,
      ctx,
      set: l.set,
      size: l.size,
      glyphs: l.glyphs,
      flaw: reading.flaw,
      tamperRow: reading.tamperRow,
      trueRowMarks: reading.trueRowMarks,
      clean: reading.clean,
      readings: reading.solutions,
      marks: l.marks,
      cells,
      origin,
      smudges: [],
      mistakes: 0,
      hintsUsed: 0,
      hintsLeft: Math.max(0, Math.round(params.hints)),
      marked: null,
      wrongMarks: [],
      moves: 0,
      outcome: 'open',
    };
    return filled(s) ? { ...s, outcome: 'solved' } : s;
  },

  step(state, inputs) {
    let s = state;
    for (const input of inputs) {
      if (s.outcome !== 'open') break;
      s = { ...s, moves: s.moves + 1 };
      switch (input.kind) {
        case 'place': {
          const { cell, glyph } = input;
          if (cell < 0 || cell >= s.cells.length || s.cells[cell] !== null) break;
          const next = s.cells.slice();
          next[cell] = glyph;
          const origin = s.origin.slice();
          origin[cell] = 'reader';
          const trial = { ...s, origin };
          if (s.glyphs.includes(glyph) && consistent(trial, next).length > 0) s = finish({ ...s, cells: next, origin });
          else s = finish({ ...s, mistakes: s.mistakes + 1, smudges: [...s.smudges, { cell, glyph }] });
          break;
        }
        case 'clear': {
          const { cell } = input;
          const o = s.origin[cell];
          if (o !== 'reader' && o !== 'hint') break;
          const cells = s.cells.slice();
          const origin = s.origin.slice();
          cells[cell] = null;
          origin[cell] = null;
          s = { ...s, cells, origin };
          break;
        }
        case 'hint': {
          if (s.hintsLeft <= 0) break;
          const reading = consistent(s, s.cells)[0];
          const cell = s.cells.findIndex((v) => v === null);
          if (!reading || cell < 0) break;
          const cells = s.cells.slice();
          const origin = s.origin.slice();
          cells[cell] = reading[cell] as number;
          origin[cell] = 'hint';
          s = finish({ ...s, cells, origin, hintsLeft: s.hintsLeft - 1, hintsUsed: s.hintsUsed + 1 });
          break;
        }
        case 'mark_tamper': {
          if (s.marked?.correct || s.wrongMarks.includes(input.row)) break;
          if (s.tamperRow !== null && input.row === s.tamperRow) {
            const marks = restoredLattice({
              lattice: { set: s.set, size: s.size, glyphs: s.glyphs, givens: [], marks: s.marks },
              clean: s.clean,
              solutions: s.readings,
              tamperRow: s.tamperRow,
              trueRowMarks: s.trueRowMarks,
              flaw: s.flaw,
            }).marks;
            // Wash out what only the false reading allowed.
            const cells = s.cells.map((v, i) => (v === null || s.origin[i] === 'given' || s.clean[i] === v ? v : null));
            const origin = s.origin.map((o, i) => (cells[i] === null ? null : o));
            s = finish({ ...s, marks, cells, origin, readings: [s.clean], marked: { row: input.row, correct: true } });
          } else {
            s = finish({ ...s, mistakes: s.mistakes + WRONG_MARK_MISTAKES, wrongMarks: [...s.wrongMarks, input.row] });
          }
          break;
        }
        case 'submit':
          s = { ...s, outcome: filled(s) ? 'solved' : 'failed' };
          break;
        case 'abort':
          s = { ...s, outcome: 'aborted' };
          break;
        default:
          break;
      }
    }
    return s;
  },

  done: (s) => s.outcome !== 'open',
  clock: (s) => s.moves,
  score: scriptureScore,

  result(s, run, content, routine) {
    const def = content.minigames.get('scripture_study');
    const manual = content.manuals.get(s.ctx.manual);
    const score = routine ? routineScore(def.grades, routine) : scriptureScore(s);
    const solved = routine ? routine !== 'F' : s.outcome === 'solved';
    const grade: Grade = routine ?? (solved ? gradeFor(score, def.grades) : 'F');
    const marked = routine ? false : s.marked?.correct === true;
    const doctored = s.flaw !== null;
    const corrupted = doctored && !marked;
    const effects: Effect[] = [];
    const summary: string[] = routine ? ['Read by rote, as you have read it before'] : [];
    const copy = run.inventory.items.find((i) => i.id === s.ctx.copy);
    if (marked && s.flaw) {
      effects.push({ kind: 'reveal_flaw', item: s.ctx.copy, flaw: s.flaw });
      const lesson = content.knowledge.all.find((k) => k.manual === s.ctx.manual && k.scrutinyBonus?.flaws.includes(s.flaw as LatticeFlaw));
      if (lesson) effects.push({ kind: 'learn_knowledge', knowledge: lesson.id });
      summary.push('You marked the doctored verse; the true text shows through.');
    }
    if (solved) {
      effects.push({ kind: 'learn_manual', manual: s.ctx.manual, corrupted });
      const mastery = Math.round(manual.puzzle.masteryPerSolve * MASTERY_MULT[grade]);
      if (mastery > 0) effects.push({ kind: 'manual_mastery', manual: s.ctx.manual, amount: mastery });
      effects.push({ kind: 'manual_cells', manual: s.ctx.manual, cells: [] });
      if (corrupted) for (const flaw of copy?.flaws ?? []) if (flaw.kind === s.flaw) effects.push(...flaw.consequences);
      summary.push(`${manual.name} comprehended${mastery > 0 ? `: mastery +${mastery}` : ''}`);
    } else {
      const understood = s.cells.flatMap((v, i) => (v !== null && s.origin[i] !== 'given' && s.origin[i] !== 'hint' && s.clean[i] === v ? [i] : []));
      if (run.character.manuals[s.ctx.manual]) effects.push({ kind: 'manual_cells', manual: s.ctx.manual, cells: understood });
      summary.push(s.outcome === 'aborted' ? 'You set the text aside.' : 'The verses defeated you this time.');
    }
    effects.push({ kind: 'skill_xp', skill: 'scripture_insight', amount: SCRIPTURE_XP[grade] });
    if (!routine && (s.mistakes > 0 || s.hintsUsed > 0)) summary.push(`${s.mistakes} mistake${s.mistakes === 1 ? '' : 's'}, ${s.hintsUsed} hint${s.hintsUsed === 1 ? '' : 's'}`);
    return { kind: 'scripture_study', grade, score, catastrophic: false, effects, summary };
  },
};

function scriptureScore(s: ScriptureState): number {
  if (s.outcome !== 'solved') return 0;
  return clamp01(1 - SCRIPTURE_SCORE.mistake * s.mistakes - SCRIPTURE_SCORE.hint * s.hintsUsed);
}
