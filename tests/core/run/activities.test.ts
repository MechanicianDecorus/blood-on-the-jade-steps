/**
 * Slot-consuming activities and the end-of-slot pipeline (docs/03 §3.2–§3.3) in
 * their M1 auto-resolved form, plus the stub Day 30 Assessment (docs/06 §7).
 */
import { describe, expect, it } from 'vitest';
import { M1_STUB_MERIT_CUTOFF } from '../../../src/core/run/assessmentStub';
import { reduce } from '../../../src/core/run/reduce';
import type { DomainEvent, GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, frozenRun } from '../../helpers/run';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const CHORE: GameCommand = { type: 'commit_activity', params: { activity: 'sect_chore', chore: 'chore.copy_ledgers' } };
const FOOTHILLS: GameCommand = { type: 'commit_activity', params: { activity: 'expedition', expedition: 'exp.misty_foothills' } };
const AUTO: GameCommand = { type: 'auto_resolve_minigame' };
const cultivate = (minigame: string, purpose: string): GameCommand =>
  ({ type: 'commit_activity', params: { activity: 'cultivate', minigame, tier: 1, purpose } }) as GameCommand;

function apply(run: RunSaveState, cmd: GameCommand): { run: RunSaveState; events: readonly DomainEvent[] } {
  const r = reduce(run, cmd, content);
  return { run: deepFreeze(r.run), events: r.events };
}

function denial(run: RunSaveState, cmd: GameCommand): string {
  const r = reduce(run, cmd, content);
  expect(r.run).toBe(run);
  const e = r.events[0];
  return e?.type === 'denied' ? e.reason : `not denied: ${JSON.stringify(r.events)}`;
}

describe('rest and the end-of-slot pipeline', () => {
  it('one rest advances exactly one slot', () => {
    const { run, events } = apply(frozenRun(), REST);
    expect(run.calendar.slot).toBe(1);
    expect(events.at(-1)).toEqual({ type: 'slot_advanced', from: 0, to: 1, day: 1, timeSlot: 'morning' });
    expect(run.stats).toMatchObject({ lastActivity: 'rest', activityStreak: 1 });
    expect(run.stats.slotsByActivity.rest).toBe(1);
  });

  it('Dawn ticks run in order: decay cures, then day_began, then slot_advanced', () => {
    let run = frozenRun((d) => {
      d.calendar.slot = 3;
      d.character.afflictions.toxicity = 20;
      d.world.slotKeys = ['k.used'];
    });
    const r = apply(run, REST);
    run = r.run;
    expect(r.events.map((e) => e.type)).toEqual(['cured', 'day_began', 'slot_advanced']);
    expect(r.events[0]).toMatchObject({ setback: 'pill_toxicity', amount: 5 });
    expect(r.events[1]).toEqual({ type: 'day_began', day: 2, moon: expect.any(String), weather: run.calendar.weather[1] });
    expect(run.character.afflictions.toxicity).toBe(15);
    expect(run.world.slotKeys).toEqual([]);
  });

  it('rest cures light injuries and every second Qi Deviation', () => {
    let run = frozenRun((d) => {
      d.character.afflictions.injury = 1;
      d.character.afflictions.qiDeviation = 2;
      d.character.hp = 5;
    });
    run = apply(run, REST).run;
    expect(run.character.afflictions).toMatchObject({ injury: 0, qiDeviation: 2 });
    expect(run.character.hp).toBeGreaterThan(5);
    run = apply(run, REST).run;
    expect(run.character.afflictions.qiDeviation).toBe(1);
    run = apply(run, REST).run;
    expect(run.character.afflictions.qiDeviation).toBe(1);
    run = apply(run, REST).run;
    expect(run.character.afflictions.qiDeviation).toBe(0);
    expect(run.stats.activityStreak).toBe(4);
  });

  it('rest does not mend a serious injury', () => {
    const run = apply(frozenRun((d) => void (d.character.afflictions.injury = 2)), REST).run;
    expect(run.character.afflictions.injury).toBe(2);
  });
});

