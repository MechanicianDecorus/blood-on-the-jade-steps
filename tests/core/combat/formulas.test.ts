/**
 * M3 gate (docs/08): combat formulas with golden values (docs/05 §3–§6) —
 * damage, Wu Xing (incl. root affinity and weakness), counter outcomes,
 * pierce-guard, posture and Stagger, Counter-Art upgrades (and the forbidden
 * art's exception), affliction rules, Flow and every status effect.
 */
import { describe, expect, it } from 'vitest';
import { computeHit, chainsFlow, elementMultiplierVs, postureHit, rawDamage, resolveOutcome, type HitSpec } from '../../../src/core/combat/formulas';
import { shiftCost } from '../../../src/core/combat/player';
import { applyEffects, applyStatus, dealDamage } from '../../../src/core/combat/resolve';
import { addStatus, effectiveStats, flowMult, statusStacks } from '../../../src/core/combat/stats';
import { endOfTurn, runUntilInput } from '../../../src/core/combat/turn';
import { createRegistry } from '../../../src/core/content/registry';
import { STATUS_IDS, type ContentDB, type TechniqueDef } from '../../../src/core/schema';
import { content, newRun } from '../../helpers/run';
import { ai, battleOf, env, hero } from './fixtures';

const SPEC: HitSpec = { power: 30, element: 'none', scaling: 'attack', pierceGuard: false, outcome: null, counter: false, technique: false, powerMult: 1 };
const MID = 0.5; // variance roll → ×1.00

describe('damage', () => {
  it('power × (1 + atk/50) × 50/(50 + def)', () => {
    expect(rawDamage(30, 28, 14)).toBeCloseTo(36.5625, 10);
    expect(rawDamage(30, 0, 0)).toBe(30);
    expect(rawDamage(30, 28, -5)).toBeCloseTo(30 * 1.56, 10); // negative defense floors at 0
  });

  it('golden hits between enemy profiles, with Wu Xing', () => {
    const bandit = ai('enemy.bandit_cultivator', 'enemies', 0); // metal, attack 28
    const boar = ai('enemy.moss_back_boar', 'enemies', 1); // wood, defense 12
    expect(computeHit(content, bandit, boar, SPEC, MID)).toMatchObject({ damage: 38, posture: 19 });
    expect(computeHit(content, bandit, boar, { ...SPEC, element: 'metal' }, MID)).toMatchObject({ damage: 47, posture: 24 }); // metal overcomes wood ×1.25
    expect(computeHit(content, boar, bandit, { ...SPEC, element: 'wood' }, MID)).toMatchObject({ damage: 29, posture: 15 }); // wood vs metal ×0.8
    // Variance spans ×0.95 … ×1.05.
    expect(computeHit(content, bandit, boar, SPEC, 0).damage).toBe(36);
    expect(computeHit(content, bandit, boar, SPEC, 0.999).damage).toBe(40);
  });

  it('multi-element defenders take the least favourable multiplier', () => {
    expect(elementMultiplierVs('fire', ['metal'])).toBe(1.25);
    expect(elementMultiplierVs('metal', ['fire'])).toBe(0.8);
    expect(elementMultiplierVs('metal', ['water', 'wood'])).toBe(1);
    expect(elementMultiplierVs('none', ['wood'])).toBe(1);
    expect(elementMultiplierVs('lightning', ['earth'])).toBe(1.25); // a variant attacks as its parent (lightning → wood)
    expect(elementMultiplierVs('ice', ['fire'])).toBe(1.25); // ice → water
  });

  it('the protagonist: root affinity on its own elements, weakness to what overcomes them', () => {
    const h = hero(newRun()); // dual root water/wood, opening stance guard
    const zhao = ai('enemy.rival_zhao_tiehan', 'enemies', 0); // earth
    const qi = { ...SPEC, scaling: 'qi_attack', technique: true } as const;
    expect(computeHit(content, h, zhao, { ...qi, element: 'wood' }, MID)).toMatchObject({ damage: 52, posture: 27 }); // ×1.25 × affinity 1.15
    expect(computeHit(content, h, zhao, { ...qi, element: 'fire' }, MID)).toMatchObject({ damage: 31, posture: 16 }); // off-root ×0.85
    const bandit = ai('enemy.bandit_cultivator', 'enemies', 1);
    expect(computeHit(content, bandit, h, SPEC, MID).damage).toBe(39);
    expect(computeHit(content, bandit, h, { ...SPEC, element: 'metal' }, MID).damage).toBe(43); // metal overcomes wood: weakness ×1.1
  });
});

