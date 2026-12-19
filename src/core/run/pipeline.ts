/**
 * @module core/run/pipeline
 * `endSlot`: the fixed end-of-slot order (docs/03 §3.3). Order matters and never
 * changes; rival actions resolve AFTER the player's, so the player can never
 * react within a slot to sabotage that happens in it.
 *
 *   0. record the activity that consumed the slot (stats, rest streaks)
 *   1. rivals act (core/rivals/simulate.ts, docs/03 §5) on the 'rivals' stream;
 *      covert acts lay their traces
 *   2. covert acts land (core/rivals/sabotage.ts): the sect may catch the
 *      actor, else the effect applies; a stakeout kept this slot then watches
 *   3. if the next slot is Dawn: daily ticks (SetbackDef `natural_decay`
 *      cures, e.g. toxicity −5)
 *   4. slot += 1; lapsed sabotage and bribes drop; on a new day the markets
 *      that are due restock (core/world/merchants.ts); schedules resolve
 *      into `world.present` (core/world/schedules.ts; Qiyu windows M7)
 *   5. world.slotKeys = []; emit day_began (on Dawn), then slot_advanced
 *   6. quests: on a new day, open quests past their deadline fail; then every
 *      open quest follows its `next[]` (core/narrative/quests.ts)
 *   7. slot === ASSESSMENT_FIRST_SLOT → the Day 30 Assessment opens
 *      (core/narrative/assessment.ts)
 */
import { advanceCalendar, nextSlot } from '../calendar/advance.ts';
import { moonPhaseOf } from '../calendar/time.ts';
import { ASSESSMENT_FIRST_SLOT } from '../constants.ts';
import { beginAssessment } from '../narrative/assessment.ts';
import { advanceQuests, resolveDeadlines } from '../narrative/quests.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyCure } from '../rules/setbacks.ts';
import type { RunSaveState, SlotActivity } from '../schema/index.ts';
import { pruneSabotage } from '../rivals/pendingSabotage.ts';
import { landAct } from '../rivals/sabotage.ts';
import { rivalsAct } from '../rivals/simulate.ts';
import { resolveStakeout } from '../rivals/stakeout.ts';
import { restockMerchants } from '../world/merchants.ts';
import { resolveSchedules } from '../world/schedules.ts';
import { weatherOn } from './selectors.ts';

export function recordActivity(draft: RunSaveState, activity: SlotActivity | null): void {
  const s = draft.stats;
  if (activity === null) {
    s.lastActivity = null;
    s.activityStreak = 0;
    return;
  }
  s.slotsByActivity[activity] += 1;
  s.activityStreak = s.lastActivity === activity ? s.activityStreak + 1 : 1;
  s.lastActivity = activity;
}

/** Step 3: once per day, before the Dawn slot begins. */
export function dawnTicks(draft: RunSaveState, ctx: EffectContext): void {
  for (const def of ctx.content.setbacks.all) {
    for (const cure of def.cures) if (cure.kind === 'natural_decay') applyCure(draft, ctx, def.id, cure.perDay);
  }
}

/**
 * Close the current slot. `activity` is what consumed it (null when content
 * ended it through a `consume_slot` effect). No-op once the run has ended.
 */
export function endSlot(draft: RunSaveState, ctx: EffectContext, activity: SlotActivity | null): void {
  if (draft.ended) return;
  recordActivity(draft, activity);
  const acts = rivalsAct(draft, ctx);
  for (const act of acts) landAct(draft, ctx, act);
  resolveStakeout(draft, ctx);
  const step = nextSlot(draft.calendar.slot);
  if (step.newDay) dawnTicks(draft, ctx);
  advanceCalendar(draft, step);
  pruneSabotage(draft);
  draft.world.bribes = draft.world.bribes.filter((b) => draft.calendar.slot < b.until);
  if (step.newDay) restockMerchants(draft, ctx.content);
  resolveSchedules(draft, ctx.content);
  if (step.newDay) {
    emit(ctx, { type: 'day_began', day: step.day, moon: moonPhaseOf(step.day), weather: weatherOn(draft, step.day) });
  }
  emit(ctx, { type: 'slot_advanced', from: step.from, to: step.to, day: step.day, timeSlot: step.timeSlot });
  if (step.newDay) resolveDeadlines(draft, ctx);
  advanceQuests(draft, ctx);
  if (step.to === ASSESSMENT_FIRST_SLOT) beginAssessment(draft, ctx);
}
