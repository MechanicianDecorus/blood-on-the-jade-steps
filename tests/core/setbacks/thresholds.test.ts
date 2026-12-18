/**
 * Setback thresholds (docs/04 §6): Toxic Collapse at 100, Qi Deviation fatal at
 * 4, injury past 3, the Heart-Demon Tribulation at 5 stacks, and the limb rules
 * of fractured meridians (≥ 2 arm / leg channels lock Guard / Evade counters).
 */
import { describe, expect, it } from 'vitest';
import { resolveOutcome } from '../../../src/core/combat/formulas';
import { afflictionRules, protagonistCombatant } from '../../../src/core/combat/setup';
import { applyEffects } from '../../../src/core/rules/effects';
import { reduce } from '../../../src/core/run/reduce';
import type { DomainEvent, GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, frozenRun } from '../../helpers/run';

const BREAKTHROUGH: GameCommand = {
  type: 'commit_activity',
  params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'breakthrough' },
};

describe('fatal and collapse thresholds', () => {
  it('Toxic Collapse at 100: injury +2, Qi Deviation +1, toxicity back to 80', () => {
    const run = frozenRun((d) => void (d.character.afflictions.toxicity = 95));
    const { run: out, events } = applyEffects(run, [{ kind: 'setback', setback: 'pill_toxicity', amount: 10, cause: 'test' }], content);
    expect(out.character.afflictions).toMatchObject({ toxicity: 80, injury: 2, qiDeviation: 1 });
    expect(events.filter((e) => e.type === 'setback').map((e) => (e as { setback: string }).setback)).toEqual([
      'pill_toxicity',
      'injury',
      'qi_deviation',
    ]);
    expect(out.ended).toBeNull();
  });

  it('Qi Deviation 4 and injury past 3 cripple', () => {
    const qd = applyEffects(frozenRun((d) => void (d.character.afflictions.qiDeviation = 3)), [{ kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'test' }], content);
    expect(qd.run.ended).toMatchObject({ kind: 'crippled' });
    const hurt = applyEffects(frozenRun((d) => void (d.character.afflictions.injury = 3)), [{ kind: 'setback', setback: 'injury', amount: 1, cause: 'test' }], content);
    expect(hurt.run.ended).toMatchObject({ kind: 'crippled' });
  });
});

function bottleneck(heartDemon: number): RunSaveState {
  return frozenRun((d) => {
    d.character.cultivation.layer = 3;
    d.character.cultivation.atBottleneck = true;
    d.character.cultivation.progress = 220;
    d.character.afflictions.heartDemon = heartDemon;
  });
}

/** Drive the battle with `wait` until it ends, after arranging its combatants. */
function fightOut(run: RunSaveState, arrange: (d: RunSaveState) => void): { run: RunSaveState; events: DomainEvent[] } {
  const draft = structuredClone(run);
  arrange(draft);
  let cur = deepFreeze(draft);
  const events: DomainEvent[] = [];
  for (let i = 0; i < 200 && cur.battle; i++) {
    const hero = cur.battle.combatants.find((c) => c.side === 'allies');
    const foe = cur.battle.combatants.find((c) => c.side === 'enemies' && c.hp > 0);
    const cmd: GameCommand = { type: 'battle', command: foe && hero ? { kind: 'basic_attack', target: foe.id } : { kind: 'wait' } };
    let r = reduce(cur, cmd, content);
    if (r.events[0]?.type === 'denied') r = reduce(cur, { type: 'battle', command: { kind: 'wait' } }, content);
    events.push(...r.events);
    cur = deepFreeze(r.run);
  }
  return { run: cur, events };
}

describe('the Heart-Demon Tribulation (5 stacks)', () => {
  it('replaces the breakthrough at 5 stacks, and only then', () => {
    expect(reduce(bottleneck(4), BREAKTHROUGH, content).run).toMatchObject({ pending: { minigame: 'meridian_circulation' }, battle: null });
    const trial = reduce(bottleneck(5), BREAKTHROUGH, content);
    expect(trial.run.pending).toBeNull();
    expect(trial.run.battle).toMatchObject({ encounter: 'enc.heart_demon_tribulation', closesSlot: 'cultivate' });
    expect(trial.events.map((e) => e.type)).toContain('battle_started');
    expect(reduce(trial.run, { type: 'battle', command: { kind: 'flee' } }, content).events[0]).toMatchObject({ type: 'denied' });
  });

  it('victory breaks through and quiets the demon; the slot closes', () => {
    const trial = reduce(bottleneck(5), BREAKTHROUGH, content).run;
    const won = fightOut(trial, (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.hp = 1;
    });
    expect(won.events).toContainEqual({ type: 'battle_ended', outcome: 'victory' });
    expect(won.run.character.cultivation).toMatchObject({ layer: 4, atBottleneck: false });
    expect(won.run.character.afflictions.heartDemon).toBe(3);
    expect(won.run.calendar.slot).toBe(1);
    expect(won.run.stats.slotsByActivity.cultivate).toBe(1);
  });

  it('defeat cripples', () => {
    const trial = reduce(bottleneck(5), BREAKTHROUGH, content).run;
    const lost = fightOut(trial, (d) => {
      for (const c of d.battle?.combatants ?? []) if (c.side === 'allies') c.hp = 1;
      for (const c of d.battle?.combatants ?? []) if (c.side === 'enemies') c.stats = { ...c.stats, attack: 999, qiAttack: 999 };
    });
    expect(lost.events).toContainEqual({ type: 'battle_ended', outcome: 'defeat' });
    expect(lost.run.ended).toMatchObject({ kind: 'crippled' });
  });
});

describe('limb rules of fractured meridians', () => {
  const fractured = (...ms: ('lung' | 'large_intestine' | 'heart' | 'stomach' | 'spleen' | 'bladder')[]) =>
    frozenRun((d) => {
      for (const m of ms) d.character.meridians[m] = 'fractured';
    });

  it('two fractured leg channels lock the Evade counter; arm ones the Guard counter and technique power', () => {
    expect(afflictionRules(fractured('stomach'), content)).toEqual([]);
    expect(afflictionRules(fractured('stomach', 'spleen'), content)).toContainEqual({ kind: 'downgrade_counter', stance: 'evade' });
    const arms = afflictionRules(fractured('lung', 'large_intestine'), content);
    expect(arms).toContainEqual({ kind: 'downgrade_counter', stance: 'guard' });
    expect(arms).toContainEqual({ kind: 'technique_power_mult', mult: 0.9 });
  });

  it('a downgraded counter mitigates instead (Guard vs heavy, Evade vs feint)', () => {
    for (const [stance, cls, run] of [
      ['evade', 'feint', fractured('stomach', 'spleen')],
      ['guard', 'heavy', fractured('lung', 'large_intestine')],
    ] as const) {
      const healthy = { ...protagonistCombatant(frozenRun(), content), stance };
      const lamed = { ...protagonistCombatant(run, content), stance };
      expect(resolveOutcome(content, healthy, cls).outcome).toBe('counter');
      expect(resolveOutcome(content, lamed, cls).outcome).toBe('mitigate');
    }
  });
});
