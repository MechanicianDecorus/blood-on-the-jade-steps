/**
 * Curing setbacks (docs/04 §6): data-driven rest cures, physician treatment
 * (stones, favors, merit), the Dawn still-heart meditation, cure pills scaled
 * by a refined pill's potency, and Dawn decay of toxicity.
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import { netMerit } from '../../../src/core/run/selectors';
import type { DomainEvent, GameCommand, RunSaveState, SetbackKind } from '../../../src/core/schema';
import { content, deepFreeze, frozenRun } from '../../helpers/run';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const STILL: GameCommand = { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'still_heart' } };
const treat = (physician: 'npc.physician_su' | 'npc.elder_wen', setback: SetbackKind): GameCommand => ({
  type: 'commit_activity',
  params: { activity: 'treatment', physician, setback },
});

function apply(run: RunSaveState, cmd: GameCommand): { run: RunSaveState; events: readonly DomainEvent[] } {
  const r = reduce(run, cmd, content);
  return { run: deepFreeze(r.run), events: r.events };
}
const denied = (run: RunSaveState, cmd: GameCommand): string => {
  const e = reduce(run, cmd, content).events[0];
  return e?.type === 'denied' ? e.reason : 'not denied';
};

describe('rest', () => {
  it('mends Qi Deviation on every second rest in a row, injury only while ≤ 1', () => {
    let run = frozenRun((d) => {
      d.character.afflictions.qiDeviation = 2;
      d.character.afflictions.injury = 2;
    });
    run = apply(run, REST).run;
    expect(run.character.afflictions).toMatchObject({ qiDeviation: 2, injury: 2 });
    run = apply(run, REST).run;
    expect(run.character.afflictions).toMatchObject({ qiDeviation: 1, injury: 2 });
    run = apply(run, REST).run;
    run = apply(run, REST).run;
    expect(run.character.afflictions).toMatchObject({ qiDeviation: 0, injury: 2 });
  });
});

describe('treatment', () => {
  it('Physician Su treats injury for 10 stones and closes the slot', () => {
    const run = frozenRun((d) => {
      d.character.afflictions.injury = 2;
      d.inventory.spiritStones = 30;
    });
    const out = apply(run, treat('npc.physician_su', 'injury'));
    expect(out.run.character.afflictions.injury).toBe(1);
    expect(out.run.inventory.spiritStones).toBe(20);
    expect(out.run.calendar.slot).toBe(1);
    expect(out.run.stats.slotsByActivity.treatment).toBe(1);
  });

  it('Su mends the worst channel one step: fractured → blocked', () => {
    const run = frozenRun((d) => {
      d.character.meridians.kidney = 'fractured';
      d.character.meridians.lung = 'strained';
      d.inventory.spiritStones = 30;
    });
    const out = apply(run, treat('npc.physician_su', 'meridian_damage'));
    expect(out.run.character.meridians).toMatchObject({ kidney: 'blocked', lung: 'strained' });
  });

  it('Elder Wen takes a favor he owes before merit, and refuses the unpaid', () => {
    const wen = (favors: number, merit: number) =>
      frozenRun((d) => {
        d.character.afflictions.qiDeviation = 3;
        d.social.favors['npc.elder_wen'] = favors;
        d.merit.earned = merit;
      });
    const byFavor = apply(wen(1, 100), treat('npc.elder_wen', 'qi_deviation')).run;
    expect(byFavor.character.afflictions.qiDeviation).toBe(1);
    expect(byFavor.social.favors['npc.elder_wen']).toBe(0);
    expect(netMerit(byFavor.merit)).toBe(100);
    const byMerit = apply(wen(0, 100), treat('npc.elder_wen', 'qi_deviation')).run;
    expect(byMerit.character.afflictions.qiDeviation).toBe(1);
    expect(netMerit(byMerit.merit)).toBe(60);
    expect(denied(wen(0, 10), treat('npc.elder_wen', 'qi_deviation'))).toContain('cannot pay');
    expect(denied(frozenRun(), treat('npc.elder_wen', 'heart_demon'))).toBe('there is no heart demon to treat');
    expect(denied(wen(1, 100), treat('npc.elder_wen', 'injury'))).toContain('cannot treat');
  });
});

describe('the still-heart meditation', () => {
  it('only at Dawn; a Willpower check that cures one stack on success and forgoes progress', () => {
    const at = (slot: number, seed: string) =>
      frozenRun(
        (d) => {
          d.calendar.slot = slot;
          d.character.afflictions.heartDemon = 2;
        },
        { seed },
      );
    expect(denied(at(1, 'm'), STILL)).toBe('the heart is stilled at Dawn');
    const outcomes = new Set<boolean>();
    for (let i = 0; i < 40 && outcomes.size < 2; i++) {
      const out = apply(at(4, `still-${i}`), STILL);
      const check = out.events.find((e) => e.type === 'check');
      expect(check).toMatchObject({ type: 'check', label: expect.stringContaining('Willpower') });
      const passed = check?.type === 'check' && check.passed;
      outcomes.add(passed);
      expect(out.run.character.afflictions.heartDemon).toBe(passed ? 1 : 2);
      expect(out.run.character.cultivation.progress).toBe(0);
      expect(out.run.calendar.slot).toBe(5);
    }
    expect([...outcomes].sort()).toEqual([false, true]);
  });
});

describe('cure pills and decay', () => {
  it('a refined pill cures by its potency and doses by its toxicity factor', () => {
    const run = frozenRun((d) => {
      d.character.afflictions.toxicity = 50;
      d.inventory.items.push(
        { id: 'ii.90', def: 'item.pill_detoxifying', qty: 1, flaws: [], provenance: { source: 'crafted', slot: 0 }, appraisals: [], bound: false },
        {
          id: 'ii.91',
          def: 'item.pill_detoxifying',
          qty: 1,
          flaws: [],
          provenance: { source: 'crafted', slot: 0 },
          appraisals: [],
          bound: false,
          refined: { quality: 'cracked', grade: 'C', potency: 0.75, toxicity: 1.5 },
        },
      );
    });
    const pill = content.items.get('item.pill_detoxifying');
    const dose = pill.kind === 'pill' ? pill.toxicity : 0;
    const plain = apply(run, { type: 'use_item', item: 'ii.90' }).run.character.afflictions.toxicity;
    const cracked = apply(run, { type: 'use_item', item: 'ii.91' }).run.character.afflictions.toxicity;
    expect(plain).toBe(50 - 30 + dose);
    expect(cracked).toBe(50 - Math.round(30 * 0.75) + Math.round(dose * 1.5));
  });

  it('toxicity decays by 5 at each Dawn', () => {
    let run = frozenRun((d) => {
      d.calendar.slot = 3;
      d.character.afflictions.toxicity = 12;
    });
    run = apply(run, REST).run;
    expect(run.character.afflictions.toxicity).toBe(7);
  });
});
