/**
 * M3 gate (docs/08): the engine is party-ready (docs/05 §8) — 2 allies vs 3
 * enemies in formation, every TargetRule, and the AllyBrain hooks
 * (onAllyTargeted → redirect, onIntentDeclared → reveal, onAllyCountered →
 * hasten) — with zero battle invariant errors.
 */
import { describe, expect, it } from 'vitest';
import { pickTargets } from '../../../src/core/combat/ai';
import type { AllyBrain } from '../../../src/core/combat/env';
import { battleInvariantErrors } from '../../../src/core/combat/invariants';
import { executeIntent } from '../../../src/core/combat/resolve';
import { living } from '../../../src/core/combat/stats';
import { declare } from '../../../src/core/combat/turn';
import type { BattleCommand, BattleState, CombatantId, IntentId } from '../../../src/core/schema';
import { newRun } from '../../helpers/run';
import { ai, battleOf, env, hero, play } from './fixtures';

/** Disciple + Zhao (ally, slot 1) vs bandit (0), enforcer (1) and needle assassin (back row, 3). */
function party(seed = 'jade-0001', phantoms = 0): BattleState {
  return battleOf(
    [
      hero(newRun({ seed })),
      ai('enemy.rival_zhao_tiehan', 'allies', 1, 5),
      ai('enemy.bandit_cultivator', 'enemies', 0),
      ai('enemy.inner_court_enforcer', 'enemies', 1),
      ai('enemy.alley_needle_assassin', 'enemies', 3),
    ],
    phantoms,
  );
}

const ZHAO = 'c.a1';

function declareOn(battle: BattleState, actor: string, intent: string, target: CombatantId = 'c.player'): void {
  const c = battle.combatants.find((x) => x.id === actor)!;
  c.declared = { intent: intent as IntentId, shown: intent as IntentId, targets: [target], chargeLeft: 0 };
  c.nextActAt = Math.min(...battle.combatants.map((x) => x.nextActAt)); // its turn comes first
  battle.clock = c.nextActAt;
  battle.active = c.id;
}

describe('formation and target rules', () => {
  it('starts valid: unique slots within the formation', () => {
    const battle = party();
    expect(battleInvariantErrors(battle)).toEqual([]);
    expect(living(battle, 'allies').map((c) => c.id)).toEqual(['c.player', ZHAO]);
    expect(living(battle, 'enemies').map((c) => c.slot)).toEqual([0, 1, 3]);
  });

  it('resolves every TargetRule', () => {
    const battle = party();
    const [p, zhao, bandit] = battle.combatants;
    expect(pickTargets(battle, p!, 'self', null)).toEqual(['c.player']);
    expect(pickTargets(battle, p!, 'all_enemies', null)).toEqual(['c.e0', 'c.e1', 'c.e3']);
    expect(pickTargets(battle, p!, 'front_row_enemies', null)).toEqual(['c.e0', 'c.e1']); // slot 3 is the back row
    expect(pickTargets(battle, p!, 'all_allies', null)).toEqual(['c.player', ZHAO]);
    expect(pickTargets(battle, p!, 'single_enemy', null, ['c.e3'])).toEqual(['c.e3']);
    expect(pickTargets(battle, p!, 'single_enemy', null, ['c.player'])).toEqual([]); // not a foe
    zhao!.hp = 10;
    expect(pickTargets(battle, p!, 'single_ally', null)).toEqual([ZHAO]); // the most hurt ally
    expect(pickTargets(battle, p!, 'single_ally', null, ['c.player'])).toEqual(['c.player']);
    // Enemy AI singles out the protagonist.
    expect(pickTargets(battle, bandit!, 'single_enemy', env().rng)).toEqual(['c.player']);
    // With the front row down, the back row is the front.
    for (const c of battle.combatants.filter((x) => x.side === 'enemies' && x.slot < 3)) c.defeated = true;
    expect(pickTargets(battle, p!, 'front_row_enemies', null)).toEqual(['c.e3']);
  });
});

