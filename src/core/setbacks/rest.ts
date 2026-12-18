/**
 * @module core/setbacks/rest
 * What a `rest` slot cures (docs/04 §6): every SetbackDef `rest` cure whose
 * conditions hold. `consecutive: n` cures on every n-th rest in a row (Qi
 * Deviation: two rests, −1); `whileAtMost: v` only while the value is ≤ v
 * (injury −1 while ≤ 1).
 */
import { afflictionValue } from '../character/afflictions.ts';
import type { ContentDB, Effect, RunSaveState } from '../schema/index.ts';

/** The streak this rest would make: consecutive rests including this one. */
export function restStreak(run: RunSaveState): number {
  return run.stats.lastActivity === 'rest' ? run.stats.activityStreak + 1 : 1;
}

export function restCures(run: RunSaveState, content: ContentDB, streak: number): Effect[] {
  const effects: Effect[] = [];
  for (const def of content.setbacks.all) {
    const value = afflictionValue(run.character, def.id);
    if (value <= 0) continue;
    for (const cure of def.cures) {
      if (cure.kind !== 'rest') continue;
      if (cure.whileAtMost !== undefined && value > cure.whileAtMost) continue;
      if (streak % Math.max(1, cure.consecutive ?? 1) !== 0) continue;
      effects.push({ kind: 'cure', setback: def.id, amount: cure.amount });
    }
  }
  return effects;
}
