/**
 * @module core/run/pipeline
 * `endSlot`: the fixed end-of-slot order (docs/03 §3.3). Order matters and never
 * changes; rival actions resolve AFTER the player's, so the player can never
 * react within a slot to sabotage that happens in it.
 *
 *   0. record the activity that consumed the slot (stats, rest streaks)
 *   1. rivals act                         — M5 (docs/03 §5), nothing in M1
 *   2. pending sabotage lands             — M5
 *   3. if the next slot is Dawn: daily ticks (SetbackDef `natural_decay`
 *      cures, e.g. toxicity −5; merchant restock and quest timers arrive M5/M6)
 *   4. slot += 1                          (schedules M2/M5, Qiyu windows M7)
 *   5. world.slotKeys = []; emit day_began (on Dawn), then slot_advanced
 *   6. slot === ASSESSMENT_FIRST_SLOT → the Day 30 Assessment (M1 stub)
 */
import { advanceCalendar, nextSlot } from '../calendar/advance.ts';
import { moonPhaseOf } from '../calendar/time.ts';
import { ASSESSMENT_FIRST_SLOT } from '../constants.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyCure } from '../rules/setbacks.ts';
import type { RunSaveState, SlotActivity } from '../schema/index.ts';
import { runStubAssessment } from './assessmentStub.ts';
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
  const step = nextSlot(draft.calendar.slot);
  if (step.newDay) dawnTicks(draft, ctx);
  advanceCalendar(draft, step);
  if (step.newDay) {
    emit(ctx, { type: 'day_began', day: step.day, moon: moonPhaseOf(step.day), weather: weatherOn(draft, step.day) });
  }
  emit(ctx, { type: 'slot_advanced', from: step.from, to: step.to, day: step.day, timeSlot: step.timeSlot });
  if (step.to === ASSESSMENT_FIRST_SLOT) runStubAssessment(draft, ctx);
}
