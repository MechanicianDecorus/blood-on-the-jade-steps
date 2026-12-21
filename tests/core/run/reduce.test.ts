/**
 * reduce: routing, denials and free actions (docs/01 §3–§4, docs/03 §3.1).
 * Every input run is deep-frozen; denials return the ORIGINAL run object.
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import { applyEffects } from '../../../src/core/rules/effects';
import type { Facing, GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, draftOf, frozenRun, newRun } from '../../helpers/run';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const FOOTHILLS: GameCommand = { type: 'commit_activity', params: { activity: 'expedition', expedition: 'exp.misty_foothills' } };

function deniedReason(run: RunSaveState, cmd: GameCommand): string {
  const r = reduce(run, cmd, content);
  expect(r.run).toBe(run);
  expect(r.events).toHaveLength(1);
  const e = r.events[0];
  if (e?.type !== 'denied') throw new Error(`expected a denial for ${cmd.type}, got ${JSON.stringify(r.events)}`);
  return e.reason;
}

function withItems(run: RunSaveState, item: string, qty = 1): RunSaveState {
  return deepFreeze(applyEffects(run, [{ kind: 'give_item', item: item as never, qty, source: 'loot' }], content).run);
}

describe('reduce: routing and denials', () => {
  const run = frozenRun();

  // Since M7 every command is routed: no denial names a milestone any more.
  it.each<[GameCommand, string]>([
    [{ type: 'choose_inheritance', reward: 0 }, 'no inheritance is offered'],
    [{ type: 'commit_qiyu', qiyu: 'qiyu.drowned_moon' }, 'you have found nothing here to kneel to'],
    [{ type: 'commit_qiyu', qiyu: 'qiyu.nowhere' }, 'there is no such place'],
  ])('refuses %j for a reason of the world', (cmd, reason) => {
    expect(deniedReason(run, cmd)).toBe(reason);
  });

  // M5 routes the social and trade commands; at Dawn in the Dormitories they are refused
  // for reasons of the world, not of the milestone.
  const refused: [GameCommand, string][] = [
    [{ type: 'talk', npc: 'npc.steward_pang' }, 'Steward Pang Fu is not here'],
    [{ type: 'eavesdrop', npc: 'npc.sweeper_bai' }, 'Old Sweeper Bai is not here'],
    [{ type: 'scrutinize', target: { kind: 'item', item: 'ii.999' } }, 'you do not hold that'],
    [{ type: 'request_appraisal', appraiser: 'npc.steward_pang', item: 'ii.1', payWith: 'spirit_stones' }, 'they do not appraise goods'],
    [{ type: 'buy', merchant: 'npc.steward_pang', index: 0 }, 'Steward Pang Fu is not trading now'],
    [{ type: 'sell', merchant: 'npc.lame_feng', item: 'ii.1' }, 'Lame Feng is not trading now'],
    [{ type: 'accuse', judge: 'npc.steward_pang', rival: 'npc.lan_qiuye', evidence: 'tr.1' }, 'Steward Pang Fu is not here'],
    // M6: dialogue and the Assessment refuse when there is nothing to answer.
    [{ type: 'choose', choice: 'x' }, 'no one is speaking with you'],
    [{ type: 'end_dialogue' }, 'no one is speaking with you'],
    [{ type: 'advance_assessment' }, 'the Assessment has not begun'],
  ];
  it.each(refused)('denies %j for a reason of the world (M5, M6)', (cmd, reason) => {
    expect(deniedReason(run, cmd)).toBe(reason);
  });

  it.each([null, undefined, 7, 'step', {}, { type: 5 }, { type: 'teleport' }])('denies malformed command %j', (cmd) => {
    expect(() => deniedReason(run, cmd as never)).not.toThrow();
  });

  it('routes battle commands to the battle in progress (M3)', () => {
    expect(deniedReason(run, { type: 'battle', command: { kind: 'flee' } })).toBe('no battle in progress');
    const spar = reduce(run, { type: 'commit_activity', params: { activity: 'formal_spar', opponent: 'npc.zhao_tiehan' } }, content);
    expect(spar.run.battle).toMatchObject({ encounter: 'enc.spar_zhao', closesSlot: 'formal_spar' });
    expect(spar.run.calendar.slot).toBe(0); // the slot closes when the spar ends
    expect(deniedReason(deepFreeze(spar.run), REST)).toBe('finish the battle first');
  });

  it('denies malformed M4 activities, M5 stakeouts and unknown spar partners', () => {
    const params = [
      { activity: 'refine_pill', recipe: 'recipe.x', herbs: [] },
      { activity: 'study_scripture', manual: 'manual.outer_sect_sword', copy: 'ii.1' },
      { activity: 'treatment', physician: 'npc.physician_su', setback: 'injury' },
      { activity: 'treatment', physician: 'npc.steward_pang', setback: 'injury' },
      { activity: 'formal_spar', opponent: 'npc.zhao_feng' },
      { activity: 'stakeout', target: 'obj.x' },
      { activity: 'nap' },
    ];
    const reasons = params.map((p) => deniedReason(run, { type: 'commit_activity', params: p as never }));
    expect(reasons).toEqual([
      'unknown recipe',
      'you hold no copy of Outer Sect Basic Sword Forms',
      'there is no injury to treat',
      'Steward Pang Fu cannot treat Injury',
      'there is no such rival to spar',
      'there is no such place to watch',
      'unknown activity',
    ]);
  });

  it('resolve_minigame without a session, or with a malformed log, is denied', () => {
    expect(deniedReason(run, { type: 'resolve_minigame', inputs: [], endTick: 0 })).toBe('no minigame in progress');
    const pending = deepFreeze(
      reduce(run, { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'train' } }, content).run,
    );
    expect(deniedReason(pending, { type: 'resolve_minigame', inputs: 'x' as never, endTick: 0 })).toBe('inputs must be a list');
    expect(deniedReason(pending, { type: 'resolve_minigame', inputs: [], endTick: -1 })).toBe('endTick must be a whole tick');
    expect(
      deniedReason(pending, {
        type: 'resolve_minigame',
        inputs: [
          { kind: 'press', key: 'breath', tick: 9 },
          { kind: 'release', key: 'breath', tick: 3 },
        ],
        endTick: 10,
      }),
    ).toBe('input ticks must be whole and in order');
    expect(deniedReason(pending, { type: 'auto_resolve_minigame' })).toContain('not yet a practiced routine');
  });

  it('abandon_run ends the run once; later commands are denied', () => {
    const r = reduce(run, { type: 'abandon_run' }, content);
    expect(r.run.ended).toMatchObject({ kind: 'abandoned', slot: 0 });
    expect(r.events.map((e) => e.type)).toEqual(['run_ended']);
    const after = deepFreeze(r.run);
    expect(deniedReason(after, REST)).toBe('the run has ended');
    expect(deniedReason(after, { type: 'abandon_run' })).toBe('the run has ended');
  });

  it('a pending activity blocks everything but its resolution and abandon', () => {
    const pending = deepFreeze(reduce(run, FOOTHILLS, content).run);
    expect(pending.pending?.kind).toBe('expedition');
    expect(pending.calendar.slot).toBe(0);
    expect(deniedReason(pending, { type: 'step', dir: 'n' })).toBe('finish the current activity first');
    expect(deniedReason(pending, REST)).toBe('finish the current activity first');
    expect(deniedReason(pending, { type: 'auto_resolve_minigame' })).toBe('no minigame in progress');
    expect(reduce(pending, { type: 'abandon_run' }, content).run.ended?.kind).toBe('abandoned');
  });
});

describe('free actions', () => {
  it('step turns, moves on walkable tiles and stops at walls (rules: tests/core/world/walk.test.ts)', () => {
    let run = frozenRun();
    expect(run.world.location.tile).toEqual({ x: 5, y: 5 });
    const moves: [Facing, { x: number; y: number }][] = [
      ['n', { x: 5, y: 4 }],
      ['s', { x: 5, y: 5 }],
      ['w', { x: 4, y: 5 }],
      ['w', { x: 3, y: 5 }],
      ['w', { x: 3, y: 5 }], // the hall's west wall
      ['e', { x: 4, y: 5 }],
      ['e', { x: 5, y: 5 }],
      ['e', { x: 6, y: 5 }],
      ['e', { x: 7, y: 5 }],
      ['e', { x: 7, y: 5 }], // the thin partition between the cells
    ];
    for (const [dir, tile] of moves) {
      const r = reduce(run, { type: 'step', dir }, content);
      expect(r.run.world.location).toMatchObject({ tile, facing: dir });
      expect(r.events).toEqual([{ type: 'moved', zone: 'zone.bamboo_dormitories', tile, facing: dir }]);
      run = deepFreeze(r.run);
    }
    expect(run.calendar.slot).toBe(0);
    expect(deniedReason(run, { type: 'step', dir: 'up' as never })).toBe('unknown direction');
  });

  it('equip checks kinds and moves items between slots', () => {
    const run = frozenRun();
    expect(deniedReason(run, { type: 'equip', item: 'ii.1', slot: 'belt0' })).toBe('only pills and talismans fit on the belt');
    expect(deniedReason(run, { type: 'equip', item: 'ii.2', slot: 'weapon' })).toContain('is not a weapon');
    expect(deniedReason(run, { type: 'equip', item: 'ii.1', slot: 'relic0' })).toContain('is not a relic');
    expect(deniedReason(run, { type: 'equip', item: 'ii.99', slot: 'weapon' })).toBe('you do not have that item');
    expect(deniedReason(run, { type: 'equip', item: 'ii.1', slot: 'hat' as never })).toBe('unknown equipment slot');

    const bare = reduce(run, { type: 'equip', item: null, slot: 'weapon' }, content).run;
    expect(bare.character.loadout.weapon).toBeNull();
    const pills = withItems(run, 'item.pill_qi_gathering', 2);
    const pill = pills.inventory.items.find((i) => i.def === 'item.pill_qi_gathering')!.id;
    const belt0 = reduce(pills, { type: 'equip', item: pill, slot: 'belt0' }, content).run;
    expect(belt0.character.loadout.belt).toEqual([pill, null, null, null]);
    const moved = reduce(deepFreeze(belt0), { type: 'equip', item: pill, slot: 'belt2' }, content).run;
    expect(moved.character.loadout.belt).toEqual([null, null, pill, null]);
  });

  it('slot_technique needs a learned technique of the right role and stance', () => {
    const run = frozenRun();
    const slot = (stance: string, s: string, technique: string | null): GameCommand =>
      ({ type: 'slot_technique', stance, slot: s, technique }) as GameCommand;
    const a = deepFreeze(reduce(run, slot('sword', 'technique0', 'tech.rising_cut'), content).run);
    expect(a.character.loadout.stances.sword.techniques).toEqual(['tech.rising_cut', null]);
    const b = reduce(a, slot('sword', 'technique1', 'tech.rising_cut'), content).run;
    expect(b.character.loadout.stances.sword.techniques).toEqual([null, 'tech.rising_cut']);
    expect(deniedReason(run, slot('guard', 'technique0', 'tech.rising_cut'))).toContain('cannot be used in guard stance');
    expect(deniedReason(run, slot('sword', 'passive', 'tech.rising_cut'))).toContain('does not fit the passive slot');
    expect(deniedReason(run, slot('sword', 'passive', 'tech.steady_heart'))).toBe('you have not learned that technique');
    expect(deniedReason(run, slot('lotus', 'passive', null))).toBe('unknown stance');
    expect(deniedReason(run, slot('sword', 'technique9', null))).toBe('unknown stance slot');
  });

  it('use_item swallows a pill: effects, toxicity, purity, no slot', () => {
    const run = withItems(frozenRun(), 'item.pill_qi_gathering');
    const pill = run.inventory.items.find((i) => i.def === 'item.pill_qi_gathering')!.id;
    const r = reduce(run, { type: 'use_item', item: pill }, content);
    expect(r.run.calendar.slot).toBe(0);
    expect(r.run.world.flags).toContain('flag.qi_pill_active');
    expect(r.run.character.afflictions.toxicity).toBe(10);
    expect(r.run.character.afflictions.foundationPurity).toBe(99);
    expect(r.run.inventory.items.some((i) => i.id === pill)).toBe(false);
    expect(deniedReason(run, { type: 'use_item', item: 'ii.2' })).toContain('cannot be used');
  });

  it('Iron Stomach slows toxicity through setback_gain', () => {
    const run = withItems(frozenRun(undefined, { traits: ['trait.iron_stomach'] }), 'item.pill_qi_gathering');
    const pill = run.inventory.items.find((i) => i.def === 'item.pill_qi_gathering')!.id;
    expect(reduce(run, { type: 'use_item', item: pill }, content).run.character.afflictions.toxicity).toBe(7);
  });

  it('a saturated body rolls on the world stream for Qi Deviation', () => {
    const base = draftOf(newRun());
    const saturated = draftOf(base);
    saturated.character.afflictions.toxicity = 95;
    for (const [run, rolls] of [
      [base, false],
      [saturated, true],
    ] as const) {
      const frozen = withItems(deepFreeze(run), 'item.pill_qi_gathering');
      const pill = frozen.inventory.items.find((i) => i.def === 'item.pill_qi_gathering')!.id;
      const after = reduce(frozen, { type: 'use_item', item: pill }, content).run;
      expect(JSON.stringify(after.rng.world) !== JSON.stringify(frozen.rng.world)).toBe(rolls);
      expect(after.calendar.slot).toBe(0);
    }
  });
});
