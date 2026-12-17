/** Cultivation layers and setbacks/cures through effects (docs/04 §1, §6, §7). */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../../src/core/rules/effects';
import type { Effect } from '../../../src/core/schema';
import { content, frozenRun, newRun } from '../../helpers/run';

const cultivate = (amount: number): Effect => ({ kind: 'cultivation', amount });
const setback = (s: Extract<Effect, { kind: 'setback' }>['setback'], amount: number, meridian?: 'lung' | 'liver'): Effect =>
  meridian ? { kind: 'setback', setback: s, amount, cause: 'test', meridian } : { kind: 'setback', setback: s, amount, cause: 'test' };

describe('cultivation effect', () => {
  it('scales by root speed and toxicity, then advances layers with carry-over', () => {
    const run = frozenRun((d) => (d.character.afflictions.toxicity = 40)); // dual 1.15 × 0.8
    const { run: out, events } = applyEffects(run, [cultivate(200)], content);
    expect(out.character.cultivation).toMatchObject({ layer: 2, progress: 84, atBottleneck: false });
    expect(events).toEqual([
      { type: 'breakthrough', layer: 2 },
      { type: 'cultivation', gain: 184, layer: 2, progress: 84 },
    ]);
  });

  it('clamps at a bottleneck, flags it and announces it once', () => {
    const start = frozenRun((d) => {
      d.character.cultivation.layer = 3;
      d.character.cultivation.progress = 200;
    });
    const first = applyEffects(start, [cultivate(100)], content);
    expect(first.run.character.cultivation).toMatchObject({ layer: 3, progress: 220, atBottleneck: true });
    expect(first.events.filter((e) => e.type === 'bottleneck')).toEqual([{ type: 'bottleneck', layer: 3 }]);
    const second = applyEffects(first.run, [cultivate(100)], content);
    expect(second.run.character.cultivation.progress).toBe(220);
    expect(second.events.some((e) => e.type === 'bottleneck')).toBe(false);
  });

  it('applies cultivation_gain stages and progress losses', () => {
    const qd = frozenRun((d) => (d.character.afflictions.qiDeviation = 2)); // ×0.8
    expect(applyEffects(qd, [cultivate(50)], content).run.character.cultivation.progress).toBe(46);
    const stuck = frozenRun((d) => {
      d.character.cultivation.layer = 3;
      d.character.cultivation.progress = 220;
      d.character.cultivation.atBottleneck = true;
    });
    const lost = applyEffects(stuck, [cultivate(-44)], content).run.character.cultivation;
    expect(lost).toMatchObject({ progress: 176, atBottleneck: false });
  });

  it('caps at the top layer', () => {
    const top = frozenRun((d) => (d.character.cultivation.layer = 9));
    expect(applyEffects(top, [cultivate(5000)], content).run.character.cultivation).toMatchObject({
      layer: 9,
      progress: 1000,
      atBottleneck: true,
    });
  });
});

describe('setback effect', () => {
  it('scales gains with setback_gain (Iron Stomach ×0.7)', () => {
    const run = newRun({ traits: ['trait.iron_stomach'] });
    const { run: out, events } = applyEffects(run, [setback('pill_toxicity', 10)], content);
    expect(out.character.afflictions.toxicity).toBe(7);
    expect(events).toEqual([{ type: 'setback', setback: 'pill_toxicity', amount: 7, cause: 'test' }]);
    expect(out.stats.setbacksSuffered).toBe(1);
  });

  it('triggers Toxic Collapse at 100: injury +2, Qi Deviation +1, toxicity 80', () => {
    const run = frozenRun((d) => (d.character.afflictions.toxicity = 95));
    const { run: out } = applyEffects(run, [setback('pill_toxicity', 10)], content);
    expect(out.character.afflictions).toMatchObject({ toxicity: 80, injury: 2, qiDeviation: 1 });
    expect(out.ended).toBeNull();
  });

  it('cripples at SetbackDef.fatalAt: Qi Deviation 4, injury beyond 3', () => {
    const qd = frozenRun((d) => (d.character.afflictions.qiDeviation = 3));
    const a = applyEffects(qd, [setback('qi_deviation', 1), { kind: 'spirit_stones', delta: 5 }], content);
    expect(a.run.ended).toMatchObject({ kind: 'crippled', cause: 'Qi Deviation: test' });
    expect(a.run.inventory.spiritStones).toBe(25);
    const hurt = frozenRun((d) => (d.character.afflictions.injury = 3));
    expect(applyEffects(hurt, [setback('injury', 1)], content).run.ended?.kind).toBe('crippled');
    expect(applyEffects(hurt, [setback('heart_demon', 9)], content).run.character.afflictions.heartDemon).toBe(5);
  });

  it('walks a meridian down the ladder and defaults to the first undamaged one', () => {
    const { run } = applyEffects(newRun(), [setback('meridian_damage', 2, 'liver'), setback('meridian_damage', 1)], content);
    expect(run.character.meridians.liver).toBe('blocked');
    expect(run.character.meridians.lung).toBe('strained');
    const broken = applyEffects(run, [setback('meridian_damage', 5, 'liver')], content).run;
    expect(broken.character.meridians.liver).toBe('fractured');
  });

  it('lowers foundation purity and lowers max HP with injury', () => {
    const start = newRun();
    const { run } = applyEffects(start, [setback('impure_foundation', 15), setback('injury', 1)], content);
    expect(run.character.afflictions.foundationPurity).toBe(85);
    expect(run.character.hp).toBeLessThan(start.character.hp);
  });
});

describe('cure effect', () => {
  it('reduces each setback and reports only what was removed', () => {
    const sick = frozenRun((d) => {
      Object.assign(d.character.afflictions, { qiDeviation: 2, toxicity: 30, foundationPurity: 70, heartDemon: 1, injury: 1 });
      d.character.meridians.heart = 'fractured';
      d.character.meridians.lung = 'strained';
    });
    const { run, events } = applyEffects(
      sick,
      [
        { kind: 'cure', setback: 'qi_deviation', amount: 1 },
        { kind: 'cure', setback: 'pill_toxicity', amount: 50 },
        { kind: 'cure', setback: 'impure_foundation', amount: 20 },
        { kind: 'cure', setback: 'heart_demon', amount: 3 },
        { kind: 'cure', setback: 'injury', amount: 1 },
        { kind: 'cure', setback: 'meridian_damage', amount: 1 },
        { kind: 'cure', setback: 'meridian_damage', amount: 1, meridian: 'lung' },
      ],
      content,
    );
    expect(run.character.afflictions).toMatchObject({ qiDeviation: 1, toxicity: 0, foundationPurity: 90, heartDemon: 0, injury: 0 });
    expect(run.character.meridians).toMatchObject({ heart: 'blocked', lung: 'open' });
    expect(events.map((e) => (e.type === 'cured' ? e.amount : -1))).toEqual([1, 30, 20, 1, 1, 1, 1]);
  });
});
