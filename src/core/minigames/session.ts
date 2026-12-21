/**
 * @module core/minigames/session
 * One played minigame session (docs/04 §3, docs/01 §3.2). `openSession` reads
 * the pending activity, picks the tier's params, applies `minigame` modifiers
 * (docs/04 §3.3) and freezes what the sim needs from the run (`SessionSetup`);
 * the seed is `run.pending.seed`. The UI steps the very same session tick by
 * tick (or move by move); `replaySession` re-runs an input log from scratch, so
 * the grade core applies is the grade the player saw (risk R3, docs/08).
 *
 *   timing_window    × harmonyBand / perfect + good windows / dropWindowTicks
 *   greed_tolerance  × backlashLimit / tensionLimit
 *   heat_stability   heat noise = round(HEAT_NOISE_MAX × (1 − stability))
 *   vessel_capacity  × pills per session
 *   hint_count       + scripture hints
 *   yield            × the session's yield
 */
import { deriveState } from '../rng/prng.ts';
import { applyModifiers, collectModifiers } from '../rules/modifiers.ts';
import type {
  ContentDB,
  Grade,
  MinigameInput,
  MinigameKind,
  MinigameParam,
  MinigameParamsByKind,
  MinigameResult,
  Modifier,
  RunSaveState,
} from '../schema/index.ts';
import { stateHash } from '../util/json.ts';
import { bodyTemperingSim } from './bodyTempering.ts';
import { inputLogProblem, inputsByTick, isLatticeFlaw, tierParams, type MinigameMods, type MinigameSim, type SessionSetup } from './framework.ts';
import { meridianSim } from './meridian/sim.ts';
import { pillRefiningSim } from './pillRefining.ts';
import { qiGatheringSim } from './qiGathering.ts';
import { scriptureSim } from './scripture/sim.ts';
import { initTrial, stepTrial, trialDone, trialParams, trialResult, trialScore, type TrialState } from '../qiyu/trial.ts';

export const HEAT_NOISE_MAX = 20;

// Sim states differ per kind; the registry erases them behind MinigameSession.
type ErasedSim = MinigameSim<MinigameKind, any>;

export const SIMS: Readonly<Record<MinigameKind, ErasedSim>> = {
  qi_gathering: qiGatheringSim as ErasedSim,
  body_tempering: bodyTemperingSim as ErasedSim,
  pill_refining: pillRefiningSim as ErasedSim,
  meridian_circulation: meridianSim as ErasedSim,
  scripture_study: scriptureSim as ErasedSim,
};

export interface MinigameSession {
  readonly kind: MinigameKind | 'inheritance_trial';
  readonly family: 'timing' | 'puzzle';
  readonly tier: number;
  /** The sim's own state: hidden truth included. UI reads it only through perceiveSession. */
  readonly state: unknown;
}

const PARAM_FIELDS: Readonly<Partial<Record<MinigameParam, Readonly<Partial<Record<MinigameKind, readonly string[]>>>>>> = {
  timing_window: {
    qi_gathering: ['harmonyBand'],
    body_tempering: ['perfectWindowTicks', 'goodWindowTicks'],
    pill_refining: ['dropWindowTicks'],
  },
  greed_tolerance: { qi_gathering: ['backlashLimit'], body_tempering: ['tensionLimit'] },
  hint_count: { scripture_study: ['hints'] },
};
const ROUNDED = new Set(['harmonyBand', 'perfectWindowTicks', 'goodWindowTicks', 'dropWindowTicks', 'hints']);

function minigameModifiers(run: RunSaveState, content: ContentDB, kind: MinigameKind): Modifier[] {
  return collectModifiers(run, content).filter((m) => m.target.kind === 'minigame' && m.target.minigame === kind);
}

