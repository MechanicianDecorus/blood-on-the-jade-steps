/**
 * @module core/calendar/advance
 * Moving the calendar one slot (docs/03 §3.3 steps 4–5): slot += 1 and the
 * per-slot dedupe keys are cleared. Ordering with rivals, Dawn ticks and the
 * Assessment lives in core/run/pipeline.ts.
 */
import { TOTAL_SLOTS } from '../constants.ts';
import { invariant } from '../assert.ts';
import type { Day, RunSaveState, SlotIndex, TimeSlot } from '../schema/index.ts';
import { dayOf, timeSlotOf } from './time.ts';

export interface SlotStep {
  readonly from: SlotIndex;
  readonly to: SlotIndex;
  readonly day: Day;
  readonly timeSlot: TimeSlot;
  /** True when `to` is a Dawn: the Dawn ticks run before the slot advances. */
  readonly newDay: boolean;
}

export function nextSlot(from: SlotIndex): SlotStep {
  const to = from + 1;
  invariant(to < TOTAL_SLOTS, `cannot advance past slot ${TOTAL_SLOTS - 1}`);
  const timeSlot = timeSlotOf(to);
  return { from, to, day: dayOf(to), timeSlot, newDay: timeSlot === 'dawn' };
}

export function advanceCalendar(draft: RunSaveState, step: SlotStep): void {
  draft.calendar.slot = step.to;
  draft.world.slotKeys = [];
}
