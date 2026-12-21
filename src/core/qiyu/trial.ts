/**
 * @module core/qiyu/trial
 * The Mirror of the Drowned Moon (docs/04 §8.3): a pure 60 Hz sim of the
 * Inheritance Trial. The UI steps this very sim tick by tick; core replays the
 * input log from `run.pending.seed` (core/minigames/session.ts), so the verdict
 * the player saw is the verdict the run gets. No transcendental Math, no clocks.
 *
 *   still    the pool is calm until the player presses `confirm`; the moon is
 *            already setting (moonlight drains one per tick from tick 0)
 *   show     the saint's reflection writes stroke i for `showTicks`
 *   answer   `windowTicks` to answer with the MIRROR image: left ↔ right swapped,
 *            up and down unchanged. Strokes from `doubleFrom` on are double:
 *            two inputs in the one window. Presses outside a window are ignored.
 *   ripple   RIPPLE_TICKS of settling water before the next stroke
 *
 * A stroke ends clean, or with its first mistake: `miss` (the window closed),
 * `wrong` (another direction) or `unmirrored` (the literal direction shown, not
 * its reflection). A mistake also costs `cloudTicks` of moonlight. More than
 * `tolerance` mistakes, or moonlight reaching 0, fails the trial; answering the
 * last stroke passes it. Grades: S clean, A passed with mistakes, F failed.
 *
 * Clue bonuses (`trialParams`): stele +600 moonlight, silver scale +1 tolerance,
 * ballad +1 preview (the next stroke is visible while answering).
 */
import { Rng } from '../rng/prng.ts';
import type { ClueId, ContentDB, MinigameInput, MinigameKey, MinigameResult, QiyuDef, RngState } from '../schema/index.ts';
import { isAbort } from '../minigames/framework.ts';

export const TRIAL_DIRECTIONS = ['right', 'down', 'left', 'up'] as const;
export type TrialDirection = (typeof TRIAL_DIRECTIONS)[number];

/** The four sword-calligraphy strokes (docs/04 §8.3): 横 → right, 竖 → down, 撇 → left, 提 → up. */
export const STROKE_GLYPHS: Readonly<Record<TrialDirection, string>> = { right: '横', down: '竖', left: '撇', up: '提' };

/** Ticks of settling water between one stroke's answer and the next stroke. */
export const RIPPLE_TICKS = 48;

export interface TrialParams {
  readonly strokes: number;
  readonly showTicks: number;
  readonly windowTicks: number;
  readonly tolerance: number;
  readonly moonlight: number;
  readonly preview: number;
  readonly doubleFrom: number;
  readonly cloudTicks: number;
}

export type TrialPhase = 'still' | 'show' | 'answer' | 'ripple' | 'passed' | 'failed' | 'abandoned';
export type StrokeResult = 'clean' | 'miss' | 'wrong' | 'unmirrored';

export interface TrialState {
  readonly params: TrialParams;
  /** What the reflection writes (hidden until shown; the UI reads it through `perceiveTrial`). */
  readonly strokes: readonly (readonly TrialDirection[])[];
  readonly tick: number;
  readonly phase: TrialPhase;
  readonly phaseTick: number;
  /** Index of the current stroke (0-based). */
  readonly index: number;
  /** Inputs already answered correctly within the current stroke. */
  readonly entered: number;
  readonly moonlight: number;
  readonly mistakes: number;
  readonly results: readonly StrokeResult[];
  readonly failCause: 'mistakes' | 'moonlight' | null;
}

const MIRROR: Readonly<Record<TrialDirection, TrialDirection>> = { left: 'right', right: 'left', up: 'up', down: 'down' };

/** The reflection's answer: left ↔ right swapped, up and down unchanged. */
export function mirror(d: TrialDirection): TrialDirection {
  return MIRROR[d];
}

const isDirection = (k: MinigameKey): k is TrialDirection => (TRIAL_DIRECTIONS as readonly string[]).includes(k);

