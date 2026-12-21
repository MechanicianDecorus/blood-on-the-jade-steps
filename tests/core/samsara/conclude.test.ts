/**
 * Samsara bookkeeping (docs/06 §8.2–§8.5, docs/08 M7 gate): the burden formula,
 * the carry cap of three, heirloom rules, what a carried memory copies into a
 * run, and `concludeRun`: the merge, idempotence, the epitaph and the history
 * cap of fifty.
 */
import { describe, expect, it } from 'vitest';
import { slotIndexOf } from '../../../src/core/calendar/time';
import { validateCreation } from '../../../src/core/character/creation';
import { ECHO_CARRY_SLOTS, META_HISTORY_CAP } from '../../../src/core/constants';
import { createMeta } from '../../../src/core/meta/profile';
import { openSession } from '../../../src/core/minigames/session';
import { playerSteps, rememberedSteps } from '../../../src/core/narrative/assessmentHooks';
import { applyEffects } from '../../../src/core/rules/effects';
import { createRun } from '../../../src/core/run/createRun';
import { reduce } from '../../../src/core/run/reduce';
import { concludeRun } from '../../../src/core/samsara/conclude';
import { epitaph, numberWords } from '../../../src/core/samsara/epitaph';
import type { EchoId, ReincarnationMetaState, RunSaveState } from '../../../src/core/schema';
import { choices, content, frozenRun, newRun } from '../../helpers/run';
import { everything, veteranMeta } from '../../helpers/samsara';

const MEMORIES = ['echo.cinnabar_memory', 'echo.azure_errata', 'echo.moon_inheritor', 'echo.ambush_scars', 'echo.steps_remembered'] as const;
const carrying = (meta: ReincarnationMetaState, carried: readonly EchoId[]) => {
  const r = createRun(choices({ carriedEchoes: carried }), meta, content);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.run;
};
const ended = (arrange: (d: RunSaveState) => void = () => {}, seed = 'jade-0001') =>
  frozenRun(
    (d) => {
      d.ended = { kind: 'abandoned', slot: 9, cause: 'test', assessment: null };
      arrange(d);
    },
    { seed },
  );

describe('burden: starting Heart Demon += max(0, Σburden − 1)', () => {
  const veteran = veteranMeta();
  it.each([
    [[], 0],
    [['echo.cinnabar_memory'], 0],
    [['echo.cinnabar_memory', 'echo.azure_errata'], 1],
    [['echo.moon_inheritor'], 1],
    [['echo.moon_inheritor', 'echo.ambush_scars'], 2],
    [['echo.moon_inheritor', 'echo.cinnabar_memory', 'echo.azure_errata'], 3],
  ] as const)('carrying %j starts at %i', (carried, heartDemon) => {
    expect(carrying(veteran, carried).character.afflictions.heartDemon).toBe(heartDemon);
  });
});

describe('the carry cap and what may be carried', () => {
  const veteran = veteranMeta();
  const problems = (overrides: Parameters<typeof choices>[0], meta = veteran) => validateCreation(choices(overrides), meta, content);

  it('at most three, distinct, earned memory echoes', () => {
    expect(ECHO_CARRY_SLOTS).toBe(3);
    expect(problems({ carriedEchoes: MEMORIES.slice(0, 3) })).toEqual([]);
    expect(problems({ carriedEchoes: MEMORIES.slice(0, 4) })).toContain('at most 3 echoes can be carried');
    expect(problems({ carriedEchoes: ['echo.azure_errata', 'echo.azure_errata'] })).toContain('carried echoes must be distinct');
    expect(problems({ carriedEchoes: ['echo.rats_friend'] })).toContain('echo.rats_friend is not a memory echo');
    expect(problems({ carriedEchoes: ['echo.azure_errata'] }, createMeta('blank'))).toContain('echo.azure_errata has not been earned');
  });

  it('one earned heirloom, at most Low-Spirit', () => {
    expect(problems({ heirloom: 'item.heirloom_lucky_copper' })).toEqual([]);
    expect(problems({ heirloom: 'item.heirloom_practice_blade' })).toEqual([]);
    expect(problems({ heirloom: 'item.heirloom_lucky_copper' }, createMeta('blank'))).toContain('heirloom item.heirloom_lucky_copper has not been earned');
    const greedy = { ...veteran, heirlooms: [...veteran.heirlooms, 'item.relic_moon_drinking_scabbard' as const] };
    expect(problems({ heirloom: 'item.relic_moon_drinking_scabbard' }, greedy)).toContain('heirloom item.relic_moon_drinking_scabbard is above Low-Spirit');
  });

  it('the heirloom arrives in the pack and is worn; the copper lends a chance to flee, not a stat', () => {
    const r = createRun(choices({ heirloom: 'item.heirloom_lucky_copper' }), veteran, content);
    if (!r.ok) throw new Error(r.errors.join('; '));
    const copper = r.run.inventory.items.find((i) => i.def === 'item.heirloom_lucky_copper');
    expect(copper).toBeDefined();
    expect(r.run.character.loadout.relics).toContain(copper!.id);
  });
});

