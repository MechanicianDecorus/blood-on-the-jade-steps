/**
 * @module core/rivals/expose
 * Exposing a rival (docs/03 §5.4): falsified merit zeroed, merit −50. A second
 * exposure, or an exposure once the rival has sabotaged three times, expels
 * them. Used by accusations (core/rivals/accuse.ts), the sect catching a rival
 * in the act (core/rivals/sabotage.ts) and the `expose_rival` effect. Imports
 * nothing that applies effects, so the effect interpreter can call it.
 */
import { emit, type EffectContext } from '../rules/context.ts';
import type { NpcId, RunSaveState } from '../schema/index.ts';

export const EXPOSURE_MERIT_PENALTY = 50;
export const EXPEL_AT_EXPOSURES = 2;
export const EXPEL_AT_SABOTAGES = 3;

/** Expose a rival (by the disciple's evidence or the sect's own eyes). */
export function exposeRival(draft: RunSaveState, ctx: EffectContext, rival: NpcId, by: 'player' | 'sect'): void {
  const r = draft.rivals[rival];
  if (!r || r.expelled) return;
  r.exposed = true;
  r.exposures += 1;
  r.falsifiedMerit = 0;
  r.merit = Math.max(0, r.merit - EXPOSURE_MERIT_PENALTY);
  if (r.exposures >= EXPEL_AT_EXPOSURES || r.sabotages >= EXPEL_AT_SABOTAGES) r.expelled = true;
  emit(ctx, { type: 'rival_exposed', rival, by, expelled: r.expelled });
}