describe('sect chores', () => {
  it('are only available when the chore allows it', () => {
    expect(denial(frozenRun(), CHORE)).toBe('Copy the Merit Ledgers is not available now');
    expect(denial(frozenRun(), { type: 'commit_activity', params: { activity: 'sect_chore', chore: 'chore.nope' as never } })).toBe(
      'unknown chore',
    );
  });

  it('earn merit and skill experience, and end the slot', () => {
    const morning = frozenRun((d) => void (d.calendar.slot = 1));
    const { run, events } = apply(morning, CHORE);
    expect(run.merit.earned).toBeGreaterThanOrEqual(20);
    expect(run.merit.earned).toBeLessThanOrEqual(30);
    expect(run.merit.ledger.at(-1)?.reason).toBe('Copy the Merit Ledgers');
    expect(run.character.skills.social_perception).toBeGreaterThan(morning.character.skills.social_perception);
    expect(run.calendar.slot).toBe(2);
    expect(run.stats.slotsByActivity.sect_chore).toBe(1);
    expect(events.some((e) => e.type === 'currency' && e.merit === run.merit.earned)).toBe(true);
  });
});

describe('cultivation (M1 auto-resolved minigames)', () => {
  it('Qi Gathering: commit sets pending, auto-resolve grows cultivation and ends the slot', () => {
    const start = frozenRun();
    const committed = apply(start, cultivate('qi_gathering', 'train'));
    expect(committed.run.calendar.slot).toBe(0);
    expect(committed.run.pending).toMatchObject({ kind: 'minigame', minigame: 'qi_gathering', tier: 1 });
    expect(committed.events).toEqual([{ type: 'minigame_started', minigame: 'qi_gathering', tier: 1 }]);
    const resolved = apply(committed.run, AUTO);
    expect(resolved.run.pending).toBeNull();
    expect(resolved.run.calendar.slot).toBe(1);
    expect(resolved.run.character.cultivation.progress).toBeGreaterThan(0);
    expect(resolved.run.stats.bestGrades.qi_gathering).not.toBeNull();
    expect(resolved.events.map((e) => e.type)).toContain('minigame_resolved');
  });

  it('the outcome is fixed at commit: resolving twice from the same state agrees', () => {
    const committed = apply(frozenRun(), cultivate('qi_gathering', 'train')).run;
    expect(reduce(committed, AUTO, content)).toEqual(reduce(committed, AUTO, content));
  });

  it('denies wrong purposes and M4 minigames', () => {
    const run = frozenRun();
    expect(denial(run, cultivate('qi_gathering', 'breakthrough'))).toContain('Qi Gathering only trains');
    expect(denial(run, cultivate('meridian_circulation', 'breakthrough'))).toBe('there is no bottleneck to break through yet');
    expect(denial(run, cultivate('meridian_circulation', 'clear'))).toContain('M4');
    expect(denial(run, cultivate('body_tempering', 'train'))).toContain('M4');
    expect(denial(run, cultivate('lotus_pond', 'train'))).toBe('unknown minigame');
  });

  it('a bottleneck blocks training until a breakthrough', () => {
    const run = frozenRun((d) => {
      d.character.cultivation.layer = 3;
      d.character.cultivation.atBottleneck = true;
      d.character.cultivation.progress = 220;
    });
    expect(denial(run, cultivate('qi_gathering', 'train'))).toContain('bottleneck');
    expect(apply(run, cultivate('meridian_circulation', 'breakthrough')).run.pending).toMatchObject({
      minigame: 'meridian_circulation',
      tier: 2,
    });
  });

  it('breakthroughs succeed or fail by seed, and both outcomes occur', () => {
    const outcomes = new Set<string>();
    for (let i = 0; i < 60 && outcomes.size < 2; i++) {
      const run = frozenRun(
        (d) => {
          d.character.cultivation.layer = 3;
          d.character.cultivation.atBottleneck = true;
          d.character.cultivation.progress = 220;
        },
        { seed: `bt-${i}` },
      );
      const after = apply(apply(run, cultivate('meridian_circulation', 'breakthrough')).run, AUTO);
      const c = after.run.character;
      if (c.cultivation.layer === 4) {
        expect(c.cultivation).toMatchObject({ atBottleneck: false, progress: 0 });
        expect(after.events.map((e) => e.type)).toContain('breakthrough');
        outcomes.add('success');
      } else {
        expect(c.afflictions.qiDeviation).toBe(1);
        expect(c.cultivation.progress).toBe(220 - 44);
        outcomes.add('failure');
      }
      expect(after.run.calendar.slot).toBe(1);
    }
    expect([...outcomes].sort()).toEqual(['failure', 'success']);
  });
});