/** Tier params with the run's minigame modifiers applied. */
export function sessionParams<K extends MinigameKind>(run: RunSaveState, content: ContentDB, kind: K, tier: number): MinigameParamsByKind[K] {
  const base = tierParams(content.minigames.get(kind), tier) as unknown as Record<string, number>;
  const mods = minigameModifiers(run, content, kind);
  const out: Record<string, unknown> = { ...base };
  for (const [param, byKind] of Object.entries(PARAM_FIELDS) as [MinigameParam, Partial<Record<MinigameKind, readonly string[]>>][]) {
    for (const field of byKind[kind] ?? []) {
      const v = applyModifiers(base[field] as number, mods, { kind: 'minigame', minigame: kind, param });
      out[field] = ROUNDED.has(field) ? Math.max(0, Math.round(v)) : v;
    }
  }
  return out as unknown as MinigameParamsByKind[K];
}

function factor(run: RunSaveState, content: ContentDB, kind: MinigameKind, param: MinigameParam): number {
  return applyModifiers(1, minigameModifiers(run, content, kind), { kind: 'minigame', minigame: kind, param });
}

function setupFor(run: RunSaveState, content: ContentDB, kind: MinigameKind): SessionSetup | string {
  const p = run.pending;
  if (!p || p.kind !== 'minigame') return 'no minigame in progress';
  const ctx = p.context;
  switch (ctx.kind) {
    case 'qi_gathering':
      return { kind: 'qi_gathering' };
    case 'body_tempering':
      return { kind: 'body_tempering' };
    case 'pill_refining': {
      const recipe = content.recipes.find(ctx.recipe);
      if (!recipe) return 'unknown recipe';
      const herbs = recipe.herbs.map((h, i) => {
        const id = ctx.herbs[i];
        const inst = run.inventory.items.find((x) => x.id === id);
        return { instance: id ?? `ii.0`, item: h.herb, qty: h.qty, flaws: inst ? inst.flaws.map((f) => f.kind) : [] };
      });
      const stability = factor(run, content, kind, 'heat_stability');
      const heatNoise = Math.max(0, Math.round(HEAT_NOISE_MAX * (1 - Math.min(1, stability))));
      return { kind: 'pill_refining', phases: recipe.phases, herbs, heatNoise, vessel: factor(run, content, kind, 'vessel_capacity') };
    }
    case 'meridian_circulation':
      return { kind: 'meridian_circulation', meridians: { ...run.character.meridians } };
    case 'scripture_study': {
      const manual = content.manuals.find(ctx.manual);
      if (!manual) return 'unknown manual';
      const progress = run.character.manuals[ctx.manual];
      const copy = run.inventory.items.find((x) => x.id === ctx.copy);
      const flaw = copy?.flaws.map((f) => f.kind).find(isLatticeFlaw) ?? null;
      const prefilled = content.knowledge.all
        .filter((k) => k.manual === ctx.manual && run.world.knowledge.includes(k.id))
        .reduce((n, k) => n + (k.prefilledCells ?? 0), 0);
      return {
        kind: 'scripture_study',
        spec: manual.puzzle,
        latticeSeed: deriveState(run.seed, `lattice:${ctx.manual}:${progress?.mastery ?? 0}`),
        flaw,
        solvedCells: progress?.solvedCells ?? [],
        prefilled,
      };
    }
    case 'inheritance_trial':
      return 'the Inheritance Trial is not a daily minigame';
  }
}

/** The Inheritance Trial behind the same session interface (core/qiyu/trial.ts). */
const TRIAL_SIM = {
  family: 'timing' as const,
  step: (s: unknown, inputs: readonly MinigameInput[]): unknown => stepTrial(s as TrialState, inputs),
  done: (s: unknown): boolean => trialDone(s as TrialState),
  clock: (s: unknown): number => (s as TrialState).tick,
  score: (s: unknown): number => trialScore(s as TrialState),
};

type SessionOps = Pick<ErasedSim, 'family'> & {
  step(s: unknown, i: readonly MinigameInput[]): unknown;
  done(s: unknown): boolean;
  clock(s: unknown): number;
  score(s: unknown): number;
};
const opsOf = (kind: MinigameSession['kind']): SessionOps => (kind === 'inheritance_trial' ? TRIAL_SIM : SIMS[kind]);

