/**
 * Scripted minigame players (docs/04 §3–§5, docs/08 M4 gate). A player reads
 * ONLY the perceived session (core/scrutiny/perceiveMinigame.ts) and returns
 * the inputs for this tick (timing) or its next move (puzzle). `playSession`
 * drives the very `init`/`step` loop the UI runs and returns the input log
 * that `resolve_minigame` replays.
 *
 *   perfect  breathes on every trough and crest, strikes every form on the
 *            beat and steadies the needle, keeps the fire in band and drops on
 *            time, routes the shortest safe circuit, deduces the lattice (and
 *            marks a row it sees outlined in vermilion), answers every
 *            Inheritance Trial stroke with its mirror image
 *   idle     touches nothing; puzzles are submitted untouched
 *   greedy   holds every breath through the crest (Deep Draw spam)
 *   random   presses keys and makes moves at random (fuzz)
 */
import { MINIGAME_KEYS } from '../../src/core/minigames/framework.ts';
import { solveLattice, type Lattice } from '../../src/core/minigames/scripture/solve.ts';
import {
  openSession,
  sessionDone,
  stepSession,
  type MinigameSession,
} from '../../src/core/minigames/session.ts';
import { perceiveSession, type PerceivedSession } from '../../src/core/scrutiny/perceiveMinigame.ts';
import { mirror } from '../../src/core/qiyu/trial.ts';
import type { ContentDB, MinigameInput, MinigameKey, RunSaveState } from '../../src/core/schema/index.ts';
import type { Rng } from '../../src/core/rng/prng.ts';

export const PLAYER_NAMES = ['perfect', 'idle', 'greedy', 'random'] as const;
export type PlayerName = (typeof PLAYER_NAMES)[number];

/** Inputs for this tick (timing; ticks are stamped by the driver) or the next move (puzzle). */
type Act =
  | { readonly kind: 'press'; readonly key: MinigameKey }
  | { readonly kind: 'release'; readonly key: MinigameKey }
  | Exclude<MinigameInput, { kind: 'press' | 'release' }>;
export type Player = (view: PerceivedSession) => readonly Act[];

/** Puzzle sessions longer than this are abandoned (a player that never finishes). */
const MAX_PUZZLE_MOVES = 400;
/** Bellows presses are at least this many ticks apart: a human hand, not a machine gun. */
const BELLOWS_GAP = 10;

export interface PlayedSession {
  readonly inputs: readonly MinigameInput[];
  readonly endTick: number;
  readonly session: MinigameSession;
  readonly view: PerceivedSession;
}

/** Play the pending minigame of `run` with `player`; null when nothing playable is pending. */
export function playSession(run: RunSaveState, content: ContentDB, player: Player): PlayedSession | null {
  const opened = openSession(run, content);
  if (typeof opened === 'string') return null;
  let session = opened;
  const log: MinigameInput[] = [];
  if (session.family === 'timing') {
    let tick = 0;
    while (!sessionDone(session)) {
      const acts = player(perceiveSession(session, run, content));
      const inputs = acts.map((a): MinigameInput => (a.kind === 'press' ? { kind: 'press', key: a.key, tick } : a.kind === 'release' ? { kind: 'release', key: a.key, tick } : a));
      log.push(...inputs);
      session = stepSession(session, inputs);
      tick += 1;
    }
    return { inputs: log, endTick: tick, session, view: perceiveSession(session, run, content) };
  }
  for (let i = 0; i < MAX_PUZZLE_MOVES && !sessionDone(session); i++) {
    const acts = player(perceiveSession(session, run, content));
    const move: MinigameInput = (acts[0] as MinigameInput | undefined) ?? { kind: 'submit' };
    log.push(move);
    session = stepSession(session, [move]);
  }
  if (!sessionDone(session)) {
    log.push({ kind: 'abort' });
    session = stepSession(session, [{ kind: 'abort' }]);
  }
  return { inputs: log, endTick: 0, session, view: perceiveSession(session, run, content) };
}

export function makePlayer(name: PlayerName, rng: Rng): Player {
  switch (name) {
    case 'perfect':
      return perfectPlayer();
    case 'idle':
      return (v) => (v.kind === 'meridian_circulation' || v.kind === 'scripture_study' ? [{ kind: 'submit' }] : []);
    case 'greedy':
      return greedyPlayer();
    case 'random':
      return randomPlayer(rng);
  }
}