describe('counter outcomes, posture and Stagger', () => {
  const h = hero(newRun());
  const zhao = ai('enemy.rival_zhao_tiehan', 'enemies', 0);
  const heavy = { ...SPEC, power: 40 };

  it('scales damage and posture by the outcome', () => {
    expect(computeHit(content, zhao, h, { ...heavy, outcome: 'counter' }, MID)).toMatchObject({ damage: 0, posture: 0 });
    expect(computeHit(content, zhao, h, { ...heavy, outcome: 'mitigate' }, MID)).toMatchObject({ damage: 28, posture: 15 });
    expect(computeHit(content, zhao, h, { ...heavy, outcome: 'neutral' }, MID)).toMatchObject({ damage: 56, posture: 29 });
    expect(computeHit(content, zhao, h, { ...heavy, outcome: 'exposed' }, MID)).toMatchObject({ damage: 84, posture: 57 });
  });

  it('pierceGuard strips the guard stance: defense bonus gone, mitigation only ×0.75', () => {
    expect(computeHit(content, zhao, h, { ...heavy, outcome: 'mitigate', pierceGuard: true }, MID)).toMatchObject({ damage: 43, posture: 15 });
  });

  it('a Staggered defender takes +50%; guarded takes ×0.7', () => {
    const t = ai('enemy.moss_back_boar', 'enemies', 1);
    const base = computeHit(content, zhao, t, SPEC, MID);
    addStatus(t, 'stagger', 1);
    expect(computeHit(content, zhao, t, SPEC, MID).neutral).toBeCloseTo(base.neutral * 1.5, 9);
    const g = ai('enemy.moss_back_boar', 'enemies', 2);
    addStatus(g, 'guarded', 2);
    expect(computeHit(content, zhao, g, SPEC, MID).damage).toBe(Math.round(base.neutral * 0.7));
  });

  it('explicit posture damage scales with the outcome', () => {
    expect(postureHit(content, zhao, 20, 'exposed')).toBe(40);
    expect(postureHit(content, zhao, 20, 'mitigate')).toBe(10);
    expect(postureHit(content, zhao, 20, 'counter')).toBe(0);
  });

  it('breaking posture Staggers: status, event, and the declared intent is cancelled', () => {
    const boar = ai('enemy.moss_back_boar', 'enemies', 0);
    const battle = battleOf([hero(newRun()), boar]);
    boar.declared = { intent: 'intent.tusk_charge', shown: 'intent.tusk_charge', targets: ['c.player'], chargeLeft: 1 };
    const e = env();
    dealDamage(battle, e, boar, 1, boar.posture, 'none');
    expect(boar.posture).toBe(0);
    expect(statusStacks(boar, 'stagger')).toBe(1);
    expect(boar.declared).toBeNull();
    expect(e.events.map((x) => x.kind)).toEqual(['damage', 'posture_broken', 'interrupted']);
  });
});