describe('expeditions', () => {
  it('turning back ends the slot at once', () => {
    const committed = apply(frozenRun(), FOOTHILLS).run;
    const p = committed.pending;
    expect(p?.kind === 'expedition' && p.nodes.length).toBeGreaterThanOrEqual(3);
    expect(denial(committed, { type: 'expedition_choice', option: 2 })).toBe('choose 0 to press on or 1 to turn back');
    const left = apply(committed, { type: 'expedition_choice', option: 1 }).run;
    expect(left.pending).toBeNull();
    expect(left.calendar.slot).toBe(1);
    expect(left.stats.slotsByActivity.expedition).toBe(1);
  });

  it('pressing on walks every node, fights its battles, and consumes exactly one slot', () => {
    let fights = 0;
    for (const seed of ['jade-0001', 'jade-0002', 'jade-0003', 'jade-0004', 'jade-0005']) {
      let run = apply(frozenRun(undefined, { seed }), FOOTHILLS).run;
      for (let i = 0; i < 200 && run.pending && !run.ended; i++) {
        if (run.battle) {
          fights++;
          // A beast or ambush node pauses the expedition until the fight settles.
          expect(denial(run, { type: 'expedition_choice', option: 0 })).toBe('finish the battle first');
          run = apply(run, { type: 'battle', command: { kind: 'flee' } }).run;
          if (run.battle) run = apply(run, { type: 'battle', command: { kind: 'wait' } }).run;
        } else run = apply(run, { type: 'expedition_choice', option: 0 }).run;
      }
      expect(run.pending).toBeNull();
      expect(run.battle).toBeNull();
      if (!run.ended) expect(run.calendar.slot).toBe(1);
    }
    expect(fights).toBeGreaterThan(0);
  });

  it('respects minLayer and unknown ids', () => {
    expect(denial(frozenRun(), { type: 'commit_activity', params: { activity: 'expedition', expedition: 'exp.nope' as never } })).toBe(
      'unknown expedition',
    );
    expect(denial(frozenRun(), { type: 'expedition_choice', option: 0 })).toBe('no expedition in progress');
  });
});

describe('the M1 stub Assessment at slot 116', () => {
  const eve = (layer: number, merit: number): RunSaveState =>
    frozenRun((d) => {
      d.calendar.slot = 115;
      d.character.cultivation.layer = layer;
      d.merit.earned = merit;
    });

  it.each([
    [4, M1_STUB_MERIT_CUTOFF, 'promoted'],
    [9, 1000, 'promoted'],
    [4, M1_STUB_MERIT_CUTOFF - 1, 'missed_cutoff'],
    [3, 1000, 'missed_cutoff'],
  ])('layer %i with %i merit → %s', (layer, merit, kind) => {
    const { run, events } = apply(eve(layer, merit), REST);
    expect(run.calendar.slot).toBe(116);
    expect(run.ended?.kind).toBe(kind);
    expect(run.ended?.assessment?.entries[0]).toMatchObject({ candidate: 'player', merit, layer, disqualified: layer < 4 });
    expect(events.slice(-2).map((e) => e.type)).toEqual(['slot_advanced', 'run_ended']);
  });

  it('names why a candidate missed the cutoff', () => {
    expect(apply(eve(3, 1000), REST).run.ended?.cause).toContain('Layer 3 is below Layer 4');
    expect(apply(eve(4, 10), REST).run.ended?.cause).toContain(`below ${M1_STUB_MERIT_CUTOFF}`);
  });

  it('nothing can be committed on Day 30', () => {
    const late = frozenRun((d) => void (d.calendar.slot = 116));
    expect(denial(late, REST)).toBe('Day 30 belongs to the Assessment');
  });
});
