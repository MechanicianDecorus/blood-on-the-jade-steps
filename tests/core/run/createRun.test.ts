/**
 * createRun + validateCreation (docs/06 §2, §8.3; docs/03 §2). Inputs are frozen;
 * creation is deterministic; Samsara grants options and knowledge, never stats.
 */
import { describe, expect, it } from 'vitest';
import { createMeta } from '../../../src/core/meta/profile';
import { createRun } from '../../../src/core/run/createRun';
import { validateCreation } from '../../../src/core/character/creation';
import type { CreationChoices, ReincarnationMetaState, RunSaveState } from '../../../src/core/schema';
import { jsonEqual } from '../../../src/core/util/json';
import { choices, content, deepFreeze, meta } from '../../helpers/run';

function ok(c: CreationChoices, m: ReincarnationMetaState = meta): RunSaveState {
  const r = createRun(deepFreeze(c), deepFreeze(m), content);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.run;
}

function errorsOf(overrides: Partial<CreationChoices>, m: ReincarnationMetaState = meta): readonly string[] {
  const r = createRun(choices(overrides), m, content);
  return r.ok ? [] : r.errors;
}

function metaWith(patch: Partial<ReincarnationMetaState>): ReincarnationMetaState {
  return { ...createMeta('profile.test'), ...patch };
}

describe('createRun: the default disciple', () => {
  const run = ok(choices());

  it('starts at Day 1 Dawn with a 30-day forecast', () => {
    expect(run.calendar.slot).toBe(0);
    expect(run.calendar.weather).toHaveLength(30);
    expect(run.calendar.weather[0]).toBe('clear');
    expect(run.calendar.weather[29]).toBe('clear');
    expect(run.ended).toBeNull();
    expect(run.pending).toBeNull();
  });

  it('applies point-buy and origin bonuses', () => {
    expect(run.character.attributes).toEqual({
      constitution: 10,
      agility: 10,
      spirit: 12,
      comprehension: 11,
      willpower: 10,
    });
    expect(run.character.skills.alchemy).toBe(25);
    expect(run.character.skills.social_perception).toBe(5);
    expect(run.inventory.spiritStones).toBe(25);
    expect(run.social.standing.pill_pavilion).toBe(-20);
    expect(run.social.attitude['npc.pill_master_ouyang']).toBe(-25);
    expect(run.world.flags).toContain('flag.origin_apothecary');
    expect(run.world.knowledge).toEqual(['know.cinnabar_sheen']);
  });

  it('grants starting gear through the effect path and equips the first weapon', () => {
    const defs = run.inventory.items.map((i) => [i.def, i.qty]);
    expect(defs).toEqual([
      ['item.wpn_rusted_dagger', 1],
      ['item.herb_dewdrop_grass', 3],
      ['item.herb_jade_lotus', 1],
      ['item.manual_outer_sect_sword', 1],
    ]);
    expect(run.inventory.items.map((i) => i.id)).toEqual(['ii.1', 'ii.2', 'ii.3', 'ii.4']);
    expect(run.character.loadout.weapon).toBe('ii.1');
    expect(Object.keys(run.character.manuals)).toEqual(['manual.outer_sect_sword']);
    expect(run.character.hp).toBeGreaterThan(0);
    expect(run.character.qi).toBeGreaterThan(0);
  });

  it('is deterministic and seed-sensitive', () => {
    expect(jsonEqual(ok(choices()), run)).toBe(true);
    const other = ok(choices({ seed: 'jade-0002' }));
    expect(other.rng).not.toEqual(run.rng);
    expect(other.runId).not.toBe(run.runId);
  });

  it('the beggar starts with the nameless fragment learned', () => {
    const beggar = ok(choices({ origin: 'origin.desperate_beggar' }));
    expect(Object.keys(beggar.character.manuals).sort()).toEqual(['manual.nameless_fragment', 'manual.outer_sect_sword']);
    expect(beggar.character.loadout.weapon).toBeNull();
    expect(beggar.inventory.spiritStones).toBe(5);
  });
});

