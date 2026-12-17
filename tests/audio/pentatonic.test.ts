import { describe, expect, it } from 'vitest';
import { PENTATONIC_MODES, SLOT_MODES, midiToHz, modeSteps, scaleMidi } from '../../src/audio/score/pentatonic';
import { TIME_SLOTS } from '../../src/core/schema';

describe('pentatonic modes (docs/02 §10.3)', () => {
  it('gong is the major pentatonic; yu is the minor pentatonic', () => {
    expect(modeSteps('gong')).toEqual([0, 2, 4, 7, 9]);
    expect(modeSteps('yu')).toEqual([0, 3, 5, 7, 10]);
    expect(modeSteps('shang')).toEqual([0, 2, 5, 7, 10]);
    expect(modeSteps('jue')).toEqual([0, 3, 5, 8, 10]);
    expect(modeSteps('zhi')).toEqual([0, 2, 5, 7, 9]);
  });

  it('every mode has five distinct ascending degrees starting on 0', () => {
    for (const mode of PENTATONIC_MODES) {
      const steps = modeSteps(mode);
      expect(steps[0]).toBe(0);
      expect(new Set(steps).size).toBe(5);
      expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    }
  });

  it('frequencies and scale spans', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(57)).toBeCloseTo(220, 10);
    expect(scaleMidi(60, 'gong', 1)).toEqual([60, 62, 64, 67, 69, 72]);
    expect(scaleMidi(57, 'yu', 2)).toHaveLength(11);
  });

  it('every time slot has a mode', () => {
    for (const slot of TIME_SLOTS) expect(PENTATONIC_MODES).toContain(SLOT_MODES[slot]);
  });
});
