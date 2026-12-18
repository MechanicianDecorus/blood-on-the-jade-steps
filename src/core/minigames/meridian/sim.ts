/**
 * @module core/minigames/meridian/sim
 * The Small Heavenly Circuit 周天 (docs/04 §5.1, §7). One `route` input per
 * move extends the circuit from its current end along a channel; `clear` takes
 * the last move back (the move is not refunded; a crack stays cracked).
 *
 *   legal move   from = the circuit's end, a channel joins them, it is not
 *                impassable and has capacity left. Illegal moves are refused
 *                (counted, never applied).
 *   cracks       the second pass through a fragile channel strains its meridian.
 *   complete     back at the dantian having passed every blockage: success.
 *                `submit` earlier, or running out of moves, fails (F).
 *   score        success: 0.55 + 0.45 × efficiency, efficiency = spare moves ÷
 *                (moveLimit − planted length), so a shortest circuit is S and a
 *                wasteful one C. (docs/04 says 0.7 + 0.3 × spare/moveLimit, which
 *                can never reach S nor C; see the M4 notes in docs/08.)
 *
 * purpose 'clear': success moves each targeted meridian one step toward open.
 * purpose 'breakthrough': success breaks through (S purity +2; C purity −10);
 * failure is Qi Deviation +1, progress −20% and, below 30 purity, a strained
 * meridian.
 */
import { Rng } from '../../rng/prng.ts';
import { layerDef } from '../../run/selectors.ts';
import { BREAKTHROUGH_FAIL_PROGRESS_LOSS, BREAKTHROUGH_PURITY } from '../../run/yields.ts';
import type { Effect, Meridian, MinigameContext, RngState } from '../../schema/index.ts';
import { MERIDIANS } from '../../schema/index.ts';
import { clamp01, gradeFor, routineScore, type MinigameSim } from '../framework.ts';
import { edgeCapacity, edgeIndex, generateMeridianPuzzle, type MeridianPuzzle } from './generate.ts';

export const ROUTE_SCORE = { floor: 0.55, span: 0.45 } as const;
/** A cleared channel moves one step toward open: blocked → strained → open (docs/04 §5.1). */
export const CLEAR_CURE = 1;

export interface MeridianState {
  readonly ctx: Extract<MinigameContext, { kind: 'meridian_circulation' }>;
  readonly yieldMult: number;
  readonly seed: RngState;
  readonly puzzle: MeridianPuzzle;
  /** Node indices of the circuit so far, starting at the dantian. */
  readonly route: readonly number[];
  /** Passes per edge index. */
  readonly uses: readonly number[];
  readonly moves: number;
  readonly refused: number;
  /** Meridians strained by cracked channels, in order. */
  readonly cracks: readonly Meridian[];
  readonly outcome: 'open' | 'success' | 'failed' | 'aborted';
}

export function routeComplete(s: MeridianState): boolean {
  const visited = new Set(s.route);
  return (
    s.route.length > 1 &&
    s.route.at(-1) === 0 &&
    s.puzzle.nodes.every((n, i) => !n.blockage || visited.has(i))
  );
}

/** Why `from → to` cannot be routed now, or null. */
export function routeProblem(s: MeridianState, from: number, to: number): string | null {
  if (s.outcome !== 'open') return 'the circuit is closed';
  if (from !== s.route.at(-1)) return 'the circuit continues from its end';
  const e = edgeIndex(s.puzzle.edges, from, to);
  const edge = s.puzzle.edges[e];
  if (!edge) return 'no channel joins those points';
  if (edge.impassable) return 'that channel is fractured';
  if ((s.uses[e] ?? 0) >= edgeCapacity(edge, s.puzzle.capacity)) return 'that channel can carry no more';
  return null;
}