// ── perfect ──────────────────────────────────────────────────────────────────
function perfectPlayer(): Player {
  let lastBellows = -BELLOWS_GAP;
  let leftDown = false;
  let rightDown = false;
  let confirmDown = false;
  let plan: readonly Act[] = [];
  return (v) => {
    switch (v.kind) {
      case 'qi_gathering': {
        const now = v.events.find((e) => e.tick === v.tick && !e.matched);
        if (!now) return [];
        if (now.kind === 'trough' && !v.holding) return [{ kind: 'press', key: 'breath' }];
        if (now.kind === 'crest' && v.holding) return [{ kind: 'release', key: 'breath' }];
        return [];
      }
      case 'body_tempering': {
        const out: Act[] = [];
        const due = v.prompts.some((p) => p.tick === v.tick && p.judgement === 'pending');
        // Strike on the beat; let go once the form is judged (a hold judges itself at its end).
        if (confirmDown && v.holding === null) {
          out.push({ kind: 'release', key: 'confirm' });
          confirmDown = false;
        } else if (!confirmDown && due) {
          out.push({ kind: 'press', key: 'confirm' });
          confirmDown = true;
        }
        // Steady the needle: lean against it before it nears the limit.
        const t = v.tension ?? 0;
        const wantLeft = t > 0.25;
        const wantRight = t < -0.25;
        if (wantLeft !== leftDown) out.push({ kind: wantLeft ? 'press' : 'release', key: 'left' });
        if (wantRight !== rightDown) out.push({ kind: wantRight ? 'press' : 'release', key: 'right' });
        leftDown = wantLeft;
        rightDown = wantRight;
        return out;
      }
      case 'pill_refining': {
        const phase = v.phases[v.phase];
        if (!phase) return [];
        const out: Act[] = [];
        const [lo, hi] = phase.band;
        const inBand = v.gauge >= lo && v.gauge <= hi;
        if (inBand && v.dropWindowLeft !== null && v.drops[v.phase] === 'pending') out.push({ kind: 'press', key: 'drop' });
        if (v.gauge < lo + (hi - lo) * 0.35 && v.tick - lastBellows >= BELLOWS_GAP) {
          out.push({ kind: 'press', key: 'bellows' }, { kind: 'release', key: 'bellows' });
          lastBellows = v.tick;
        }
        return out;
      }
      case 'meridian_circulation': {
        if (plan.length === 0 || v.moves === 0) plan = circuitPlan(v);
        const next = plan[v.route.length - 1];
        return next ? [next] : [{ kind: 'submit' }];
      }
      case 'scripture_study':
        return [latticeMove(v)];
      case 'inheritance_trial': {
        // Wake the pool, then answer each stroke's reflection a beat after the window opens.
        if (v.phase === 'still') return [{ kind: 'press', key: 'confirm' }, { kind: 'release', key: 'confirm' }];
        const due = v.current?.[v.entered];
        if (v.phase !== 'answer' || !due || v.phaseTick < 2 + v.entered * 2) return [];
        const key = mirror(due);
        return [{ kind: 'press', key }, { kind: 'release', key }];
      }
    }
  };
}

