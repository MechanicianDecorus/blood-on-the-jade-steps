/**
 * The M2 cue table (docs/02 §10.2–10.3): every slot change rings the bowl at
 * the slot's pitch and answers in the new slot's mode; examines pluck; phrases
 * stay in the mode, end on a cadence note, and replay identically per seed.
 */
import { describe, expect, it } from 'vitest';
import { SLOT_GONG_MIDI, ambientPhrase, cuesFor, phrase, presentationRng, slotScale } from '../../src/audio/score/cues';
import { TIME_SLOTS } from '../../src/core/schema';

describe('audio cues', () => {
  it('slot_advanced rings the bowl, dawn highest, then a phrase in the new mode', () => {
    for (const slot of TIME_SLOTS) {
      const cues = cuesFor({ type: 'slot_advanced', from: 0, to: 1, day: 1, timeSlot: slot }, 'dawn', presentationRng(1));
      expect(cues[0]).toMatchObject({ patch: 'bowl', midi: SLOT_GONG_MIDI[slot], delay: 0 });
      const scale = new Set(slotScale(slot));
      for (const c of cues.slice(1)) expect(scale.has(c.midi)).toBe(true);
    }
    expect(Math.max(...Object.values(SLOT_GONG_MIDI))).toBe(SLOT_GONG_MIDI.dawn);
  });

  it('examining plucks; a slot-costing spot bends', () => {
    const base = { type: 'examined', target: 'obj.x', name: 'X', kind: 'activity', text: '', available: true } as const;
    const costly = cuesFor({ ...base, consumesSlot: true }, 'night', presentationRng(2));
    expect(costly).toEqual([expect.objectContaining({ patch: 'guzheng', bend: 2 })]);
    const free = cuesFor({ ...base, kind: 'examine', consumesSlot: false }, 'night', presentationRng(2));
    expect(free).toHaveLength(1);
    expect(free[0]?.bend ?? 0).toBe(0);
    expect(cuesFor({ type: 'moved', zone: 'zone.x', tile: { x: 0, y: 0 }, facing: 's' }, 'dawn', presentationRng(1))).toEqual([]);
  });

  it('phrases stay in the mode, end on a cadence and replay per seed', () => {
    for (const slot of TIME_SLOTS) {
      const scale = slotScale(slot);
      const a = phrase(slot, 6, presentationRng(42));
      expect(phrase(slot, 6, presentationRng(42))).toEqual(a);
      for (const c of a) expect(scale).toContain(c.midi);
      const last = a[a.length - 1]?.midi;
      expect([scale[5], scale[8], scale[10]]).toContain(last);
      for (let i = 1; i < a.length; i++) expect(a[i]!.delay).toBeGreaterThan(a[i - 1]!.delay);
    }
  });

  it('ambience is sparse', () => {
    const rand = presentationRng(9);
    for (let i = 0; i < 50; i++) {
      const { cues, rest } = ambientPhrase('afternoon', rand);
      expect(cues.length).toBeGreaterThanOrEqual(1);
      expect(cues.length).toBeLessThanOrEqual(3);
      expect(rest).toBeGreaterThanOrEqual(6);
      expect(rest).toBeLessThan(12);
    }
  });
});
