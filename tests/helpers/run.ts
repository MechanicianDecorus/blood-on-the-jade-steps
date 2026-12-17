/**
 * Shared fixtures for core tests: one ContentDB, a fresh profile, default
 * creation choices and a deep-freeze helper (docs/01 §7.2: reducer inputs are
 * frozen in tests to catch mutation).
 */
import { createMeta } from '../../src/core/meta/profile';
import { createRun } from '../../src/core/run/createRun';
import type { CreationChoices, RunSaveState } from '../../src/core/schema';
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
