import { describe, expect, it } from 'vitest';
import {
  ASSESSMENT_FIRST_SLOT,
  CAMPAIGN_DAYS,
  PLAYABLE_SLOTS,
  SLOTS_PER_DAY,
  TOTAL_SLOTS,
  dayOf,
  describeSlot,
  isAssessmentDay,
  isPlayableSlot,
  moonPhaseOf,
  slotIndexOf,
  slotsUntilAssessment,
  timeSlotOf,
} from '../../src/core';
import { TIME_SLOTS } from '../../src/core/schema';

describe('campaign constants (docs/03 §1)', () => {
  it('30 days × 4 slots = 120; Days 1–29 are playable (116 slots)', () => {
    expect(CAMPAIGN_DAYS).toBe(30);
    expect(SLOTS_PER_DAY).toBe(4);
    expect(TOTAL_SLOTS).toBe(120);
    expect(PLAYABLE_SLOTS).toBe(116);
    expect(ASSESSMENT_FIRST_SLOT).toBe(116);
  });
});

describe('slot arithmetic', () => {
  it('round-trips every slot', () => {
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      expect(slotIndexOf(dayOf(i), timeSlotOf(i))).toBe(i);
    }
  });

  it('maps edges correctly', () => {
    expect(slotIndexOf(1, 'dawn')).toBe(0);
    expect(slotIndexOf(1, 'night')).toBe(3);
    expect(slotIndexOf(30, 'dawn')).toBe(116);
    expect(slotIndexOf(30, 'night')).toBe(119);
    expect(timeSlotOf(6)).toBe('afternoon');
    expect(describeSlot(6)).toBe('Day 2 · Afternoon');
  });

  it('time slots cycle in order', () => {
    expect(Array.from({ length: 8 }, (_, i) => timeSlotOf(i))).toEqual([...TIME_SLOTS, ...TIME_SLOTS]);
  });

  it('rejects out-of-range input', () => {
    expect(() => dayOf(-1)).toThrow(RangeError);
    expect(() => dayOf(120)).toThrow(RangeError);
    expect(() => slotIndexOf(0, 'dawn')).toThrow(RangeError);
    expect(() => slotIndexOf(31, 'dawn')).toThrow(RangeError);
    expect(() => timeSlotOf(1.5)).toThrow(RangeError);
  });

  it('playability and countdown', () => {
    expect(isPlayableSlot(115)).toBe(true);
    expect(isPlayableSlot(116)).toBe(false);
    expect(isAssessmentDay(30)).toBe(true);
    expect(isAssessmentDay(29)).toBe(false);
    expect(slotsUntilAssessment(0)).toBe(116);
    expect(slotsUntilAssessment(115)).toBe(1);
    expect(slotsUntilAssessment(119)).toBe(0);
  });
});

describe('lunar phases (docs/03 §1.2)', () => {
  it('new on Days 1 and 30, full on Day 15, quarters on 8 and 22', () => {
    expect(moonPhaseOf(1)).toBe('new');
    expect(moonPhaseOf(8)).toBe('first_quarter');
    expect(moonPhaseOf(15)).toBe('full');
    expect(moonPhaseOf(22)).toBe('last_quarter');
    expect(moonPhaseOf(30)).toBe('new');
  });

  it('the Qiyu window days 14–16 are gibbous-full-gibbous', () => {
    expect([14, 15, 16].map(moonPhaseOf)).toEqual(['waxing_gibbous', 'full', 'waning_gibbous']);
  });

  it('exactly one full-moon day per cycle', () => {
    const phases = Array.from({ length: CAMPAIGN_DAYS }, (_, i) => moonPhaseOf(i + 1));
    expect(phases.filter((p) => p === 'full')).toHaveLength(1);
  });
});