function openTrial(run: RunSaveState, content: ContentDB): MinigameSession | string {
  const p = run.pending;
  if (!p || p.kind !== 'minigame' || p.context.kind !== 'inheritance_trial') return 'no Inheritance Trial in progress';
  const def = content.qiyu.find(p.context.qiyu);
  if (!def) return 'unknown Qiyu';
  const state = initTrial(trialParams(def, run.world.clues, content), p.seed);
  return { kind: 'inheritance_trial', family: 'timing', tier: p.tier, state };
}

/** Open the pending minigame as a fresh session, or say why it cannot be played. */
export function openSession(run: RunSaveState, content: ContentDB): MinigameSession | string {
  const p = run.pending;
  if (!p || p.kind !== 'minigame') return 'no minigame in progress';
  if (p.minigame === 'inheritance_trial') return openTrial(run, content);
  const kind = p.minigame;
  const setup = setupFor(run, content, kind);
  if (typeof setup === 'string') return setup;
  const sim = SIMS[kind];
  const mods: MinigameMods = { yield: factor(run, content, kind, 'yield'), setup };
  const state: unknown = sim.init(sessionParams(run, content, kind, p.tier), p.seed, p.context, mods);
  return { kind, family: sim.family, tier: p.tier, state };
}

/** One tick (timing) or one batch of moves (puzzle). */
export function stepSession(session: MinigameSession, inputs: readonly MinigameInput[]): MinigameSession {
  return { ...session, state: opsOf(session.kind).step(session.state, inputs) };
}

export const sessionDone = (s: MinigameSession): boolean => opsOf(s.kind).done(s.state);
export const sessionClock = (s: MinigameSession): number => opsOf(s.kind).clock(s.state);
export const sessionScore = (s: MinigameSession): number => opsOf(s.kind).score(s.state);
export const sessionHash = (s: MinigameSession): string => stateHash(s.state);

export function sessionResult(session: MinigameSession, run: RunSaveState, content: ContentDB): MinigameResult {
  if (session.kind === 'inheritance_trial') return trialResult(session.state as TrialState);
  return SIMS[session.kind].result(session.state, run, content);
}

/**
 * Replay a whole input log from the pending seed. Timing logs run tick by tick
 * up to `endTick`; a session still running there aborts (the UI's Abandon sends
 * the tick it abandoned on). Puzzle logs apply one move per step, and an
 * unfinished puzzle aborts.
 */
export function replaySession(
  run: RunSaveState,
  content: ContentDB,
  inputs: readonly MinigameInput[],
  endTick: number,
): { readonly session: MinigameSession; readonly result: MinigameResult } | string {
  const opened = openSession(run, content);
  if (typeof opened === 'string') return opened;
  const problem = inputLogProblem(opened.family, inputs, endTick);
  if (problem) return problem;
  let session = opened;
  if (opened.family === 'timing') {
    const byTick = inputsByTick(inputs);
    while (!sessionDone(session) && sessionClock(session) < endTick) {
      session = stepSession(session, byTick.get(sessionClock(session)) ?? []);
    }
  } else {
    for (const input of inputs) {
      if (sessionDone(session)) break;
      session = stepSession(session, [input]);
    }
  }
  if (!sessionDone(session)) session = stepSession(session, [{ kind: 'abort' }]);
  return { session, result: sessionResult(session, run, content) };
}

/**
 * The Practiced Routine (docs/04 §3.4): the pending session's result at
 * `autoResolve.yields` without playing it. No catastrophe, no S-perk.
 */
export function routineResult(run: RunSaveState, content: ContentDB, grade?: Grade): MinigameResult | string {
  const opened = openSession(run, content);
  if (typeof opened === 'string') return opened;
  if (opened.kind === 'inheritance_trial') return 'the Inheritance Trial cannot be skipped';
  const def = content.minigames.get(opened.kind);
  return SIMS[opened.kind].result(opened.state, run, content, grade ?? def.autoResolve.yields);
}
