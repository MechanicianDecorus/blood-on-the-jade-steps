/**
 * @module ui/bridge/selectors
 * The only UI module that calls the Perception Firewall (docs/01 §4.1). React
 * components, the debug hook and (from M2) engine/audio consumers read the run
 * through these selectors, never through the raw RunSaveState; since M4 the
 * same holds for a live minigame session (its state carries the true lattice
 * and the herbs' flaws).
 */
import type { MinigameSession } from '../../core/minigames/session.ts';
import { perceiveRun, type PerceivedRun } from '../../core/scrutiny/perceive.ts';
import { perceiveSession, type PerceivedSession } from '../../core/scrutiny/perceiveMinigame.ts';
import type { RunSaveState } from '../../core/schema/index.ts';
import { gameContent, useGameStore, useMinigameDriver } from '../store.ts';

const cache = new WeakMap<RunSaveState, PerceivedRun>();

/** The perceived view of a run, memoised per run object (runs are immutable). */
export function selectPerceived(run: RunSaveState | null): PerceivedRun | null {
  if (!run) return null;
  let view = cache.get(run);
  if (!view) {
    view = perceiveRun(run, gameContent);
    cache.set(run, view);
  }
  return view;
}

export function usePerceivedRun(): PerceivedRun | null {
  return selectPerceived(useGameStore((s) => s.run));
}

const sessionCache = new WeakMap<MinigameSession, PerceivedSession>();

/** A live minigame session as the disciple perceives it, memoised per session object. */
export function selectPerceivedSession(session: MinigameSession | null, run: RunSaveState | null): PerceivedSession | null {
  if (!session || !run) return null;
  let view = sessionCache.get(session);
  if (!view) {
    view = perceiveSession(session, run, gameContent);
    sessionCache.set(session, view);
  }
  return view;
}

/** The live minigame session (ui/bridge/minigame.ts) through the firewall. */
export function usePerceivedSession(): PerceivedSession | null {
  const session = useMinigameDriver((s) => s.session);
  const run = useGameStore((s) => s.run);
  return selectPerceivedSession(session, run);
}
