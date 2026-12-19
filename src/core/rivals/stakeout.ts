/**
 * @module core/rivals/stakeout
 * The `stakeout` activity (docs/03 §3.2, §5.3): the disciple spends the slot
 * watching one site's zone. After the rivals act (endSlot), every trace laid
 * in that zone that day gets a look with +20. A quiet watch and a watch that
 * missed something read the same.
 */
import { emit, type EffectContext } from '../rules/context.ts';
import { endSlot } from '../run/pipeline.ts';
import type { InteractableId, RunSaveState } from '../schema/index.ts';
import { findInteractable } from '../world/zones.ts';
import { STAKEOUT_BONUS, searchTraces, tracesLaidThatDay } from './traces.ts';

export const QUIET_WATCH = 'You watch until your eyes ache. Nothing stirs that you can name.';

export function commitStakeout(draft: RunSaveState, ctx: EffectContext, target: InteractableId): string | null {
  const found = typeof target === 'string' ? findInteractable(ctx.content, target) : null;
  if (!found) return 'there is no such place to watch';
  draft.world.stakeout = { zone: found.zone.id, site: target, slot: draft.calendar.slot };
  endSlot(draft, ctx, 'stakeout');
  return null;
}

/** endSlot: resolve a stakeout kept this slot, after the rivals acted. */
export function resolveStakeout(draft: RunSaveState, ctx: EffectContext): void {
  const watch = draft.world.stakeout;
  if (!watch) return;
  draft.world.stakeout = null;
  if (watch.slot !== draft.calendar.slot) return;
  const { found, suspected } = searchTraces(draft, ctx, tracesLaidThatDay(draft, watch.zone, watch.slot), STAKEOUT_BONUS);
  const lines = [...found.map((t) => t.check.reveal), ...suspected.map((t) => t.check.suspicion)];
  emit(ctx, {
    type: 'scrutiny',
    by: 'self',
    subject: watch.site,
    perceived: found.length > 0 ? 'flawed' : suspected.length > 0 ? 'suspicious' : 'genuine',
    text: lines.length > 0 ? lines.join(' ') : QUIET_WATCH,
  });
}
