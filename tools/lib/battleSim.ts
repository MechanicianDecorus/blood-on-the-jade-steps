/**
 * Headless battle harness (docs/05 §9, docs/08 M3 gate). Spawns one encounter
 * for a prepared disciple straight on the combat engine (no run clone per
 * command), lets a battle policy play it through the perceived view, and
 * checks the battle invariants after every accepted command. Combat
 * randomness comes from a per-seed stream; the policy has its own generator.
 */
import {
  Rng,
  applyEffects,
  battleInvariantErrors,
  cloneJson,
  createBattle,
  createMeta,
  createRun,
  perceiveBattle,
  playerCommand,
  runUntilInput,
} from '../../src/core/index.ts';
import type { ContentDB, EncounterId, NpcId, RunSaveState } from '../../src/core/index.ts';
import { REPLAY_PROFILE } from '../../src/core/run/replay.ts';
import type { CombatEnv } from '../../src/core/combat/env.ts';
import type { BattlePolicy } from './battleBots.ts';
import { simCreation } from './sim.ts';

export interface DiscipleSpec {
  /** Qi Condensation layer. */
  readonly layer: number;
  /** Outer Sect Sword mastery (0 = Rising Cut, Iron Shoulder, Pommel Seal; 40 adds the Riposte). */
  readonly mastery: number;
  /** Layer the rivals fight at (their profiles scale with it). */
  readonly rivalLayer?: number;
}

/** A sim disciple at `spec.layer` with the sect sword, its forms at `spec.mastery`, full vitals. */
export function prepareDisciple(seed: string, content: ContentDB, spec: DiscipleSpec): RunSaveState {
  const created = createRun(simCreation(seed), createMeta(REPLAY_PROFILE), content);
  if (!created.ok) throw new Error(created.errors.join('; '));
  let run = cloneJson(created.run);
  run.character.cultivation.layer = spec.layer;
  run.character.cultivation.atBottleneck = false;
  run = applyEffects(run, [
    { kind: 'manual_mastery', manual: 'manual.outer_sect_sword', amount: spec.mastery },
    { kind: 'give_item', item: 'item.wpn_outer_sect_sword', qty: 1, source: 'quest' },
  ], content).run;
  const sword = run.inventory.items.find((i) => i.def === 'item.wpn_outer_sect_sword');
  if (sword) run.character.loadout.weapon = sword.id;
  if (spec.rivalLayer !== undefined) for (const id of Object.keys(run.rivals) as NpcId[]) {
    const r = run.rivals[id];
    if (r) r.layer = spec.rivalLayer;
  }
  run = applyEffects(run, [{ kind: 'vitals', hp: 9999, qi: 9999 }], content).run;
  return run;
}

export interface BattleOutcome {
  readonly phase: 'victory' | 'defeat' | 'fled';
  readonly playerTurns: number;
  readonly turns: number;
  readonly errors: readonly string[];
}

/** Plays `encounter` for `start`'s protagonist with `policy` until it ends. */
export function simulateBattle(start: RunSaveState, content: ContentDB, encounter: EncounterId, policy: BattlePolicy, seed: string): BattleOutcome {
  const run = cloneJson(start);
  const battle = createBattle(run, content, encounter);
  run.battle = battle;
  const env: CombatEnv = { content, rng: Rng.fromSeed(`battle:${encounter}:${seed}`), emit: () => {}, runEffect: () => {} };
  const botRng = Rng.fromSeed(`battle-bot:${seed}`);
  const fleeable = content.encounters.get(encounter).fleeable;
  const errors: string[] = [];
  let playerTurns = 0;
  runUntilInput(battle, env);
  for (let guard = 0; battle.phase === 'awaiting_command' && guard < 2000; guard++) {
    const view = perceiveBattle(run, content);
    if (!view) break;
    let accepted = false;
    for (const cmd of [...policy(view, botRng), { kind: 'wait' } as const]) {
      if (cmd.kind === 'use_item') continue;
      if (playerCommand(battle, env, cmd, fleeable) === null) {
        accepted = true;
        if (cmd.kind !== 'shift_stance') playerTurns += 1;
        break;
      }
    }
    if (!accepted) errors.push('no command accepted');
    errors.push(...battleInvariantErrors(battle));
    if (errors.length > 0) break;
  }
  const phase = battle.phase === 'victory' || battle.phase === 'defeat' ? battle.phase : 'fled';
  return { phase, playerTurns, turns: battle.turn, errors };
}

export interface BandResult {
  readonly wins: number;
  readonly runs: number;
  readonly rate: number;
  readonly meanPlayerTurns: number;
  readonly errors: readonly string[];
}

/** Win rate of `policy` over `seeds` fresh disciples. */
export function winRate(content: ContentDB, encounter: EncounterId, spec: DiscipleSpec, policy: BattlePolicy, seeds: readonly string[]): BandResult {
  let wins = 0;
  let turns = 0;
  const errors: string[] = [];
  for (const seed of seeds) {
    const out = simulateBattle(prepareDisciple(seed, content, spec), content, encounter, policy, seed);
    if (out.phase === 'victory') wins += 1;
    turns += out.playerTurns;
    for (const e of out.errors) errors.push(`${seed}: ${e}`);
  }
  return { wins, runs: seeds.length, rate: wins / Math.max(1, seeds.length), meanPlayerTurns: turns / Math.max(1, seeds.length), errors };
}
