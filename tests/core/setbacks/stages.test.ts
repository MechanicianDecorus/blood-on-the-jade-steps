/**
 * The six setbacks' stages (docs/04 §6): each stage's modifiers reach the
 * system they name: cultivation gain, minigame params, battle rules, max HP.
 */
import { describe, expect, it } from 'vitest';
import { afflictionRules } from '../../../src/core/combat/setup';
import { deriveCharacterStats } from '../../../src/core/character/derive';
import { applyEffects } from '../../../src/core/rules/effects';
import { openSession, sessionParams } from '../../../src/core/minigames/session';
import { reduce } from '../../../src/core/run/reduce';
import { breakthroughTier } from '../../../src/core/run/minigames';
import type { GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, frozenRun } from '../../helpers/run';

/** The `gain` of a cultivation event for 80 raw progress (below the Layer I threshold). */
const gain = (run: RunSaveState): number => {
  const e = applyEffects(run, [{ kind: 'cultivation', amount: 80 }], content).events.find((x) => x.type === 'cultivation');
  return e?.type === 'cultivation' ? e.gain : Number.NaN;
};

const REFINE = (run: RunSaveState): GameCommand => {
  const dew = run.inventory.items.find((i) => i.def === 'item.herb_dewdrop_grass');
  const lotus = run.inventory.items.find((i) => i.def === 'item.herb_jade_lotus');
  return { type: 'commit_activity', params: { activity: 'refine_pill', recipe: 'recipe.qi_gathering_pill', herbs: [dew!.id, lotus!.id] } };
};

function heatNoise(toxicity: number): number {
  const run = frozenRun((d) => {
    d.character.afflictions.toxicity = toxicity;
    d.character.skills.alchemy = 50;
  });
  const pending = reduce(run, REFINE(run), content).run;
  const session = openSession(pending, content);
  if (typeof session === 'string') throw new Error(session);
  return (session.state as { heatNoise: number }).heatNoise;
}

describe('setback stages', () => {
  it('Qi Deviation: cultivation ×0.9 / ×0.8 / ×0.7; stage II narrows the Qi Gathering window', () => {
    expect(gain(frozenRun())).toBe(92); // dual root ×1.15
    const at = (qd: number) => frozenRun((d) => void (d.character.afflictions.qiDeviation = qd));
    expect([1, 2, 3].map((qd) => gain(at(qd)))).toEqual([Math.round(92 * 0.9), Math.round(92 * 0.8), Math.round(92 * 0.7)]);
    const band = (qd: number) => sessionParams(at(qd), content, 'qi_gathering', 1).harmonyBand;
    expect(band(2)).toBe(Math.round(band(0) * 0.85));
    expect(afflictionRules(at(2), content)).toContainEqual({ kind: 'technique_power_mult', mult: 0.9 });
  });

  it('Meridian Damage: each blocked channel costs 5% cultivation', () => {
    const run = frozenRun((d) => {
      d.character.meridians.lung = 'blocked';
      d.character.meridians.liver = 'fractured';
    });
    expect(gain(run)).toBe(Math.round(92 * 0.9));
  });

  it('Pill Toxicity: ≥ 60 shakes the cauldron, ≥ 90 shakes it harder and chokes max Qi in battle', () => {
    expect(heatNoise(0)).toBe(0);
    expect(heatNoise(60)).toBe(3); // 20 × (1 − 0.85)
    expect(heatNoise(90)).toBe(6); // 20 × (1 − 0.7)
    const saturated = frozenRun((d) => void (d.character.afflictions.toxicity = 90));
    expect(afflictionRules(saturated, content)).toContainEqual({ kind: 'max_qi_mult', mult: 0.9 });
  });

  it('Impure Foundation: below 60 purity the breakthrough is one tier harder', () => {
    const at = (purity: number) =>
      frozenRun((d) => {
        d.character.cultivation.layer = 3;
        d.character.afflictions.foundationPurity = purity;
      });
    expect(breakthroughTier(at(60), content) + 1).toBe(breakthroughTier(at(59), content));
  });

  it('Heart Demon: stage II takes a scripture hint; III–V plant phantom intents', () => {
    const at = (hd: number) => frozenRun((d) => void (d.character.afflictions.heartDemon = hd));
    expect(sessionParams(at(2), content, 'scripture_study', 1).hints).toBe(sessionParams(at(0), content, 'scripture_study', 1).hints - 1);
    expect(afflictionRules(at(2), content).some((r) => r.kind === 'phantom_intents')).toBe(false);
    expect([3, 4, 5].map((hd) => afflictionRules(at(hd), content).find((r) => r.kind === 'phantom_intents'))).toEqual([
      { kind: 'phantom_intents', perBattle: 1 },
      { kind: 'phantom_intents', perBattle: 2 },
      { kind: 'phantom_intents', perBattle: 3 },
    ]);
  });

  it('Injury: −10% max HP per level; ≥ 2 locks Body Tempering', () => {
    const at = (injury: number) => frozenRun((d) => void (d.character.afflictions.injury = injury));
    const hp = (injury: number) => deriveCharacterStats(at(injury), content).max_hp;
    expect(hp(1)).toBeLessThan(hp(0));
    expect(hp(2)).toBeLessThan(hp(1));
    const temper: GameCommand = { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'body_tempering', tier: 1, purpose: 'train' } };
    const chore: GameCommand = { type: 'commit_activity', params: { activity: 'sect_chore', chore: 'chore.martial_forms' } };
    expect(reduce(at(1), temper, content).run.pending).toMatchObject({ minigame: 'body_tempering' });
    for (const cmd of [temper, chore]) expect(reduce(at(2), cmd, content).events[0]).toMatchObject({ type: 'denied' });
  });
});
