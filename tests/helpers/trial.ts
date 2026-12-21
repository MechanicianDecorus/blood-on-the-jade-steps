/**
 * A scripted player for the Inheritance Trial (core/qiyu/trial.ts): it reads the
 * strokes from the sim (tests may), answers each per a plan, and records the
 * exact input log the UI would send, so a test can replay it through core.
 */
import { initTrial, mirror, stepTrial, trialDone, type TrialDirection, type TrialParams, type TrialState } from '../../src/core/qiyu/trial';
import type { MinigameInput, MinigameKey, RngState } from '../../src/core/schema';

/** How the player answers one stroke. `half`: only the first input of a double stroke. */
export type StrokePlan = 'clean' | 'miss' | 'wrong' | 'unmirrored' | 'half';

export interface TrialPlay {
  readonly state: TrialState;
  readonly log: MinigameInput[];
  readonly endTick: number;
}

const OTHER: Readonly<Record<TrialDirection, TrialDirection>> = { left: 'up', right: 'down', up: 'right', down: 'left' };

/** Keys pressed on one tick of the answer window. */
function keysFor(s: TrialState, plan: StrokePlan): MinigameKey[] {
  const stroke = s.strokes[s.index] ?? [];
  const shown = stroke[s.entered];
  if (!shown) return [];
  if (plan === 'miss' || (plan === 'half' && s.entered >= 1)) return [];
  if (plan === 'wrong') {
    let k = OTHER[shown];
    if (k === mirror(shown) || k === shown) k = OTHER[k];
    return [k];
  }
  if (plan === 'unmirrored') return [shown === 'up' || shown === 'down' ? OTHER[shown] : shown];
  return [mirror(shown)];
}

/**
 * Play the trial: press `confirm` after `waitTicks`, then answer stroke i per
 * `plans[i]` (default clean) `answerAt` ticks into its window, one input per tick.
 */
export function playTrial(
  params: TrialParams,
  seed: RngState,
  plans: readonly StrokePlan[] = [],
  opts: { readonly waitTicks?: number; readonly answerAt?: number; readonly maxTicks?: number } = {},
): TrialPlay {
  const wait = opts.waitTicks ?? 0;
  const answerAt = opts.answerAt ?? 2;
  let s = initTrial(params, seed);
  const log: MinigameInput[] = [];
  for (let guard = 0; guard < (opts.maxTicks ?? 20_000) && !trialDone(s); guard++) {
    const keys: MinigameKey[] = [];
    if (s.phase === 'still' && s.tick >= wait) keys.push('confirm');
    if (s.phase === 'answer' && s.phaseTick >= answerAt) keys.push(...keysFor(s, plans[s.index] ?? 'clean'));
    const inputs = keys.map((key): MinigameInput => ({ kind: 'press', key, tick: s.tick }));
    log.push(...inputs);
    s = stepTrial(s, inputs);
  }
  return { state: s, log, endTick: s.tick };
}
