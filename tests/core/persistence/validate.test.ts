/**
 * Structural save guards (docs/01 §5): problems carry JSON paths; nothing throws.
 */
import { describe, expect, it } from 'vitest';
import { createMeta } from '../../../src/core';
import { validateMetaSave, validateRunSave } from '../../../src/core/persistence/validate';
import { newRun } from '../../helpers/run';

// Saves are edited as loose JSON here, on purpose.
type Json = Record<string, any>;

function corrupt(edit: (save: Json) => void): string[] {
  const save = JSON.parse(JSON.stringify(newRun())) as Json;
  edit(save);
  return validateRunSave(save);
}

describe('validateRunSave', () => {
  it('accepts a fresh run', () => {
    expect(validateRunSave(JSON.parse(JSON.stringify(newRun())))).toEqual([]);
  });

  it.each<[string, (s: Json) => void, string]>([
    ['missing root field', (s) => delete s.inventory, '$.inventory: expected an object, got undefined'],
    ['extra root field', (s) => (s.cheats = true), '$.cheats: unexpected key'],
    ['bad rng state', (s) => (s.rng.world = [0, 0, 0, 0]), '$.rng.world: not a valid RNG state'],
    ['missing rng stream', (s) => delete s.rng.combat, '$.rng.combat: missing'],
    ['slot out of range', (s) => (s.calendar.slot = 120), '$.calendar.slot: 120 is outside 0..119'],
    ['unknown weather', (s) => (s.calendar.weather[3] = 'snow'), '$.calendar.weather[3]: expected one of'],
    ['short forecast', (s) => s.calendar.weather.pop(), 'expected 30 days'],
    ['fractional hp', (s) => (s.character.hp = 1.5), '$.character.hp: expected an integer'],
    ['unknown meridian state', (s) => (s.character.meridians.liver = 'torn'), '$.character.meridians.liver'],
    ['relics tuple', (s) => s.character.loadout.relics.push(null), '$.character.loadout.relics: expected 2 entries'],
    ['bad instance id', (s) => (s.inventory.items[0].id = 'item.1'), '$.inventory.items[0].id: expected an ii.<n>'],
    ['zero quantity', (s) => (s.inventory.items[0].qty = 0), '$.inventory.items[0].qty: 0 is outside'],
    ['ledger line', (s) => s.merit.ledger.push({ slot: 0, delta: 'ten', reason: 'x', falsified: false }), '$.merit.ledger[0].delta'],
    ['standing range', (s) => (s.social.standing.stewardry = 500), '$.social.standing.stewardry: 500 is outside'],
    ['unknown pending kind', (s) => (s.pending = { kind: 'nap' }), '$.pending.kind: unknown variant "nap"'],
    ['unknown end kind', (s) => (s.ended = { kind: 'ascended', slot: 3, cause: '', assessment: null }), '$.ended.kind'],
    ['flag namespace', (s) => s.world.flags.push('note'), '$.world.flags[1]: expected an flag.* id'],
  ])('%s', (_label, edit, message) => {
    const problems = corrupt(edit);
    expect(problems.some((p) => p.includes(message)), problems.join('\n')).toBe(true);
  });

  it.each([undefined, null, 0, 'run', [], {}])('never throws on %j', (v) => {
    expect(() => validateRunSave(v)).not.toThrow();
    expect(validateRunSave(v).length).toBeGreaterThan(0);
  });
});

describe('validateMetaSave', () => {
  it('accepts a fresh profile and flags broken ones', () => {
    expect(validateMetaSave(createMeta('p'))).toEqual([]);
    expect(validateMetaSave({ ...createMeta('p'), karma: { virtuous: -1, ruthless: 0 } })).toEqual([
      '$.karma.virtuous: -1 is outside 0..9007199254740991',
    ]);
    const long = { ...createMeta('p'), history: Array.from({ length: 51 }, () => ({})) };
    expect(validateMetaSave(long).at(-1)).toBe('$.history: more than 50 entries');
  });
});