describe('what a carried memory copies in', () => {
  const veteran = veteranMeta();
  it('knowledge: Cinnabar Sheen, the Azure inversion, the ambush tells, the remembered climb', () => {
    const run = carrying(veteran, ['echo.cinnabar_memory', 'echo.azure_errata', 'echo.ambush_scars']);
    expect(run.world.knowledge).toEqual(expect.arrayContaining(['know.cinnabar_sheen', 'know.azure_cloud_inversion', 'know.ambush_scars']));
    // The Fallen Apothecary already knows the sheen; the ambush tells come only from memory.
    expect(carrying(veteran, []).world.knowledge).not.toContain('know.ambush_scars');
  });

  it('Azure Errata prefills six cells of an Azure Cloud reading', () => {
    const give = (run: RunSaveState) =>
      applyEffects(run, [{ kind: 'give_item', item: 'item.manual_azure_cloud', qty: 1, source: 'black_market' }], content).run;
    const study = (run: RunSaveState) => {
      const copy = [...run.inventory.items].reverse().find((i) => i.def === 'item.manual_azure_cloud')!;
      const started = reduce(run, { type: 'commit_activity', params: { activity: 'study_scripture', manual: 'manual.azure_cloud_breathing', copy: copy.id } }, content).run;
      const s = openSession(started, content);
      if (typeof s === 'string') throw new Error(s);
      return s;
    };
    const remembered = (run: RunSaveState) => (study(give(run)).state as { origin: readonly (string | null)[] }).origin.filter((o) => o === 'memory').length;
    expect(remembered(carrying(veteran, ['echo.azure_errata']))).toBe(6);
    expect(remembered(carrying(veteran, []))).toBe(0);
  });

  it('Moon Inheritor remembers all five Drowned Moon clues from Day 1', () => {
    const run = carrying(veteran, ['echo.moon_inheritor']);
    expect([...run.world.clues].sort()).toEqual([...content.qiyu.get('qiyu.drowned_moon').clues].sort());
    expect(run.world.clues).toHaveLength(5);
  });

  it('Steps Remembered holds five more steps at the Jade Steps', () => {
    const plain = carrying(veteran, []);
    const remembered = carrying(veteran, ['echo.steps_remembered']);
    expect(rememberedSteps(plain, content)).toBe(0);
    expect(rememberedSteps(remembered, content)).toBe(5);
    expect(playerSteps(remembered, content, 'C')).toBe(playerSteps(plain, content, 'C') + 5);
  });
});