export const meridianSim: MinigameSim<'meridian_circulation', MeridianState> = {
  kind: 'meridian_circulation',
  family: 'puzzle',

  init(params, seed, ctx, mods) {
    if (ctx.kind !== 'meridian_circulation' || mods.setup.kind !== 'meridian_circulation') throw new Error('meridian_circulation needs its context and setup');
    const puzzle = generateMeridianPuzzle(params, seed, mods.setup.meridians, ctx.targets);
    return {
      ctx,
      yieldMult: mods.yield,
      seed,
      puzzle,
      route: [0],
      uses: puzzle.edges.map(() => 0),
      moves: 0,
      refused: 0,
      cracks: [],
      outcome: 'open',
    };
  },

  step(s, inputs) {
    if (s.outcome !== 'open') return s;
    let out = s;
    for (const input of inputs) {
      if (out.outcome !== 'open') break;
      switch (input.kind) {
        case 'route': {
          if (routeProblem(out, input.from, input.to) !== null) {
            out = { ...out, refused: out.refused + 1 };
            break;
          }
          const e = edgeIndex(out.puzzle.edges, input.from, input.to);
          const edge = out.puzzle.edges[e];
          const uses = out.uses.slice();
          uses[e] = (uses[e] ?? 0) + 1;
          const cracked = edge && edge.fragile && (uses[e] ?? 0) >= 2;
          out = {
            ...out,
            route: [...out.route, input.to],
            uses,
            moves: out.moves + 1,
            cracks: cracked && edge ? [...out.cracks, edge.meridian] : out.cracks,
          };
          if (routeComplete(out)) out = { ...out, outcome: 'success' };
          else if (out.moves >= out.puzzle.moveLimit) out = { ...out, outcome: 'failed' };
          break;
        }
        case 'clear': {
          if (out.route.length < 2) break;
          const from = out.route.at(-2) as number;
          const to = out.route.at(-1) as number;
          const e = edgeIndex(out.puzzle.edges, from, to);
          const uses = out.uses.slice();
          uses[e] = Math.max(0, (uses[e] ?? 0) - 1);
          out = { ...out, route: out.route.slice(0, -1), uses };
          break;
        }
        case 'submit':
          out = { ...out, outcome: routeComplete(out) ? 'success' : 'failed' };
          break;
        case 'abort':
          out = { ...out, outcome: 'aborted' };
          break;
        default:
          out = { ...out, refused: out.refused + 1 };
      }
    }
    return out;
  },

  done: (s) => s.outcome !== 'open',
  clock: (s) => s.moves,
  score: meridianScore,

  result(s, run, content, routine) {
    const def = content.minigames.get('meridian_circulation');
    const score = routine ? routineScore(def.grades, routine) : meridianScore(s);
    const success = routine ? routine !== 'F' : s.outcome === 'success';
    const grade = routine ?? (success ? gradeFor(score, def.grades) : 'F');
    const cracks = routine ? [] : s.cracks;
    const effects: Effect[] = cracks.map((m) => ({ kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: m, cause: 'a cracked channel' }));
    const summary: string[] = [
      routine ? 'A practiced circuit, the long way round' : success ? `Circuit closed in ${s.moves} of ${s.puzzle.moveLimit} moves` : 'The circuit never closed.',
    ];
    if (cracks.length > 0) summary.push(`Cracked channels strained the ${[...new Set(cracks)].join(', ').replace(/_/g, ' ')} meridian(s).`);
    if (s.ctx.purpose === 'clear') {
      if (success) for (const m of s.ctx.targets) effects.push({ kind: 'cure', setback: 'meridian_damage', amount: CLEAR_CURE, meridian: m });
      if (success && s.ctx.targets.length > 0) summary.push('Blocked channels eased toward open.');
      return { kind: 'meridian_circulation', grade, score, catastrophic: cracks.length > 0, effects, summary };
    }
    // Breakthrough (docs/04 §7).
    if (success) {
      effects.push({ kind: 'breakthrough' });
      if (grade === 'S') effects.push({ kind: 'cure', setback: 'impure_foundation', amount: BREAKTHROUGH_PURITY.perfect });
      if (grade === 'C') effects.push({ kind: 'setback', setback: 'impure_foundation', amount: BREAKTHROUGH_PURITY.rushed, cause: 'a rushed foundation' });
      summary.push(grade === 'C' ? 'Through the bottleneck, on a rushed foundation.' : 'Through the bottleneck.');
      return { kind: 'meridian_circulation', grade, score, catastrophic: cracks.length > 0, effects, summary };
    }
    const threshold = layerDef(content, run.character.cultivation.layer).progressToNext;
    effects.push(
      { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'failed breakthrough' },
      { kind: 'cultivation', amount: -Math.round(threshold * BREAKTHROUGH_FAIL_PROGRESS_LOSS) },
    );
    if (run.character.afflictions.foundationPurity < BREAKTHROUGH_PURITY.crumblingBelow) {
      const meridian = Rng.fromState(s.seed).fork('crumble').pick(MERIDIANS);
      effects.push({ kind: 'setback', setback: 'meridian_damage', amount: 1, meridian, cause: 'a crumbling foundation' });
    }
    summary.push('The breakthrough failed; Qi turned back on itself.');
    return { kind: 'meridian_circulation', grade: 'F', score, catastrophic: true, effects, summary };
  },
};

function meridianScore(s: MeridianState): number {
  if (s.outcome !== 'success') return 0;
  const par = s.puzzle.planted.length - 1;
  const room = s.puzzle.moveLimit - par;
  const efficiency = room <= 0 ? 1 : clamp01((s.puzzle.moveLimit - s.moves) / room);
  return ROUTE_SCORE.floor + ROUTE_SCORE.span * efficiency;
}