/** The def's trial with the bonuses of the clues the disciple holds. */
export function trialParams(def: QiyuDef, clues: readonly ClueId[], content: ContentDB): TrialParams {
  const bonus = { tolerance: 0, preview: 0, moonlight: 0 };
  for (const id of clues) {
    const clue = content.clues.find(id);
    if (clue?.qiyu === def.id && clue.trialBonus) bonus[clue.trialBonus.kind] += clue.trialBonus.amount;
  }
  return {
    strokes: def.trial.strokes,
    showTicks: def.trial.showTicksPerStroke,
    windowTicks: def.trial.inputWindowTicks,
    tolerance: def.trial.tolerance + bonus.tolerance,
    moonlight: def.trial.moonlightTicks + bonus.moonlight,
    preview: bonus.preview,
    doubleFrom: def.trial.doubleFrom,
    cloudTicks: def.trial.cloudTicks,
  };
}

/** Draw the strokes from the seed: strokes ≥ `doubleFrom` are two different directions. */
export function drawStrokes(params: TrialParams, seed: RngState): TrialDirection[][] {
  const rng = Rng.fromState(seed);
  const out: TrialDirection[][] = [];
  for (let i = 0; i < params.strokes; i++) {
    const first = TRIAL_DIRECTIONS[rng.int(0, 3)]!;
    if (i + 1 < params.doubleFrom) {
      out.push([first]);
      continue;
    }
    const others = TRIAL_DIRECTIONS.filter((d) => d !== first);
    out.push([first, others[rng.int(0, others.length - 1)]!]);
  }
  return out;
}

export function initTrial(params: TrialParams, seed: RngState): TrialState {
  return {
    params,
    strokes: drawStrokes(params, seed),
    tick: 0,
    phase: 'still',
    phaseTick: 0,
    index: 0,
    entered: 0,
    moonlight: params.moonlight,
    mistakes: 0,
    results: [],
    failCause: null,
  };
}

export const trialDone = (s: TrialState): boolean => s.phase === 'passed' || s.phase === 'failed' || s.phase === 'abandoned';

type Draft = { -readonly [K in keyof TrialState]: TrialState[K] };

function endStroke(t: Draft, result: StrokeResult): void {
  t.results = [...t.results, result];
  if (result !== 'clean') {
    t.mistakes += 1;
    t.moonlight -= t.params.cloudTicks;
  }
  t.phaseTick = 0;
  t.entered = 0;
  if (t.mistakes > t.params.tolerance) {
    t.phase = 'failed';
    t.failCause = 'mistakes';
  } else if (t.moonlight <= 0) {
    t.phase = 'failed';
    t.failCause = 'moonlight';
  } else if (t.index + 1 >= t.strokes.length) t.phase = 'passed';
  else t.phase = 'ripple';
}

function answer(t: Draft, key: TrialDirection): void {
  const shown = t.strokes[t.index]?.[t.entered];
  if (shown === undefined) return;
  const expected = mirror(shown);
  if (key === expected) {
    t.entered += 1;
    if (t.entered >= (t.strokes[t.index]?.length ?? 0)) endStroke(t, 'clean');
    return;
  }
  endStroke(t, key === shown ? 'unmirrored' : 'wrong');
}

/** Exactly one tick: this tick's presses, then the clock. */
export function stepTrial(state: TrialState, inputs: readonly MinigameInput[]): TrialState {
  if (trialDone(state)) return state;
  if (isAbort(inputs)) return { ...state, phase: 'abandoned' };
  const t: Draft = { ...state };
  for (const i of inputs) {
    if (i.kind !== 'press') continue;
    if (t.phase === 'still' && i.key === 'confirm') {
      t.phase = 'show';
      t.phaseTick = 0;
    } else if (t.phase === 'answer' && isDirection(i.key)) answer(t, i.key);
  }
  if (trialDone(t)) return { ...t, tick: t.tick + 1 };
  t.tick += 1;
  t.moonlight -= 1;
  if (t.phase !== 'still') t.phaseTick += 1;
  if (t.moonlight <= 0) {
    t.phase = 'failed';
    t.failCause = 'moonlight';
  } else if (t.phase === 'show' && t.phaseTick >= t.params.showTicks) {
    t.phase = 'answer';
    t.phaseTick = 0;
    t.entered = 0;
  } else if (t.phase === 'answer' && t.phaseTick >= t.params.windowTicks) endStroke(t, 'miss');
  else if (t.phase === 'ripple' && t.phaseTick >= RIPPLE_TICKS) {
    t.index += 1;
    t.phase = 'show';
    t.phaseTick = 0;
  }
  return t;
}