describe('validateCreation', () => {
  const cases: [string, Partial<CreationChoices>, string][] = [
    ['empty name', { name: '   ' }, 'name must be'],
    ['long name', { name: 'x'.repeat(25) }, 'name must be'],
    ['empty seed', { seed: '' }, 'seed must be'],
    ['unknown origin', { origin: 'origin.nope' as never }, 'unknown origin'],
    ['unknown root', { root: 'root.nope' as never }, 'unknown spirit root'],
    ['too few picks', { rootElements: ['water'] }, 'needs 2 element pick'],
    ['duplicate picks', { rootElements: ['water', 'water'] }, 'must be distinct'],
    ['non-base pick', { rootElements: ['water', 'lightning' as never] }, 'must be base elements'],
    ['overspend', { attributeSpend: { constitution: 6, agility: 5 } }, 'exceeds 10 points'],
    ['creation cap', { attributeSpend: { spirit: 7 } }, 'exceeds the creation cap 14'],
    ['negative spend', { attributeSpend: { spirit: -1 } }, 'non-negative integer'],
    ['fractional spend', { attributeSpend: { spirit: 1.5 } }, 'non-negative integer'],
    ['unknown attribute', { attributeSpend: { luck: 2 } as never }, 'unknown attribute luck'],
    ['duplicate traits', { traits: ['trait.keen_nose', 'trait.keen_nose'] }, 'traits must be distinct'],
    ['trait points', { traits: ['trait.keen_nose', 'trait.iron_stomach'] }, 'traits cost 4'],
    ['unknown trait', { traits: ['trait.nope' as never] }, 'unknown trait'],
    ['exclusive traits', { traits: ['trait.gullible', 'trait.ledger_eye' as never] }, 'excludes trait.ledger_eye'],
    ['locked origin root', { root: 'root.variant_lightning', rootElements: [] }, 'root root.variant_lightning is locked'],
    ['locked echo root', { root: 'root.variant_venom', rootElements: [] }, 'is locked'],
    ['unearned echo', { carriedEchoes: ['echo.cinnabar_memory'] }, 'has not been earned'],
    ['unearned heirloom', { heirloom: 'item.wpn_rusted_dagger' }, 'has not been earned'],
    ['unknown heirloom', { heirloom: 'item.nope' as never }, 'unknown heirloom'],
  ];
  it.each(cases)('rejects %s', (_label, overrides, message) => {
    const errors = errorsOf(overrides);
    expect(errors.some((e) => e.includes(message)), errors.join(' | ')).toBe(true);
  });

  it('accepts a flaw that refunds points', () => {
    expect(errorsOf({ traits: ['trait.gullible', 'trait.keen_nose', 'trait.iron_stomach'] })).toEqual([]);
  });

  it('accepts exactly ten points and the creation cap', () => {
    expect(errorsOf({ attributeSpend: { spirit: 6, willpower: 4 } })).toEqual([]);
  });

  it('unlocks roots by echo or by the meta unlock list', () => {
    const venom: Partial<CreationChoices> = { root: 'root.variant_venom', rootElements: [] };
    expect(errorsOf(venom, metaWith({ echoes: ['echo.toxic_communion'] }))).toEqual([]);
    expect(errorsOf(venom, metaWith({ unlockedRoots: ['root.variant_venom'] }))).toEqual([]);
  });

  it('carries at most three distinct memory echoes', () => {
    const m = metaWith({ echoes: ['echo.cinnabar_memory', 'echo.toxic_communion'] });
    expect(errorsOf({ carriedEchoes: ['echo.toxic_communion'] }, m).join()).toContain('not a memory echo');
    expect(errorsOf({ carriedEchoes: ['echo.cinnabar_memory', 'echo.cinnabar_memory'] }, m).join()).toContain(
      'must be distinct',
    );
    const four = ['echo.a', 'echo.b', 'echo.c', 'echo.d'] as never[];
    expect(errorsOf({ carriedEchoes: four }, m).join()).toContain('at most 3 echoes');
  });

  it('never throws on garbage choices', () => {
    const garbage = { name: 7, origin: null, root: 3, rootElements: 'x', attributeSpend: null, traits: 'y', carriedEchoes: {}, heirloom: null, seed: 4 };
    expect(() => validateCreation(garbage as never, meta, content)).not.toThrow();
    expect(validateCreation(garbage as never, meta, content).length).toBeGreaterThan(0);
  });
});

describe('Samsara grants knowledge, never stats (docs/06 §8.3)', () => {
  const veteran = metaWith({
    totalRuns: 0,
    echoes: ['echo.cinnabar_memory', 'echo.toxic_communion'],
    heirlooms: ['item.wpn_rusted_dagger'],
    karma: { virtuous: 999, ruthless: 999 },
    knowledge: ['know.cinnabar_sheen'],
  });

  it('a carried memory echo adds knowledge and burden only', () => {
    const plain = ok(choices({ origin: 'origin.desperate_beggar' }));
    const carried = ok(choices({ origin: 'origin.desperate_beggar', carriedEchoes: ['echo.cinnabar_memory'] }), veteran);
    expect(carried.world.knowledge).toEqual(['know.cinnabar_sheen']);
    expect(plain.world.knowledge).toEqual([]);
    expect(carried.carriedEchoes).toEqual(['echo.cinnabar_memory']);
    // Burden 1 is free.
    expect(carried.character.afflictions.heartDemon).toBe(0);
    expect(carried.character.attributes).toEqual(plain.character.attributes);
    expect(carried.character.skills).toEqual(plain.character.skills);
    expect(carried.inventory).toEqual(plain.inventory);
    expect(carried.social).toEqual(plain.social);
  });

  it('a rich profile changes nothing a fresh profile would not have', () => {
    const fresh = ok(choices());
    const rich = ok(choices(), veteran);
    const { runId: _a, ...freshRest } = fresh;
    const { runId: _b, ...richRest } = rich;
    expect(jsonEqual(freshRest, richRest)).toBe(true);
  });

  it('knowledge from an echo is not duplicated', () => {
    const run = ok(choices({ carriedEchoes: ['echo.cinnabar_memory'] }), veteran);
    expect(run.world.knowledge).toEqual(['know.cinnabar_sheen']);
  });

  it('an earned heirloom arrives with origin provenance', () => {
    const run = ok(choices({ heirloom: 'item.wpn_rusted_dagger' }), veteran);
    const daggers = run.inventory.items.filter((i) => i.def === 'item.wpn_rusted_dagger');
    expect(daggers).toHaveLength(2);
    expect(daggers.every((d) => d.provenance.source === 'origin')).toBe(true);
  });
});
