/**
 * @module core/minigames/framework
 * The pure-sim contract of the five daily minigames (docs/04 §3.1):
 *
 *   init(params, seed, ctx, mods) → S   params already tier-selected and modified
 *   step(S, inputs) → S                 exactly one tick (timing) or one move (puzzle)
 *   done(S) → boolean
 *   result(S, run, content) → MinigameResult   grade, score and the Effects to apply
 *
 * The UI runs these very functions tick by tick; core replays the same input
 * log from `run.pending.seed` (core/minigames/session.ts), so the grade the
 * player saw is the grade the run gets (risk R3, docs/08). Sims are pure: no
 * Math.random, no clocks, no transcendental Math (waves use core/math/lut.ts);
 * their randomness lives in an RngState carried inside their own state.
 *
 * `MinigameMods.setup` freezes what a session reads from the run and content
 * when it opens (the recipe's heat curve and herb flaws, the meridian map, the
 * manual's lattice spec and copy flaw…), so `init` needs no ContentDB.
 */
import type {
  ContentDB,
  Grade,
  GradeThresholds,
  HeatPhase,
  HiddenFlawKind,
  ItemId,
  ItemInstanceId,
  MeridianMap,
  MinigameContext,
  MinigameDef,
  MinigameInput,
  MinigameKey,
  MinigameKind,
  MinigameParamsByKind,
  MinigameResult,
  RngState,
  RunSaveState,
  ScripturePuzzleSpec,
} from '../schema/index.ts';

/** Fixed simulation rate of the timing games (docs/01 §3.2). */
export { TICKS_PER_SECOND } from '../constants.ts';

/** Scripture copy flaws that doctor a lattice (docs/04 §5.2). */
export const LATTICE_FLAWS = ['inverted_meridian', 'tampered_line', 'missing_verse'] as const;
export type LatticeFlaw = (typeof LATTICE_FLAWS)[number];

export function isLatticeFlaw(kind: HiddenFlawKind): kind is LatticeFlaw {
  return (LATTICE_FLAWS as readonly string[]).includes(kind);
}

/** One recipe herb as the cauldron sees it: the instance dropped and its (hidden) flaws. */
export interface SessionHerb {
  readonly instance: ItemInstanceId;
  readonly item: ItemId;
  readonly qty: number;
  readonly flaws: readonly HiddenFlawKind[];
}

/** What a session reads from the run and content, frozen when it opens. */
export type SessionSetup =
  | { readonly kind: 'qi_gathering' }
  | { readonly kind: 'body_tempering' }
  | {
      readonly kind: 'pill_refining';
      readonly phases: readonly HeatPhase[];
      readonly herbs: readonly SessionHerb[];
      /** ± heat noise per tick (pill toxicity ≥ 60 lowers `heat_stability`). */
      readonly heatNoise: number;
      /** Π `vessel_capacity`: multiplies the pills a session yields. */
      readonly vessel: number;
    }
  | { readonly kind: 'meridian_circulation'; readonly meridians: MeridianMap }
  | {
      readonly kind: 'scripture_study';
      readonly spec: ScripturePuzzleSpec;
      /** Seed of this reading of the manual: stable across sessions until a full solve. */
      readonly latticeSeed: RngState;
      readonly flaw: LatticeFlaw | null;
      /** Cells solved in earlier sessions of this reading (ManualProgress.solvedCells). */
      readonly solvedCells: readonly number[];
      /** Cells remembered from a past life (carried KnowledgeDef.prefilledCells). */
      readonly prefilled: number;
    };

export interface MinigameMods {
  /** Π of `yield` modifiers (docs/04 §3.3), applied by `result` to the activity's yield. */
  readonly yield: number;
  readonly setup: SessionSetup;
}

export interface MinigameSim<K extends MinigameKind, S> {
  readonly kind: K;
  readonly family: 'timing' | 'puzzle';
  init(params: MinigameParamsByKind[K], seed: RngState, ctx: MinigameContext, mods: MinigameMods): S;
  step(state: S, inputs: readonly MinigameInput[]): S;
  done(state: S): boolean;
  /** The live score in [0, 1]: what the session is worth if it ended now. */
  score(state: S): number;
  /**
   * The session's outcome. With `routine` (the Practiced Routine, docs/04 §3.4) the
   * state is a fresh `init` and the grade is `routine`: never a catastrophe, never an S-perk.
   */
  result(state: S, run: RunSaveState, content: ContentDB, routine?: Grade): MinigameResult;
  /** Ticks simulated (timing) or moves applied (puzzle). */
  clock(state: S): number;
}

// ── Grades ───────────────────────────────────────────────────────────────────
export const GRADE_ORDER: readonly Grade[] = ['F', 'C', 'B', 'A', 'S'];

/** Typical multiplier on an activity's yield per grade (docs/04 §3.2). */
export const GRADE_YIELD: Readonly<Record<Grade, number>> = { S: 1.5, A: 1.25, B: 1, C: 0.6, F: 0.15 };

