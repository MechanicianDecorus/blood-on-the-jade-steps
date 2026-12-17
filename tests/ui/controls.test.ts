/**
 * Free-roam input rules (docs/03 §3.1, docs/08 M2): key → direction and what
 * `E` examines (the faced tile first, else the nearest within reach).
 */
import { describe, expect, it } from 'vitest';
import { BAMBOO_DORMITORIES } from '../../src/data/zones';
import { examineTarget, isExamineKey, keyDirection } from '../../src/ui/controls';

describe('keyDirection', () => {
  it('maps WASD and the arrows onto grid directions, case-insensitively', () => {
    expect(['w', 'W', 'ArrowUp'].map(keyDirection)).toEqual(['n', 'n', 'n']);
    expect(['d', 'ArrowRight'].map(keyDirection)).toEqual(['e', 'e']);
    expect(['s', 'ArrowDown'].map(keyDirection)).toEqual(['s', 's']);
    expect(['a', 'ArrowLeft'].map(keyDirection)).toEqual(['w', 'w']);
    expect(['q', 'Enter', ' '].map(keyDirection)).toEqual([null, null, null]);
  });

  it('E and Space examine', () => {
    expect(['e', 'E', ' '].map(isExamineKey)).toEqual([true, true, true]);
    expect(['Enter', 'x'].map(isExamineKey)).toEqual([false, false]);
  });
});

describe('examineTarget (Bamboo Dormitories)', () => {
  it('prefers the faced tile', () => {
    // From (4,5) the mat (4,4) is north and the bedroll (3,6) south-west: facing decides.
    expect(examineTarget(BAMBOO_DORMITORIES, { x: 4, y: 5 }, 'n')).toBe('obj.dorm_meditation_mat');
  });

  it('falls back to the nearest within reach, in listing order on ties', () => {
    expect(examineTarget(BAMBOO_DORMITORIES, { x: 5, y: 5 }, 's')).toBe('obj.dorm_meditation_mat');
    expect(examineTarget(BAMBOO_DORMITORIES, { x: 4, y: 5 }, 'e')).toBe('obj.dorm_meditation_mat');
    expect(examineTarget(BAMBOO_DORMITORIES, { x: 4, y: 6 }, 'e')).toBe('obj.dorm_bedroll');
  });

  it('finds nothing out of reach', () => {
    expect(examineTarget(BAMBOO_DORMITORIES, { x: 20, y: 12 }, 'n')).toBeNull();
  });
});