describe('ally reactions (AllyBrain)', () => {
  it('onAllyTargeted → redirect: the ally takes the blow meant for the disciple', () => {
    const battle = party();
    const seen: string[] = [];
    const brain: AllyBrain = {
      onAllyTargeted: (_b, self, ally, attacker, intent) => (seen.push(`${self.id}<${ally.id}<${attacker.id}:${intent.id}`), { kind: 'redirect' }),
    };
    const e = env('jade-0001', { [ZHAO]: brain });
    battle.combatants[0]!.stance = 'sword'; // heavy vs sword would be exposed
    declareOn(battle, 'c.e0', 'intent.fierce_sabre_cleave');
    const zhao = battle.combatants[1]!;
    const before = { hero: battle.combatants[0]!.hp, zhao: zhao.hp };
    executeIntent(battle, e, battle.combatants[2]!);
    expect(seen).toEqual([`${ZHAO}<c.player<c.e0:intent.fierce_sabre_cleave`]);
    expect(battle.combatants[0]!.hp).toBe(before.hero);
    expect(zhao.hp).toBeLessThan(before.zhao);
    const hit = e.events.flatMap((x) => (x.kind === 'damage' ? [x.target] : []));
    expect(hit.length).toBeGreaterThan(0);
    expect(new Set(hit)).toEqual(new Set([ZHAO]));
    expect(battleInvariantErrors(battle)).toEqual([]);
  });

  it('onAllyCountered → hasten: a guard counter brings the ally forward', () => {
    const battle = party();
    const brain: AllyBrain = { onAllyCountered: () => ({ kind: 'hasten', ticks: 150 }) };
    const e = env('jade-0001', { [ZHAO]: brain });
    battle.combatants[0]!.stance = 'guard'; // heavy vs guard → counter
    declareOn(battle, 'c.e0', 'intent.fierce_sabre_cleave');
    const zhao = battle.combatants[1]!;
    const at = zhao.nextActAt;
    executeIntent(battle, e, battle.combatants[2]!);
    expect(e.events.some((x) => x.kind === 'counter' && x.outcome === 'counter' && x.defender === 'c.player')).toBe(true);
    expect(zhao.nextActAt).toBe(Math.max(battle.clock + 1, at - 150));
  });

  it('onIntentDeclared → reveal: an ally strips the phantom from a telegraph', () => {
    let phantoms = 0;
    let revealed = 0;
    for (let i = 1; i <= 60; i++) {
      const seed = `jade-${String(i).padStart(4, '0')}`;
      for (const withBrain of [false, true]) {
        const battle = party('jade-0001', 99);
        const brain: AllyBrain = { onIntentDeclared: (_b, _self, declarer) => (declarer.side === 'enemies' ? { kind: 'reveal' } : null) };
        const e = env(seed, withBrain ? { [ZHAO]: brain } : undefined);
        const bandit = battle.combatants[2]!;
        declare(battle, e, bandit);
        const decl = bandit.declared!;
        if (!withBrain && decl.shown !== decl.intent) phantoms++;
        if (withBrain) {
          expect(decl.shown).toBe(decl.intent);
          if (e.events.some((x) => x.kind === 'phantom_revealed')) revealed++;
        }
      }
    }
    expect(phantoms).toBeGreaterThan(0);
    expect(revealed).toBeGreaterThan(0);
  });
});

describe('whole 2v3 battles', () => {
  const policy = (b: BattleState): BattleCommand => {
    const foe = living(b, 'enemies')[0];
    return foe ? { kind: 'basic_attack', target: foe.id } : { kind: 'wait' };
  };
  const loyal: AllyBrain = {
    onAllyTargeted: (_b, self) => (self.hp > self.stats.maxHp / 2 ? { kind: 'redirect' } : null),
    onAllyCountered: () => ({ kind: 'hasten', ticks: 100 }),
    onIntentDeclared: () => ({ kind: 'reveal' }),
  };

  it('play to a verdict over 40 seeds with zero invariant errors', () => {
    const outcomes: Record<string, number> = {};
    for (let i = 1; i <= 40; i++) {
      const seed = `party-${i}`;
      const battle = party('jade-0001', 2);
      const e = env(seed, { [ZHAO]: loyal });
      expect(play(battle, e, policy)).toEqual([]);
      expect(['victory', 'defeat', 'fled']).toContain(battle.phase);
      outcomes[battle.phase] = (outcomes[battle.phase] ?? 0) + 1;
      // Every combatant acted or fell; the AI ally fought on its own turns.
      expect(e.events.some((x) => x.kind === 'intent_executed' && x.actor === ZHAO)).toBe(true);
    }
    expect(Object.keys(outcomes).length).toBeGreaterThan(0);
  });

  it('is deterministic per seed', () => {
    const run = () => {
      const battle = party();
      const e = env('party-det', { [ZHAO]: loyal });
      play(battle, e, policy);
      return { battle, events: e.events };
    };
    expect(run()).toEqual(run());
  });
});