describe('Counter-Arts and affliction rules on the outcome', () => {
  function withArt(art: string | null, stance: 'guard' | 'evade' = 'guard') {
    const h = hero(newRun());
    h.stance = stance;
    h.kit!.stances[stance].counterArt = art as never;
    return h;
  }

  it('follows the counter matrix without an art', () => {
    const h = withArt(null);
    expect(resolveOutcome(content, h, 'heavy').outcome).toBe('counter');
    expect(resolveOutcome(content, h, 'feint').outcome).toBe('exposed');
    expect(resolveOutcome(content, h, 'qi').outcome).toBe('mitigate');
    expect(resolveOutcome(content, ai('enemy.moss_back_boar', 'enemies', 0), 'heavy').outcome).toBe('neutral'); // no stance
  });

  it('upgrades the classes an art answers from mitigate/neutral to counter, never exposed', () => {
    const art = content.techniques.get('tech.iron_brace_riposte');
    const h = withArt(art.id);
    for (const cls of ['heavy', 'feint', 'qi', 'chant', 'strike'] as const) {
      const base = content.counterMatrix[cls].guard;
      const expected = art.answers?.includes(cls) && (base === 'mitigate' || base === 'neutral') ? 'counter' : base;
      expect(resolveOutcome(content, h, cls)).toEqual({ outcome: expected, forbidden: false });
    }
    expect(resolveOutcome(content, h, 'feint').outcome).toBe('exposed');
  });

  it('the forbidden reflected-moon art alone turns exposed into mitigate, and never makes a counter', () => {
    const forbidden = content.techniques.get('tech.reflected_moon_counter');
    expect(forbidden.tags).toContain('forbidden');
    const h = withArt(forbidden.id);
    expect(resolveOutcome(content, h, 'feint')).toEqual({ outcome: 'mitigate', forbidden: true }); // guard is exposed to feints
    expect(resolveOutcome(content, h, 'heavy')).toEqual({ outcome: 'counter', forbidden: false }); // the stance's own counter
    expect(resolveOutcome(content, h, 'qi')).toEqual({ outcome: 'mitigate', forbidden: false }); // no upgrade
    expect(resolveOutcome(content, h, 'strike')).toEqual({ outcome: 'mitigate', forbidden: false });
    // A forged copy that is not tagged forbidden is an ordinary art: it cannot touch an exposed read.
    const plain: TechniqueDef = { ...forbidden, id: 'tech.plain_moon', tags: [] };
    const db: ContentDB = { ...content, techniques: createRegistry('techniques', [...content.techniques.all, plain]) };
    expect(resolveOutcome(db, withArt(plain.id), 'feint').outcome).toBe('exposed');
  });

  it('two fractured arm/leg meridians downgrade counters to mitigate', () => {
    const h = withArt(null);
    h.rules = [{ kind: 'downgrade_counter', stance: 'guard' }];
    expect(resolveOutcome(content, h, 'heavy').outcome).toBe('mitigate');
  });

  it('wires affliction rules into the protagonist', () => {
    const run = newRun();
    run.character.afflictions.qiDeviation = 100;
    run.character.afflictions.toxicity = 95;
    run.character.afflictions.heartDemon = 3;
    for (const m of ['lung', 'large_intestine', 'stomach', 'spleen'] as const) run.character.meridians[m] = 'fractured';
    const h = hero(run);
    const kinds = new Set(h.rules.map((r) => r.kind));
    expect(h.rules).toContainEqual({ kind: 'downgrade_counter', stance: 'guard' }); // two fractured arm channels
    expect(h.rules).toContainEqual({ kind: 'downgrade_counter', stance: 'evade' }); // two fractured leg channels
    expect(resolveOutcome(content, { ...h, stance: 'guard' }, 'heavy').outcome).toBe('mitigate');
    expect(kinds.has('shift_backlash')).toBe(true);
    expect(kinds.has('max_qi_mult')).toBe(true);
    expect(kinds.has('phantom_intents')).toBe(true);
    expect(h.stats.maxQi).toBeLessThan(hero(newRun()).stats.maxQi);
  });
});

