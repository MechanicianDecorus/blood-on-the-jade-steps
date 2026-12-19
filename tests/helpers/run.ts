/**
 * Shared fixtures for core tests: one ContentDB, a fresh profile, default
 * creation choices and a deep-freeze helper (docs/01 §7.2: reducer inputs are
 * frozen in tests to catch mutation).
 */
import { createMeta } from '../../src/core/meta/profile';
import { createRun } from '../../src/core/run/createRun';
import { reduce } from '../../src/core/run/reduce';
import type { CreationChoices, GameCommand, RunSaveState } from '../../src/core/schema';
import { cloneJson } from '../../src/core/util/json';
import { buildContentDB } from '../../src/data';

export const content = buildContentDB();
export const meta = createMeta('profile.test');

export function choices(overrides: Partial<CreationChoices> = {}): CreationChoices {
  return {
    name: 'Lin Yue',
    origin: 'origin.fallen_apothecary',
    root: 'root.dual',
    rootElements: ['water', 'wood'],
    attributeSpend: { constitution: 2, agility: 2, spirit: 2, comprehension: 2, willpower: 2 },
    traits: [],
    carriedEchoes: [],
    heirloom: null,
    seed: 'jade-0001',
    ...overrides,
  };
}

export function newRun(overrides: Partial<CreationChoices> = {}): RunSaveState {
  const result = createRun(choices(overrides), meta, content);
  if (!result.ok) throw new Error(`createRun failed: ${result.errors.join('; ')}`);
  return result.run;
}

/** A mutable copy to arrange test state before freezing. */
export function draftOf(run: RunSaveState): RunSaveState {
  return cloneJson(run);
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

/** A frozen run, optionally arranged first. */
export function frozenRun(arrange?: (draft: RunSaveState) => void, overrides: Partial<CreationChoices> = {}): RunSaveState {
  const draft = draftOf(newRun(overrides));
  arrange?.(draft);
  return deepFreeze(draft);
}

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

/** Rest through the month until Day 30 dawns on the Assessment (or the run ends first). */
export function restToDay30(start: RunSaveState): RunSaveState {
  let run = start;
  while (!run.ended && !run.assessment) run = reduce(run, REST, content).run;
  return run;
}

/** Play Day 30 out: advance each phase, take the routine hold, wait out each duel. */
export function playAssessment(start: RunSaveState, cap = 2000): RunSaveState {
  let run = start;
  for (let i = 0; i < cap && !run.ended; i++) {
    const cmd: GameCommand = run.pending
      ? { type: 'auto_resolve_minigame' }
      : run.battle
        ? { type: 'battle', command: { kind: 'wait' } }
        : { type: 'advance_assessment' };
    const r = reduce(run, cmd, content);
    if (r.events.length === 1 && r.events[0]?.type === 'denied') throw new Error(`playAssessment: ${JSON.stringify(r.events[0])}`);
    run = r.run;
  }
  return run;
}

/** Rest to Day 30, then play the Assessment to the verdict. */
export function restToVerdict(start: RunSaveState): RunSaveState {
  return playAssessment(restToDay30(start));
}
