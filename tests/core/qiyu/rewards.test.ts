/**
 * The three rewards in combat (docs/04 §8.3, docs/08 M7 gate): the Reflected
 * Moon turns an exposed read into a mitigated blow and returns half of it, with
 * a 20% Heart Demon risk; the scabbard answers each Iron Deflect counter with
 * 8 Qi and one cleansed affliction; Tide-Reversal Guard counters Qi strikes in
 * Iron Deflect; the lucky copper adds to the flee odds.
 */
import { describe, expect, it } from 'vitest';
import { fleeChance } from '../../../src/core/combat/player';
import { executeIntent } from '../../../src/core/combat/resolve';
import { applyEffects } from '../../../src/core/rules/effects';
import type { BattleState, CombatantState, IntentId, RunSaveState, Stance } from '../../../src/core/schema';
import { content, draftOf, newRun } from '../../helpers/run';
import { ai, battleOf, env, hero } from '../combat/fixtures';

/** The disciple, given `items` and with `art` as the Counter-Art of `stance`. */
function disciple(stance: Stance, opts: { art?: string; relic?: string } = {}): RunSaveState {
  let run = newRun();
  if (opts.relic) {
    run = applyEffects(run, [{ kind: 'give_item', item: opts.relic as never, qty: 1, source: 'qiyu' }], content).run;
    const d = draftOf(run);
    d.character.loadout.relics[0] = d.inventory.items.find((i) => i.def === opts.relic)!.id;
    run = d;
  }
  if (opts.art) {
    const d = draftOf(run);
    d.character.techniques.push({ technique: opts.art as never, corrupted: false });
    d.character.loadout.stances[stance].counterArt = opts.art as never;
    run = d;
  }
  return run;
}

/** A one-on-one with the bandit, the bandit about to land `intent` on the disciple. */
function exchange(run: RunSaveState, stance: Stance, intent: string, seed = 'jade-0001') {
  const h = hero(run);
  h.stance = stance;
  const foe = ai('enemy.bandit_cultivator', 'enemies', 0);
  const battle: BattleState = battleOf([h, foe]);
  foe.declared = { intent: intent as IntentId, shown: intent as IntentId, targets: ['c.player'], chargeLeft: 0 };
  battle.active = foe.id;
  const e = env(seed);
  executeIntent(battle, e, foe);
  return { battle, e, hero: battle.combatants[0] as CombatantState, foe: battle.combatants[1] as CombatantState };
}

describe('the Reflected Moon Counter (forbidden)', () => {
  it('a heavy blow on Aggressive Strike (exposed) lands mitigated, and half of it returns', () => {
    const bare = exchange(disciple('sword'), 'sword', 'intent.fierce_sabre_cleave');
    const moon = exchange(disciple('sword', { art: 'tech.reflected_moon_counter' }), 'sword', 'intent.fierce_sabre_cleave');
    expect(bare.e.events).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'exposed' }));
    expect(moon.e.events).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'mitigate' }));
    const bareLost = bare.hero.stats.maxHp - bare.hero.hp;
    const moonLost = moon.hero.stats.maxHp - moon.hero.hp;
    expect(moonLost).toBeGreaterThan(0);
    expect(moonLost).toBeLessThan(bareLost);
    const reflected = moon.foe.stats.maxHp - moon.foe.hp;
    expect(reflected).toBe(Math.max(1, Math.round(moonLost * 0.5)));
    expect(bare.foe.hp).toBe(bare.foe.stats.maxHp);
  });

  it('works in every stance against the class that stance is exposed to', () => {
    const exposedTo: Record<Stance, string> = {
      sword: 'intent.fierce_sabre_cleave',
      guard: 'intent.feint_leg_sweep',
      evade: 'intent.yin_qi_palm',
      disrupt: 'intent.talisman_chant',
    };
    for (const [stance, intent] of Object.entries(exposedTo) as [Stance, string][]) {
      const x = exchange(disciple(stance, { art: 'tech.reflected_moon_counter' }), stance, intent);
      expect(x.e.events, stance).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'mitigate' }));
    }
  });

  it('each trigger risks the reflection smiling back: about 20% Heart Demon +1', () => {
    let smiles = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const x = exchange(disciple('sword', { art: 'tech.reflected_moon_counter' }), 'sword', 'intent.fierce_sabre_cleave', `moon-${i}`);
      const hd = x.e.runEffects.filter((r) => r.kind === 'setback' && r.setback === 'heart_demon');
      expect(hd.length).toBeLessThanOrEqual(1);
      smiles += hd.length;
    }
    expect(smiles / N).toBeGreaterThan(0.14);
    expect(smiles / N).toBeLessThan(0.26);
  });
});

describe('the Moon-Drinking Scabbard', () => {
  it('in Iron Deflect, each counter restores 8 Qi and washes off one affliction', () => {
    const run = disciple('guard', { relic: 'item.relic_moon_drinking_scabbard' });
    const h = hero(run);
    expect(h.kit?.counterRiders).toEqual([{ stance: 'guard', restoreQi: 8, cleanseOne: expect.arrayContaining(['poison', 'bleed']) }]);
    const foe = ai('enemy.bandit_cultivator', 'enemies', 0);
    h.stance = 'guard';
    h.qi = 10;
    h.statuses = [
      { status: 'guarded', turns: 2, stacks: 1 },
      { status: 'poison', turns: 3, stacks: 1 },
      { status: 'bleed', turns: 3, stacks: 1 },
    ];
    const battle = battleOf([h, foe]);
    foe.declared = { intent: 'intent.fierce_sabre_cleave' as IntentId, shown: 'intent.fierce_sabre_cleave' as IntentId, targets: ['c.player'], chargeLeft: 0 };
    const e = env();
    executeIntent(battle, e, foe);
    const after = battle.combatants[0]!;
    expect(e.events).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'counter' }));
    // The base counter costs no Qi: all 8 come back.
    expect(after.qi).toBe(18);
    expect(after.statuses.map((s) => s.status)).toEqual(['guarded', 'bleed']);
  });

  it('a disciple without it keeps the old kit (no riders, no flee bonus)', () => {
    const kit = hero(newRun()).kit!;
    expect('counterRiders' in kit).toBe(false);
    expect('fleeBonus' in kit).toBe(false);
  });
});

describe('Tide-Reversal Guard and the lucky copper', () => {
  it('Tide-Reversal Guard turns a Qi strike on Iron Deflect into a counter', () => {
    const bare = exchange(disciple('guard'), 'guard', 'intent.yin_qi_palm');
    const tide = exchange(disciple('guard', { art: 'tech.tide_reversal_guard' }), 'guard', 'intent.yin_qi_palm');
    expect(bare.e.events).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'mitigate' }));
    expect(tide.e.events).toContainEqual(expect.objectContaining({ kind: 'counter', outcome: 'counter' }));
  });

  it('Ren Jiu’s lucky copper adds 15% to flee', () => {
    const plain = hero(newRun());
    const lucky = hero(disciple('sword', { relic: 'item.heirloom_lucky_copper' }));
    expect(lucky.kit?.fleeBonus).toBeCloseTo(0.15, 10);
    const foe = () => ai('enemy.bandit_cultivator', 'enemies', 0);
    const a = fleeChance(battleOf([plain, foe()]), plain);
    const b = fleeChance(battleOf([lucky, foe()]), lucky);
    expect(b - a).toBeCloseTo(0.15, 10);
  });
});
