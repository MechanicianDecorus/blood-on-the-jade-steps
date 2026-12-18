/**
 * M3 gate (docs/08): the Conditional Turn-Based timeline (docs/05 §2) —
 * TIMELINE_BASE 10,000, delay = round(BASE × delayMult / speed), ties to
 * allies → slot → id, hasten/delay never reach the present, and the HUD's
 * projection agrees with what actually happens.
 */
import { describe, expect, it } from 'vitest';
import { TIMELINE_BASE } from '../../../src/core/constants';
import { addStatus } from '../../../src/core/combat/stats';
import {
  advance,
  initialNextActAt,
  nextActor,
  projectTimeline,
  shiftTimeline,
  tieOrder,
  turnDelay,
} from '../../../src/core/combat/timeline';
import { runUntilInput } from '../../../src/core/combat/turn';
import type { BattleState, CombatantState } from '../../../src/core/schema';
import { newRun } from '../../helpers/run';
import { ai, battleOf, env, hero } from './fixtures';

function withSpeed(c: CombatantState, speed: number): CombatantState {
  c.stats = { ...c.stats, speed };
  return c;
}

/** Steps the bare timeline (no actions): who acts, in order, for `turns` turns. */
function order(battle: BattleState, turns: number, delayMult = 1): string[] {
  const out: string[] = [];
  for (let i = 0; i < turns; i++) {
    const c = nextActor(battle);
    if (!c) break;
    battle.clock = c.nextActAt;
    battle.active = c.id;
    out.push(c.id);
    advance(battle, c, delayMult);
  }
  return out;
}

describe('timeline arithmetic', () => {
  it('uses TIMELINE_BASE 10,000 and rounds to whole ticks', () => {
    expect(TIMELINE_BASE).toBe(10_000);
    expect(turnDelay(20, 1)).toBe(500);
    expect(turnDelay(18, 1)).toBe(556);
    expect(turnDelay(18, 0.6)).toBe(333); // wait
    expect(turnDelay(24, 1.3)).toBe(542); // a slow technique
    expect(turnDelay(0, 1)).toBe(10_000); // speed floors at 1
    expect(turnDelay(1e9, 1)).toBe(1); // never zero
    expect(initialNextActAt(20, 2)).toBe(502);
  });

  it('breaks ties allies first, then by slot, then by id', () => {
    const a0 = { id: 'c.player', side: 'allies', slot: 0 } as const;
    const a1 = { id: 'c.a1', side: 'allies', slot: 1 } as const;
    const e0 = { id: 'c.e0', side: 'enemies', slot: 0 } as const;
    const sorted = [e0, a1, a0].sort(tieOrder).map((c) => c.id);
    expect(sorted).toEqual(['c.player', 'c.a1', 'c.e0']);
  });
});

describe('turn order on the timeline', () => {
  it('a combatant twice as fast acts twice as often', () => {
    const fast = withSpeed(ai('enemy.bandit_cultivator', 'enemies', 0), 24);
    const slow = withSpeed(ai('enemy.moss_back_boar', 'allies', 1), 12);
    const battle = battleOf([slow, fast]);
    const seq = order(battle, 9);
    expect(seq.filter((id) => id === fast.id)).toHaveLength(6);
    expect(seq.filter((id) => id === slow.id)).toHaveLength(3);
    expect(battle.clock).toBe(fast.nextActAt - turnDelay(24, 1));
  });

  it('equal speeds alternate with the ally first', () => {
    const e = withSpeed(ai('enemy.bandit_cultivator', 'enemies', 0), 20);
    const a = withSpeed(ai('enemy.moss_back_boar', 'allies', 0), 20);
    const battle = battleOf([e, a]);
    expect(order(battle, 4)).toEqual([a.id, e.id, a.id, e.id]);
  });

  it('slowed stretches the step by ×1.25', () => {
    const c = withSpeed(ai('enemy.bandit_cultivator', 'enemies', 0), 20);
    const battle = battleOf([c]);
    battle.clock = c.nextActAt;
    battle.active = c.id;
    const before = c.nextActAt;
    addStatus(c, 'slowed', 2);
    advance(battle, c, 1);
    expect(c.nextActAt - before).toBe(625);
  });

  it('hasten and delay never move anyone to or before the present', () => {
    const a = withSpeed(ai('enemy.moss_back_boar', 'allies', 0), 20);
    const e = withSpeed(ai('enemy.bandit_cultivator', 'enemies', 0), 10);
    const battle = battleOf([a, e]);
    battle.clock = a.nextActAt;
    battle.active = a.id;
    shiftTimeline(battle, e, -100_000);
    expect(e.nextActAt).toBe(battle.clock + 1);
    shiftTimeline(battle, e, 300);
    expect(e.nextActAt).toBe(battle.clock + 301);
    // On the acting combatant a shift waits in `tempo` until its turn advances.
    shiftTimeline(battle, a, 200);
    expect(a.tempo).toBe(200);
    const at = a.nextActAt;
    advance(battle, a, 1);
    expect(a.nextActAt).toBe(at + 500 + 200);
    expect(a.tempo).toBe(0);
  });
});

describe('projectTimeline (the HUD initiative strip)', () => {
  it('agrees with the order the timeline actually produces', () => {
    const run = newRun();
    const p = hero(run);
    const foes = [ai('enemy.bandit_cultivator', 'enemies', 0), ai('enemy.alley_needle_assassin', 'enemies', 3)];
    const battle = battleOf([p, ...foes]);
    const projected = projectTimeline(battle, 8).map((t) => t.id);
    expect(order(structuredClone(battle), 8)).toEqual(projected);
  });

  it('previews a lighter action (wait 0.6) bringing the next turn forward', () => {
    const battle = battleOf([hero(newRun()), ai('enemy.rival_zhao_tiehan', 'enemies', 0)]);
    const e = env();
    runUntilInput(battle, e);
    expect(battle.phase).toBe('awaiting_command');
    expect(battle.active).toBe('c.player');
    const mine = (mult: number) => projectTimeline(battle, 8, mult).find((t) => t.id === 'c.player')?.at ?? Infinity;
    expect(mine(0.6)).toBeLessThan(mine(1));
    expect(mine(1)).toBeLessThan(mine(1.3));
    // The acting combatant is never listed for the turn it is taking now.
    expect(projectTimeline(battle, 8).every((t) => t.at > battle.clock)).toBe(true);
  });
});