/** Replay a whole timing log from the seed up to `endTick`; a trial still running there is abandoned. */
export function replayTrial(params: TrialParams, seed: RngState, inputs: readonly MinigameInput[], endTick: number): TrialState {
  const byTick = new Map<number, MinigameInput[]>();
  for (const i of inputs) {
    if (i.kind !== 'press' && i.kind !== 'release') continue;
    byTick.set(i.tick, [...(byTick.get(i.tick) ?? []), i]);
  }
  let s = initTrial(params, seed);
  while (!trialDone(s) && s.tick < endTick) s = stepTrial(s, byTick.get(s.tick) ?? []);
  return trialDone(s) ? s : stepTrial(s, [{ kind: 'abort' }]);
}

export function trialScore(s: TrialState): number {
  return s.params.strokes > 0 ? s.results.filter((r) => r === 'clean').length / s.params.strokes : 0;
}

/** The verdict as a MinigameResult; the run applies it in core/qiyu/inheritance.ts. */
export function trialResult(s: TrialState): MinigameResult {
  const passed = s.phase === 'passed';
  const grade = passed ? (s.mistakes === 0 ? 'S' : 'A') : 'F';
  const summary = passed
    ? [`The reflection lowers her blade. ${s.mistakes === 0 ? 'Every stroke mirrored.' : `${s.mistakes} stroke${s.mistakes === 1 ? '' : 's'} faltered, and she let it pass.`}`]
    : s.phase === 'abandoned'
      ? ['You rise from the bank before the reflection finishes. The pool goes dark.']
      : [s.failCause === 'moonlight' ? 'Clouds swallow the moon. The reflection is gone.' : 'Your blade answers the sword, not the reflection. The pool goes dark.'];
  return { kind: 'inheritance_trial', grade, score: trialScore(s), catastrophic: !passed, effects: [], summary };
}

/** What the player can see: shown strokes only, and the next one with the ballad. */
export interface PerceivedTrial {
  readonly phase: TrialPhase;
  readonly tick: number;
  readonly phaseTick: number;
  readonly stroke: number;
  readonly strokes: number;
  /** The stroke on the water now (show and answer phases), as the reflection writes it. */
  readonly current: readonly TrialDirection[] | null;
  readonly entered: number;
  /** The stroke after this one, while answering (preview ≥ 1). */
  readonly next: readonly TrialDirection[] | null;
  /** Strokes of preview the disciple's clues earned (the ballad); known to them. */
  readonly preview: number;
  readonly moonlight: number;
  readonly moonlightMax: number;
  readonly mistakes: number;
  readonly tolerance: number;
  readonly windowTicks: number;
  readonly showTicks: number;
  readonly results: readonly StrokeResult[];
  readonly failCause: TrialState['failCause'];
}

export function perceiveTrial(s: TrialState): PerceivedTrial {
  const visible = s.phase === 'show' || s.phase === 'answer';
  const next = s.phase === 'answer' && s.params.preview > 0 ? (s.strokes[s.index + 1] ?? null) : null;
  return {
    phase: s.phase,
    tick: s.tick,
    phaseTick: s.phaseTick,
    stroke: s.index,
    strokes: s.params.strokes,
    current: visible ? (s.strokes[s.index] ?? null) : null,
    entered: s.entered,
    next,
    preview: s.params.preview,
    moonlight: Math.max(0, s.moonlight),
    moonlightMax: s.params.moonlight,
    mistakes: s.mistakes,
    tolerance: s.params.tolerance,
    windowTicks: s.params.windowTicks,
    showTicks: s.params.showTicks,
    results: s.results,
    failCause: s.failCause,
  };
}