export function gradeFor(score: number, grades: GradeThresholds): Grade {
  if (score >= grades.S) return 'S';
  if (score >= grades.A) return 'A';
  if (score >= grades.B) return 'B';
  if (score >= grades.C) return 'C';
  return 'F';
}

export function gradeAtLeast(grade: Grade, floor: Grade): boolean {
  return GRADE_ORDER.indexOf(grade) >= GRADE_ORDER.indexOf(floor);
}

/** The score a Practiced Routine reports: the floor of its grade. */
export function routineScore(grades: GradeThresholds, grade: Grade): number {
  return grade === 'F' ? 0 : grades[grade];
}

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);

// ── Tiers (docs/04 §3.3) ─────────────────────────────────────────────────────
/** The highest defined tier ≤ the requested one (or the lowest defined, if none is). */
export function tierParams<K extends MinigameKind>(def: MinigameDef<K>, requested: number): MinigameParamsByKind[K] {
  let best: (typeof def.tiers)[number] | undefined;
  let lowest: (typeof def.tiers)[number] | undefined;
  for (const t of def.tiers) {
    if (t.tier <= requested && (!best || t.tier > best.tier)) best = t;
    if (!lowest || t.tier < lowest.tier) lowest = t;
  }
  const pick = best ?? lowest;
  if (!pick) throw new Error(`minigame ${def.id} defines no tiers`);
  return pick.params;
}

// ── Inputs ───────────────────────────────────────────────────────────────────
export const MINIGAME_KEYS: readonly MinigameKey[] = ['breath', 'up', 'down', 'left', 'right', 'bellows', 'drop', 'confirm'];
/** A session log longer than this is refused (a 60 s session at 60 Hz has 3,600 ticks). */
export const MAX_INPUTS = 20_000;
export const MAX_TICK = 36_000;

const TIMING_KINDS: ReadonlySet<string> = new Set(['press', 'release']);
const PUZZLE_KINDS: ReadonlySet<string> = new Set(['route', 'place', 'clear', 'mark_tamper', 'hint', 'submit', 'abort']);
const isInt = (v: unknown, min = 0, max = MAX_TICK): boolean => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Why an input log is malformed for this family, or null. Player input never throws. */
export function inputLogProblem(family: 'timing' | 'puzzle', inputs: unknown, endTick: unknown): string | null {
  if (!Array.isArray(inputs)) return 'inputs must be a list';
  if (inputs.length > MAX_INPUTS) return `more than ${MAX_INPUTS} inputs`;
  if (!isInt(endTick)) return 'endTick must be a whole tick';
  let last = 0;
  for (const raw of inputs as unknown[]) {
    if (raw === null || typeof raw !== 'object') return 'malformed input';
    const i = raw as Record<string, unknown>;
    const kind = i['kind'];
    if (typeof kind !== 'string') return 'malformed input';
    if (family === 'timing') {
      if (!TIMING_KINDS.has(kind) && kind !== 'abort') return `${kind} is not a timing input`;
      if (kind === 'abort') continue;
      if (!MINIGAME_KEYS.includes(i['key'] as MinigameKey)) return 'unknown key';
      if (!isInt(i['tick']) || (i['tick'] as number) < last) return 'input ticks must be whole and in order';
      last = i['tick'] as number;
      continue;
    }
    if (!PUZZLE_KINDS.has(kind)) return `${kind} is not a puzzle move`;
    if (kind === 'route' && !(isInt(i['from'], 0, 64) && isInt(i['to'], 0, 64))) return 'malformed route';
    if (kind === 'place' && !(isInt(i['cell'], 0, 64) && isInt(i['glyph'], 0, 16))) return 'malformed place';
    if (kind === 'clear' && !isInt(i['cell'], -1, 64)) return 'malformed clear';
    if (kind === 'mark_tamper' && !isInt(i['row'], 0, 16)) return 'malformed mark';
  }
  return null;
}

/** Inputs of a timing log grouped by tick (the log is already validated and ordered). */
export function inputsByTick(inputs: readonly MinigameInput[]): Map<number, MinigameInput[]> {
  const out = new Map<number, MinigameInput[]>();
  for (const i of inputs) {
    if (i.kind !== 'press' && i.kind !== 'release') continue;
    const list = out.get(i.tick);
    if (list) list.push(i);
    else out.set(i.tick, [i]);
  }
  return out;
}

export function pressed(inputs: readonly MinigameInput[], key: MinigameKey): boolean {
  return inputs.some((i) => i.kind === 'press' && i.key === key);
}

export function released(inputs: readonly MinigameInput[], key: MinigameKey): boolean {
  return inputs.some((i) => i.kind === 'release' && i.key === key);
}

export const isAbort = (inputs: readonly MinigameInput[]): boolean => inputs.some((i) => i.kind === 'abort');
