/**
 * @module core/calendar/time
 * Pure slot/day/moon arithmetic for the 30-day lunar loop (docs/03 §1).
 */
import {
  ASSESSMENT_DAY,
  ASSESSMENT_FIRST_SLOT,
  CAMPAIGN_DAYS,
  PLAYABLE_SLOTS,
  SLOTS_PER_DAY,
  TOTAL_SLOTS,
} from '../constants.ts';
import {
  TIME_SLOTS,
  type Day,
  type MoonPhase,
  type SlotIndex,
  type TimeSlot,
} from '../schema/primitives.ts';

function assertSlot(slot: SlotIndex): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_SLOTS) {
    throw new RangeError(`slot index ${slot} outside 0..${TOTAL_SLOTS - 1}`);
  }
}

function assertDay(day: Day): void {
  if (!Number.isInteger(day) || day < 1 || day > CAMPAIGN_DAYS) {
    throw new RangeError(`day ${day} outside 1..${CAMPAIGN_DAYS}`);
  }
}

export function slotIndexOf(day: Day, timeSlot: TimeSlot): SlotIndex {
  assertDay(day);
  return (day - 1) * SLOTS_PER_DAY + TIME_SLOTS.indexOf(timeSlot);
}

export function dayOf(slot: SlotIndex): Day {
  assertSlot(slot);
  return Math.floor(slot / SLOTS_PER_DAY) + 1;
}

export function timeSlotOf(slot: SlotIndex): TimeSlot {
  assertSlot(slot);
  return TIME_SLOTS[slot % SLOTS_PER_DAY] as TimeSlot;
}

/**
 * Day 1 opens on the new moon; Day 15 is full; Day 30 (Assessment) is the
 * dark new moon again. See docs/03 §1.2.
 */
export function moonPhaseOf(day: Day): MoonPhase {
  assertDay(day);
  if (day === 1 || day === 30) return 'new';
  if (day <= 7) return 'waxing_crescent';
  if (day === 8) return 'first_quarter';
  if (day <= 14) return 'waxing_gibbous';
  if (day === 15) return 'full';
  if (day <= 21) return 'waning_gibbous';
  if (day === 22) return 'last_quarter';
  return 'waning_crescent';
}

/** True for slots the player may commit an activity in (Days 1–29). */
export function isPlayableSlot(slot: SlotIndex): boolean {
  assertSlot(slot);
  return slot < PLAYABLE_SLOTS;
}

export function isAssessmentDay(day: Day): boolean {
  assertDay(day);
  return day === ASSESSMENT_DAY;
}

/** Committable slots left before the Assessment, counting the current one. */
export function slotsUntilAssessment(slot: SlotIndex): number {
  assertSlot(slot);
  return Math.max(0, ASSESSMENT_FIRST_SLOT - slot);
}

const SLOT_LABELS: Readonly<Record<TimeSlot, string>> = {
  dawn: 'Dawn',
  morning: 'Morning',
  afternoon: 'Afternoon',
  night: 'Night',
};

/** "Day 3 · Afternoon" */
export function describeSlot(slot: SlotIndex): string {
  return `Day ${dayOf(slot)} · ${SLOT_LABELS[timeSlotOf(slot)]}`;
}
