/**
 * @module core/run/replay
 * Repro capsules and golden replays (docs/01 §4.3, §7.2). A capsule is
 * `{ seed, creation, commands }`: creating the run and reducing the commands
 * in order reproduces the final state bit for bit, because the reducer is pure
 * and all randomness lives in the run's named streams.
 *
 * The profile matters only through `createRun` (runId, unlock checks), so a
 * capsule may carry the meta it was created under; without one, replays use a
 * fresh `REPLAY_PROFILE`, which is also what the bots and the dev quick-start
 * use.
 */
import { createMeta } from '../meta/profile.ts';
import type { ContentDB, CreationChoices, GameCommand, ReincarnationMetaState, RunSaveState } from '../schema/index.ts';
import { stateHash } from '../util/json.ts';
import { createRun } from './createRun.ts';
import { reduce } from './reduce.ts';

export const REPLAY_PROFILE = 'profile.replay';

export interface ReplayCapsule {
  readonly seed: string;
  readonly creation: CreationChoices;
  readonly commands: readonly GameCommand[];
  readonly meta?: ReincarnationMetaState;
}

/** A pinned replay fixture: the capsule plus the hash of its final run. */
export interface GoldenReplay extends ReplayCapsule {
  readonly expectHash: string;
}

export type ReplayResult =
  | { readonly ok: true; readonly run: RunSaveState; readonly applied: number; readonly denied: number; readonly hash: string }
  | { readonly ok: false; readonly errors: readonly string[] };

export function replay(capsule: ReplayCapsule, content: ContentDB): ReplayResult {
  if (capsule.seed !== capsule.creation.seed)
    return { ok: false, errors: [`capsule seed ${capsule.seed} ≠ creation seed ${capsule.creation.seed}`] };
  const created = createRun(capsule.creation, capsule.meta ?? createMeta(REPLAY_PROFILE), content);
  if (!created.ok) return { ok: false, errors: created.errors };
  let run = created.run;
  let applied = 0;
  let denied = 0;
  for (const cmd of capsule.commands) {
    const r = reduce(run, cmd, content);
    if (r.events.length === 1 && r.events[0]?.type === 'denied') denied++;
    else applied++;
    run = r.run;
  }
  return { ok: true, run, applied, denied, hash: stateHash(run) };
}
