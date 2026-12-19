/**
 * Slot-consuming activities and the end-of-slot pipeline (docs/03 §3.2–§3.3):
 * cultivation through played minigame sessions and the Practiced Routine (M4),
 * and the dawn of the Day 30 Assessment (docs/06 §7).
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import type { DomainEvent, GameCommand, RunSaveState } from '../../../src/core/schema';
import { resolveWith } from '../../helpers/minigames';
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

describe('cultivation (M4 minigame sessions)', () => {
  it('Qi Gathering: commit sets pending; a played log resolves, grows cultivation and ends the slot', () => {
    const start = frozenRun();
    const committed = apply(start, cultivate('qi_gathering', 'train'));
    expect(committed.run.calendar.slot).toBe(0);
    expect(committed.run.pending).toMatchObject({ kind: 'minigame', minigame: 'qi_gathering', tier: 1 });
    expect(committed.events).toEqual([{ type: 'minigame_started', minigame: 'qi_gathering', tier: 1 }]);
    const resolved = apply(committed.run, resolveWith(committed.run));
    expect(resolved.run.pending).toBeNull();
    expect(resolved.run.calendar.slot).toBe(1);
    expect(resolved.run.character.cultivation.progress).toBeGreaterThan(0);
    expect(resolved.run.stats.bestGrades.qi_gathering).toBe('S');
    expect(resolved.run.stats.practiced.qi_gathering).toBe(1);
    expect(resolved.events.find((e) => e.type === 'minigame_resolved')).toMatchObject({ grade: 'S', auto: false, catastrophic: false });
  });

  it('the outcome is fixed at commit: the same log resolves the same way twice', () => {
    const committed = apply(frozenRun(), cultivate('qi_gathering', 'train')).run;
    const cmd = resolveWith(committed);
    expect(reduce(committed, cmd, content)).toEqual(reduce(committed, cmd, content));
  });

  it('the Practiced Routine opens after a grade B at the tier and yields a calm C', () => {
    const committed = apply(frozenRun(), cultivate('qi_gathering', 'train')).run;
    expect(denial(committed, AUTO)).toContain('not yet a practiced routine');
    const practiced = frozenRun((d) => {
      d.stats.practiced.qi_gathering = 1;
    });
    const pending = apply(practiced, cultivate('qi_gathering', 'train')).run;
    const auto = apply(pending, AUTO);
    expect(auto.events.find((e) => e.type === 'minigame_resolved')).toMatchObject({ grade: 'C', auto: true, catastrophic: false });
    expect(auto.run.stats.bestGrades.qi_gathering).toBeNull(); // a routine is not a performance
    expect(auto.run.calendar.slot).toBe(1);
    expect(auto.run.character.cultivation.progress).toBeGreaterThan(0);
  });

  it('denies wrong purposes, missing reasons and locked minigames', () => {
    const run = frozenRun();
    expect(denial(run, cultivate('qi_gathering', 'breakthrough'))).toContain('Qi Gathering only trains');
    expect(denial(run, cultivate('meridian_circulation', 'breakthrough'))).toBe('there is no bottleneck to break through yet');
    expect(denial(run, cultivate('meridian_circulation', 'clear'))).toBe('no strained or blocked channel needs clearing');
    expect(denial(run, cultivate('body_tempering', 'clear'))).toBe('Body Tempering only trains');
    expect(denial(run, cultivate('qi_gathering', 'still_heart'))).toBe('no heart demon troubles you');
    expect(denial(run, cultivate('lotus_pond', 'train'))).toBe('unknown minigame');
    const hurt = frozenRun((d) => {
      d.character.afflictions.injury = 2;
    });
    expect(denial(hurt, cultivate('body_tempering', 'train'))).toBe('Body Tempering waits until your injuries mend');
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

  const bottleneck = (arrange?: (d: RunSaveState) => void): RunSaveState =>
    frozenRun((d) => {
      d.character.cultivation.layer = 3;
      d.character.cultivation.atBottleneck = true;
      d.character.cultivation.progress = 220;
      arrange?.(d);
    });

  it('a perfect circuit breaks through on a pure foundation (S: purity +2)', () => {
    const pending = apply(bottleneck((d) => void (d.character.afflictions.foundationPurity = 90)), cultivate('meridian_circulation', 'breakthrough')).run;
    const after = apply(pending, resolveWith(pending));
    const c = after.run.character;
    expect(c.cultivation).toMatchObject({ layer: 4, atBottleneck: false, progress: 0 });
    expect(c.afflictions.foundationPurity).toBe(92);
    expect(after.events.map((e) => e.type)).toContain('breakthrough');
    expect(after.run.calendar.slot).toBe(1);
  });

  it('an untouched circuit fails: Qi Deviation +1 and 20% of the threshold lost', () => {
    const pending = apply(bottleneck(), cultivate('meridian_circulation', 'breakthrough')).run;
    const after = apply(pending, resolveWith(pending, 'idle'));
    expect(after.run.character.cultivation).toMatchObject({ layer: 3, progress: 220 - 44 });
    expect(after.run.character.afflictions.qiDeviation).toBe(1);
  });

  it('a practiced breakthrough is a rushed foundation (C: purity −10)', () => {
    const pending = apply(bottleneck((d) => void (d.stats.practiced.meridian_circulation = 5)), cultivate('meridian_circulation', 'breakthrough')).run;
    const after = apply(pending, AUTO);
    expect(after.run.character.cultivation.layer).toBe(4);
    expect(after.run.character.afflictions.foundationPurity).toBe(90);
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

describe('Day 30 opens the Assessment at slot 116', () => {
  const eve = (layer: number, merit: number): RunSaveState =>
    frozenRun((d) => {
      d.calendar.slot = 115;
      d.character.cultivation.layer = layer;
      d.merit.earned = merit;
    });

  it('the last slot of Day 29 dawns on the Assessment instead of ending the run', () => {
    const { run, events } = apply(eve(4, 200), REST);
    expect(run.calendar.slot).toBe(116);
    expect(run.ended).toBeNull();
    expect(run.assessment).toMatchObject({ phase: 'dawn', round: 0, duel: null, result: null });
    expect(run.assessment?.candidates[0]).toMatchObject({ candidate: 'player', eligible: true, layer: 4, merit: 200 });
    expect(events.at(-1)).toEqual({ type: 'assessment', phase: 'dawn', round: 0 });
  });

  it('an ineligible disciple watches the whole day and misses the cutoff', () => {
    let { run } = apply(eve(3, 1000), REST);
    expect(run.assessment?.candidates[0]?.eligible).toBe(false);
    for (let i = 0; i < 8 && !run.ended; i++) run = apply(run, { type: 'advance_assessment' }).run;
    expect(run.ended?.kind).toBe('missed_cutoff');
    expect(run.ended?.cause).toContain('Layer 3');
    expect(run.ended?.assessment?.entries.find((e) => e.candidate === 'player')).toMatchObject({ eligible: false });
  });

  it('nothing can be committed on Day 30', () => {
    const late = frozenRun((d) => void (d.calendar.slot = 116));
    expect(denial(late, REST)).toBe('Day 30 belongs to the Assessment');
  });
});