/** The shortest closed circuit through every blockage that cracks nothing (or, failing that, cracks). */
function circuitPlan(v: Extract<PerceivedSession, { kind: 'meridian_circulation' }>): Act[] {
  const n = v.nodes.length;
  const adj: { to: number; edge: number }[][] = v.nodes.map(() => []);
  v.edges.forEach((e, i) => {
    if (e.impassable || e.capacity <= 0) return;
    adj[e.a]?.push({ to: e.b, edge: i });
    adj[e.b]?.push({ to: e.a, edge: i });
  });
  // All-pairs hop distances for the lower bound.
  const dist = v.nodes.map((_, s) => {
    const d = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
    d[s] = 0;
    const queue = [s];
    for (let q = 0; q < queue.length; q++) {
      const u = queue[q] as number;
      for (const { to } of adj[u] ?? []) {
        if (d[to] !== Number.POSITIVE_INFINITY) continue;
        d[to] = (d[u] ?? 0) + 1;
        queue.push(to);
      }
    }
    return d;
  });
  const blockages = v.nodes.flatMap((x, i) => (x.blockage ? [i] : []));
  const bound = (u: number, seen: ReadonlySet<number>): number => {
    let need = dist[u]?.[0] ?? Number.POSITIVE_INFINITY;
    for (const b of blockages) if (!seen.has(b)) need = Math.max(need, (dist[u]?.[b] ?? Infinity) + (dist[b]?.[0] ?? Infinity));
    return need;
  };
  for (const safe of [true, false]) {
    let budget = 200_000;
    const cap = (i: number): number => {
      const e = v.edges[i];
      return e ? (safe && e.fragile ? 1 : e.capacity) : 0;
    };
    for (let limit = bound(0, new Set([0])); limit <= v.moveLimit; limit++) {
      const uses = v.edges.map(() => 0);
      const path: number[] = [0];
      const walk = (u: number, depth: number): boolean => {
        if (--budget < 0) return false;
        const seen = new Set(path);
        if (u === 0 && depth > 0 && blockages.every((b) => seen.has(b))) return true;
        if (depth + bound(u, seen) > limit) return false;
        for (const { to, edge } of adj[u] ?? []) {
          if ((uses[edge] ?? 0) >= cap(edge)) continue;
          uses[edge] = (uses[edge] ?? 0) + 1;
          path.push(to);
          if (walk(to, depth + 1)) return true;
          path.pop();
          uses[edge] = (uses[edge] ?? 0) - 1;
        }
        return false;
      };
      if (walk(0, 0)) return path.slice(1).map((to, i) => ({ kind: 'route', from: path[i] as number, to }));
      if (budget < 0) break;
    }
  }
  return [];
}

/** The next lattice move of a deducing reader. */
function latticeMove(v: Extract<PerceivedSession, { kind: 'scripture_study' }>): Act {
  if (v.vermilionRow !== null && v.marked === null && !v.wrongMarks.includes(v.vermilionRow)) return { kind: 'mark_tamper', row: v.vermilionRow };
  const lattice: Lattice = {
    set: v.set,
    size: v.size,
    glyphs: v.glyphs.map((g) => g.id),
    givens: v.cells,
    marks: v.marks.map((m) => ({ a: m.a, b: m.b, rel: m.rel })),
  };
  const solutions = solveLattice(lattice, 2);
  const first = solutions[0];
  if (!first) {
    // What the reader wrote contradicts the verses: take back the latest own glyph.
    const own = v.cells.findIndex((c, i) => c !== null && v.origin[i] === 'reader');
    return own >= 0 ? { kind: 'clear', cell: own } : { kind: 'submit' };
  }
  // Where the readings agree first; then commit to one.
  const agreed = v.cells.findIndex((c, i) => c === null && solutions.every((s) => s[i] === first[i]));
  const cell = agreed >= 0 ? agreed : v.cells.findIndex((c) => c === null);
  return cell >= 0 ? { kind: 'place', cell, glyph: first[cell] as number } : { kind: 'submit' };
}

// ── greedy and random ────────────────────────────────────────────────────────
function greedyPlayer(): Player {
  const perfect = perfectPlayer();
  return (v) => {
    if (v.kind !== 'qi_gathering') return perfect(v);
    // Inhale on the first trough and never let go.
    return !v.holding && v.events.some((e) => e.tick === v.tick && e.kind === 'trough') ? [{ kind: 'press', key: 'breath' }] : [];
  };
}

function randomPlayer(rng: Rng): Player {
  const down = new Set<MinigameKey>();
  return (v) => {
    if (v.kind === 'meridian_circulation') {
      const at = v.route.at(-1) ?? 0;
      const options = v.edges.filter((e) => e.a === at || e.b === at);
      const e = options.length > 0 && rng.chance(0.9) ? rng.pick(options) : null;
      if (!e) return [rng.chance(0.5) ? { kind: 'clear', cell: -1 } : { kind: 'submit' }];
      return [{ kind: 'route', from: at, to: e.a === at ? e.b : e.a }];
    }
    if (v.kind === 'scripture_study') {
      const r = rng.float();
      if (r < 0.05) return [{ kind: 'hint' }];
      if (r < 0.08) return [{ kind: 'mark_tamper', row: rng.int(0, v.size - 1) }];
      return [{ kind: 'place', cell: rng.int(0, v.cells.length - 1), glyph: rng.pick(v.glyphs).id }];
    }
    if (!rng.chance(0.06)) return [];
    const key = rng.pick(MINIGAME_KEYS);
    const was = down.has(key);
    if (was) down.delete(key);
    else down.add(key);
    return [was ? { kind: 'release', key } : { kind: 'press', key }];
  };
}