describe('concludeRun', () => {
  it('refuses a life that has not ended', () => {
    expect(concludeRun(newRun(), createMeta('p'), content)).toEqual({ ok: false, reason: 'the life has not ended' });
  });

  it('merges echoes and their unlocks, memorable clues, solved cells and karma', () => {
    const life = ended((d) => {
      d.world.qiyu['qiyu.drowned_moon'] = 'triggered';
      d.world.clues.push('clue.yue_ballad', 'clue.silver_scale');
      d.character.fateTags.push('fate.whistleblower', 'fate.merciful', 'fate.ruthless', 'fate.oathbreaker');
      d.character.manuals['manual.outer_sect_sword'] = { mastery: 10, corrupted: false, solvedCells: [4, 1] };
    });
    const before = createMeta('p');
    before.scriptureFragments['manual.outer_sect_sword'] = [1, 7];
    const c = concludeRun(life, before, content);
    if (!c.ok) throw new Error(c.reason);
    expect(c.earned).toEqual(['echo.drowned_moon_glimpse', 'echo.ledger_sight', 'echo.cold_eyes']);
    expect(c.fresh).toEqual(c.earned);
    expect(c.meta).toMatchObject({
      totalRuns: 1,
      echoes: ['echo.drowned_moon_glimpse', 'echo.ledger_sight', 'echo.cold_eyes'],
      unlockedRoots: ['root.variant_ice'],
      unlockedTraits: ['trait.ledger_eye', 'trait.cold_eyes'],
      unlockedOrigins: [],
      heirlooms: [],
      cluesRemembered: ['clue.yue_ballad', 'clue.silver_scale'],
      scriptureFragments: { 'manual.outer_sect_sword': [1, 4, 7] },
      karma: { virtuous: 2, ruthless: 1 },
    });
    expect(c.meta.history).toHaveLength(1);
    expect(c.meta.history[0]).toMatchObject({ runId: life.runId, end: 'abandoned', echoesEarned: c.earned, fateTags: life.character.fateTags });
    // The input profile is untouched (a pure function).
    expect(before.totalRuns).toBe(0);
    expect(before.echoes).toEqual([]);
  });

  it('a memory echo adds its knowledge to the pool, not to any run', () => {
    const c = concludeRun(ended((d) => void d.deeds.push('cinnabar')), createMeta('p'), content);
    if (!c.ok) throw new Error(c.reason);
    expect(c.meta.knowledge).toEqual(['know.cinnabar_sheen']);
  });

  it('is idempotent by runId: a life is carved once', () => {
    const life = ended((d) => void d.character.fateTags.push('fate.ruthless'));
    const once = concludeRun(life, createMeta('p'), content);
    if (!once.ok) throw new Error(once.reason);
    const twice = concludeRun(life, once.meta, content);
    expect(twice).toMatchObject({ ok: true, repeat: true, fresh: [] });
    if (twice.ok) expect(twice.meta).toBe(once.meta);
  });

  it('keeps at most fifty lives, most recent first', () => {
    expect(META_HISTORY_CAP).toBe(50);
    let meta = createMeta('p');
    for (let i = 0; i < 55; i++) {
      const c = concludeRun(ended(() => {}, `life-${i}`), meta, content);
      if (!c.ok) throw new Error(c.reason);
      meta = c.meta;
    }
    expect(meta.totalRuns).toBe(55);
    expect(meta.history).toHaveLength(50);
    expect(meta.history[0]?.seed).toBe('life-54');
    expect(meta.history[49]?.seed).toBe('life-5');
  });

  it('a veteran life earns nothing fresh', () => {
    const veteran = veteranMeta();
    const c = concludeRun(everything('vet-again'), veteran, content);
    if (!c.ok) throw new Error(c.reason);
    expect(c.earned).toHaveLength(12);
    expect(c.fresh).toEqual([]);
  });
});

describe('epitaphs (docs/06 §8.5)', () => {
  const day30 = slotIndexOf(30, 'dawn');
  it('the canonical line: bought eighty merit and was caught for it', () => {
    const run = frozenRun((d) => {
      d.character.name = 'Lan Mei';
      d.merit.falsified = 80;
      d.ended = { kind: 'expelled', slot: day30, cause: 'test', assessment: null };
    });
    expect(epitaph(run, content)).toBe('Here lies Lan Mei, who bought eighty merit and was caught for it. Day 30, Dawn.');
  });

  it('an epithet for what the life was remembered for, then how it ended', () => {
    const run = frozenRun((d) => {
      d.world.qiyu['qiyu.drowned_moon'] = 'succeeded';
      d.deeds.push('ambush_death');
      d.ended = { kind: 'killed', slot: slotIndexOf(17, 'morning'), cause: 'test', assessment: null };
    });
    expect(epitaph(run, content)).toBe('Here lies Lin Yue, heir of the drowned moon, who walked into a hired ambush and did not walk out. Day 17, Morning.');
    const toxic = frozenRun((d) => {
      d.deeds.push('toxic_death');
      d.ended = { kind: 'crippled', slot: slotIndexOf(9, 'night'), cause: 'test', assessment: null };
    });
    expect(epitaph(toxic, content)).toBe('Here lies Lin Yue, who trusted the pills one swallow too far. Day 9, Night.');
    const quit = ended((d) => void d.character.fateTags.push('fate.rats_friend'));
    expect(epitaph(quit, content)).toBe('Here lies Lin Yue, friend of the Ninth Rat, who set down the broom and walked away. Day 3, Morning.');
  });

  it('numbers are written out', () => {
    expect([0, 7, 19, 20, 42, 80, 99, 100, 105, 999, 1000].map(numberWords)).toEqual([
      'zero',
      'seven',
      'nineteen',
      'twenty',
      'forty-two',
      'eighty',
      'ninety-nine',
      'one hundred',
      'one hundred and five',
      'nine hundred and ninety-nine',
      '1000',
    ]);
  });
});
