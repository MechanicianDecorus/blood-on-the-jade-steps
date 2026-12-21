/**
 * @module ui/bridge/selectors
 * The only UI module that calls the Perception Firewall (docs/01 §4.1). React
 * components, the debug hook and (from M2) engine/audio consumers read the run
 * through these selectors, never through the raw RunSaveState; since M4 the
 * same holds for a live minigame session (its state carries the true lattice
 * and the herbs' flaws). Since M8 `selectUncanny` carries the Heart Demon's
 * audible phantom tell (core/scrutiny/perceiveSound.ts) to `ui/audio.ts`, its
 * one consumer (pinned by tests/architecture/boundaries.test.ts).
 */
import type { MinigameSession } from '../../core/minigames/session.ts';
import { perceiveRun, type PerceivedRun } from '../../core/scrutiny/perceive.ts';
import { perceiveSession, type PerceivedSession } from '../../core/scrutiny/perceiveMinigame.ts';
import { perceiveUncanny, type UncannyTelegraph } from '../../core/scrutiny/perceiveSound.ts';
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

const uncannyCache = new WeakMap<RunSaveState, readonly UncannyTelegraph[]>();

/** Phantom telegraphs the disciple's Heart Demon (≥ 3) hears as wrong. For the score's reversed bell only. */
export function selectUncanny(run: RunSaveState | null): readonly UncannyTelegraph[] {
  if (!run) return [];
  let tells = uncannyCache.get(run);
  if (!tells) {
    tells = perceiveUncanny(run);
    uncannyCache.set(run, tells);
  }
  return tells;
}