describe('Flow (docs/05 §5)', () => {
  it('chains along the generating cycle; mottled roots chain either way', () => {
    const h = hero(newRun());
    expect(chainsFlow(h, 'wood', 'fire')).toBe(true);
    expect(chainsFlow(h, 'fire', 'wood')).toBe(false);
    expect(chainsFlow(h, null, 'fire')).toBe(false);
    h.kit = { ...h.kit!, rootGrade: 'mottled' };
    expect(chainsFlow(h, 'fire', 'wood')).toBe(true);
  });

  it('+10% per stack up to 3; tri roots +20%', () => {
    const h = hero(newRun());
    h.flow = 2;
    expect(flowMult(h)).toBeCloseTo(1.2, 10);
    h.flow = 5;
    expect(flowMult(h)).toBeCloseTo(1.3, 10);
    h.kit = { ...h.kit!, rootGrade: 'tri' };
    expect(flowMult(h)).toBeCloseTo(1.6, 10);
  });
});

describe('statuses: all ten do something', () => {
  it('the status list is the one the engine implements', () => {
    expect([...STATUS_IDS].sort()).toEqual(['bleed', 'burn', 'chill', 'focused', 'guarded', 'poison', 'sealed', 'shock', 'slowed', 'stagger']);
  });

  it('bleed, poison and burn tick at the start of the turn; poison stacks to 3', () => {
    const boar = ai('enemy.moss_back_boar', 'enemies', 0); // 210 HP
    const battle = battleOf([boar]);
    battle.combatants.push(hero(newRun()));
    battle.combatants[1]!.defeated = false;
    for (let i = 0; i < 5; i++) addStatus(boar, 'poison', 3);
    expect(statusStacks(boar, 'poison')).toBe(3);
    addStatus(boar, 'bleed', 2);
    addStatus(boar, 'burn', 2);
    battle.combatants[1]!.nextActAt = 1e9;
    const e = env();
    runUntilInput(battle, e);
    const ticks = e.events.filter((x) => x.kind === 'damage').slice(0, 3).map((x) => (x.kind === 'damage' ? x.amount : 0));
    expect(ticks).toEqual([8, 19, 11]); // bleed 4%, poison 3% × 3, burn 5%
  });

  it('burn cuts healing to 80%; chill delays and slows; shock taxes shifts', () => {
    const h = hero(newRun());
    const battle = battleOf([h, ai('enemy.moss_back_boar', 'enemies', 0)]);
    const e = env();
    h.hp = 40;
    addStatus(h, 'burn', 2);
    applyEffects(battle, e, { user: h, targets: [h], rule: 'self', outcome: null, technique: true, counter: false, powerMult: 1 }, [{ kind: 'heal', amount: 50 }]);
    expect(h.hp).toBe(80);
    const at = h.nextActAt;
    const speed = effectiveStats(h).speed;
    applyStatus(battle, e, h, 'chill', 2);
    expect(h.nextActAt).toBe(at + 100);
    expect(effectiveStats(h).speed).toBe(Math.round(speed * 0.9));
    // The first shift of a turn is free, later ones cost 8 Qi; shock adds 8.
    h.kit = { ...h.kit!, weaponKind: null };
    expect(shiftCost(battle, h)).toBe(0);
    addStatus(h, 'shock', 1);
    expect(shiftCost(battle, h)).toBe(8);
    battle.shiftsThisTurn = 1;
    expect(shiftCost(battle, h)).toBe(16);
    // A dagger grants a second free shift on every other turn.
    h.kit = { ...h.kit, weaponKind: 'dagger' };
    expect([0, 1, 2].map((t) => ((h.turnsTaken = t), shiftCost(battle, h)))).toEqual([8, 16, 8]);
  });

  it('statuses count down at the end of their holder’s turn', () => {
    const h = hero(newRun());
    addStatus(h, 'focused', 2);
    addStatus(h, 'sealed', 1);
    endOfTurn(h);
    expect(h.statuses.map((s) => s.status)).toEqual(['focused']);
    endOfTurn(h);
    expect(h.statuses).toEqual([]);
  });
});
