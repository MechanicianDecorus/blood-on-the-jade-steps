/**
 * @module ui/bridge/selectors
 * The only UI module that calls the Perception Firewall (docs/01 §4.1). React
 * components, the debug hook and (from M2) engine/audio consumers read the run
 * through these selectors, never through the raw RunSaveState.
 */
import { perceiveRun, type PerceivedRun } from '../../core/scrutiny/perceive.ts';
import type { RunSaveState } from '../../core/schema/index.ts';
import { gameContent, useGameStore } from '../store.ts';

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
