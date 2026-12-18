/**
 * Shared fixtures for the M3 combat tests (docs/05): combatants built from the
 * real ContentDB, a recording CombatEnv and a battle driver.
 */
import { battleInvariantErrors } from '../../../src/core/combat/invariants';
import { activePlayer, playerCommand } from '../../../src/core/combat/player';
import { aiCombatant, newBattle, protagonistCombatant } from '../../../src/core/combat/setup';
import type { AllyBrain, CombatEnv } from '../../../src/core/combat/env';
import { runUntilInput } from '../../../src/core/combat/turn';
import { Rng } from '../../../src/core/rng/prng';
import type { BattleCommand, BattleEvent, BattleState, CombatantId, CombatantState, Effect, EnemyId, RunSaveState, Side } from '../../../src/core/schema';
import { content } from '../../helpers/run';

export interface Recorder extends CombatEnv {
  readonly events: BattleEvent[];
  readonly runEffects: Effect[];
}

export function env(seed = 'jade-0001', brains?: Partial<Record<CombatantId, AllyBrain>>): Recorder {
  const events: BattleEvent[] = [];
  const runEffects: Effect[] = [];
  return {
    content,
    rng: Rng.fromSeed(seed),
    emit: (e) => events.push(e),
    runEffect: (e) => runEffects.push(e),
    brains,
    events,
    runEffects,
  };
}

/** An AI combatant from an enemy profile, at its own layer unless given. */
export function ai(enemy: string, side: Side, slot: number, layer?: number): CombatantState {
  const def = content.enemies.get(enemy as EnemyId);
  return aiCombatant(def, side, slot, side === 'allies' ? { kind: 'ally', npc: 'npc.zhao_tiehan' } : { kind: 'enemy', enemy: def.id }, layer);
}

export function hero(run: RunSaveState): CombatantState {
  return protagonistCombatant(run, content);
}

export function battleOf(combatants: CombatantState[], phantoms = 0): BattleState {
  return newBattle('enc.spar_zhao', combatants, phantoms);
}

/** Plays a battle with `policy` until it ends; asserts battle invariants after every step. */
export function play(battle: BattleState, e: CombatEnv, policy: (b: BattleState) => BattleCommand, maxCommands = 300): string[] {
  const errors: string[] = [];
  runUntilInput(battle, e);
  errors.push(...battleInvariantErrors(battle));
  for (let i = 0; i < maxCommands && battle.phase === 'awaiting_command'; i++) {
    if (!activePlayer(battle)) break;
    // A refused command (not enough Qi …) costs nothing; the disciple waits instead.
    if (playerCommand(battle, e, policy(battle), true)) playerCommand(battle, e, { kind: 'wait' }, true);
    errors.push(...battleInvariantErrors(battle));
  }
  return errors;
}
