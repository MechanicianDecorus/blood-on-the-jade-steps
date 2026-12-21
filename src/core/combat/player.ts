/**
 * @module core/combat/player
 * The player's BattleCommands (docs/05 §2.1, §4.6): stance shifts (first
 * free each own turn, then 8 Qi; shock +8; Qi Deviation backlash), slotted
 * techniques of the held stance, the basic weapon strike, wait (delay 0.6,
 * Qi +10%) and flee. Belt items are validated by the run layer, which hands
 * their combat effects to `useBeltEffects`. Every command returns a refusal
 * reason or null; refusals change nothing.
 */
import { EXTRA_SHIFT_QI_COST, FREE_STANCE_SHIFTS_PER_TURN } from '../constants.ts';
import type {
  BattleCommand,
  BattleState,
  CombatantId,
  CombatantState,
  CombatEffect,
  ContentDB,
  ItemId,
  Stance,
  TargetRule,
  TechniqueDef,
} from '../schema/index.ts';
import { pickTargets } from './ai.ts';
import {
  BASIC_ATTACK_POWER,
  FLEE_BASE,
  FLEE_MAX,
  FLEE_MIN,
  FLEE_PER_SPEED,
  FOCUSED_POWER_MULT,
  WAIT_DELAY_MULT,
  WAIT_QI_RATIO,
  WEAPON_RIDERS,
} from './constants.ts';
import { log, type CombatEnv } from './env.ts';
import { chainsFlow } from './formulas.ts';
import { applyEffects, dealDamage, gainFlow } from './resolve.ts';
import { combatant, consumeStatus, effectiveStats, hasStatus, living, otherSide } from './stats.ts';
import { advance } from './timeline.ts';
import { endOfTurn, runUntilInput } from './turn.ts';

/** Free shifts this own turn: 1, plus 1 on every second turn with a dagger. */
export function freeShifts(c: CombatantState): number {
  const every = c.kit?.weaponKind ? WEAPON_RIDERS[c.kit.weaponKind].extraFreeShiftEvery : undefined;
  return FREE_STANCE_SHIFTS_PER_TURN + (every && c.turnsTaken % every === 0 ? 1 : 0);
}

/** Qi a shift into another stance would cost now. */
export function shiftCost(battle: BattleState, c: CombatantState): number {
  const base = battle.shiftsThisTurn < freeShifts(c) ? 0 : EXTRA_SHIFT_QI_COST;
  return base + (hasStatus(c, 'shock') ? EXTRA_SHIFT_QI_COST : 0);
}

/** Qi Deviation backlash for shifting into `stance` (share of max HP). */
export function shiftBacklash(c: CombatantState, stance: Stance): number {
  let ratio = 0;
  for (const r of c.rules) if (r.kind === 'shift_backlash' && r.into === stance) ratio = Math.max(ratio, r.ratioMaxHp);
  return ratio > 0 ? Math.max(1, Math.round(c.stats.maxHp * ratio)) : 0;
}

/** Why a slotted technique cannot be used now (null = usable). */
export function techniqueBlock(c: CombatantState, tech: TechniqueDef): string | null {
  if (tech.role !== 'active') return `${tech.name} is not an active technique`;
  const stance = c.stance;
  if (!stance || !c.kit?.stances[stance].techniques.includes(tech.id)) return `${tech.name} is not slotted in this stance`;
  if (tech.qiCost > 0 && hasStatus(c, 'sealed')) return 'your meridians are sealed';
  if (c.qi < tech.qiCost) return `${tech.name} needs ${tech.qiCost} Qi`;
  return null;
}

/** Slotted active techniques of the held stance. */
export function slottedTechniques(content: ContentDB, c: CombatantState): TechniqueDef[] {
  if (!c.stance || !c.kit) return [];
  return c.kit.stances[c.stance].techniques.flatMap((id) => (id ? [content.techniques.get(id)] : []));
}

/** Flee odds: 50% + 5% per point of speed over the fastest living foe, + the kit's flee bonus, clamped to 10–95%. */
export function fleeChance(battle: BattleState, c: CombatantState): number {
  const foes = living(battle, otherSide(c.side));
  const fastest = Math.max(0, ...foes.map((f) => effectiveStats(f).speed));
  const bonus = c.kit?.fleeBonus ?? 0;
  return Math.min(FLEE_MAX, Math.max(FLEE_MIN, FLEE_BASE + FLEE_PER_SPEED * (effectiveStats(c).speed - fastest) + bonus));
}

export function activePlayer(battle: BattleState): CombatantState | null {
  if (battle.phase !== 'awaiting_command' || battle.active === null) return null;
  const c = combatant(battle, battle.active);
  return c && c.controller === 'player' && !c.defeated ? c : null;
}

/** Ends the player's turn and runs the timeline to the next decision. */
export function endPlayerTurn(battle: BattleState, env: CombatEnv, c: CombatantState, delayMult: number): void {
  advance(battle, c, delayMult);
  endOfTurn(c);
  battle.phase = 'resolving';
  runUntilInput(battle, env);
}

function resolveTargets(battle: BattleState, c: CombatantState, rule: TargetRule, chosen: readonly CombatantId[]): CombatantId[] {
  return pickTargets(battle, c, rule, null, chosen);
}

function shift(battle: BattleState, env: CombatEnv, c: CombatantState, stance: Stance): string | null {
  if (!c.kit) return 'you hold no stance';
  if (c.stance === stance) return `already in ${stance} stance`;
  const cost = shiftCost(battle, c);
  if (c.qi < cost) return `shifting again needs ${cost} Qi`;
  c.qi -= cost;
  consumeStatus(c, 'shock');
  battle.shiftsThisTurn += 1;
  c.stance = stance;
  c.stanceHeldTurns = 0;
  const backlash = Math.min(shiftBacklash(c, stance), c.hp - 1);
  env.emit({ kind: 'stance_shifted', actor: c.id, stance, backlash: Math.max(0, backlash) });
  log(battle, `${c.name} shifts into ${env.content.stances.get(stance).name}${cost > 0 ? ` (${cost} Qi)` : ''}.`);
  if (backlash > 0) {
    env.emit({ kind: 'backlash', target: c.id, amount: backlash });
    dealDamage(battle, env, c, backlash, 0, 'none');
    log(battle, 'Deviated Qi lashes back through your channels.');
  }
  return null;
}

/** Casts a technique (or a talisman's technique, `free` of Qi and slots). */
export function castTechnique(battle: BattleState, env: CombatEnv, c: CombatantState, tech: TechniqueDef, chosen: readonly CombatantId[], free: boolean): string | null {
  if (!free) {
    const block = techniqueBlock(c, tech);
    if (block) return block;
  }
  const targets = resolveTargets(battle, c, tech.target, chosen).flatMap((id) => combatant(battle, id) ?? []);
  if (targets.length === 0) return 'no valid target';
  if (!free) c.qi -= tech.qiCost;
  const focused = consumeStatus(c, 'focused');
  let effects: readonly CombatEffect[] = tech.effects;
  if (!free && c.kit?.corrupted.includes(tech.id) && tech.corruption && env.rng.chance(tech.corruption.backlashChance)) {
    effects = tech.corruption.effects;
    log(battle, `The tampered ${tech.name} twists in ${c.name}'s meridians!`);
  }
  env.emit({ kind: 'technique', actor: c.id, technique: tech.id, targets: targets.map((t) => t.id) });
  log(battle, `${c.name} uses ${tech.name}.`);
  if (!free) {
    if (chainsFlow(c, c.lastElement, tech.element)) gainFlow(env, c);
    c.lastElement = tech.element;
  }
  const rider = c.kit?.weaponKind ? WEAPON_RIDERS[c.kit.weaponKind].techniqueRider : undefined;
  applyEffects(
    battle,
    env,
    { user: c, targets, rule: tech.target, outcome: null, technique: !free, counter: false, powerMult: focused ? FOCUSED_POWER_MULT : 1, ...(rider ? { rider } : {}) },
    effects,
  );
  return null;
}

/** A pill's combat effects (or any belt effect list) on the chosen targets, then the turn ends. */
export function useBeltEffects(battle: BattleState, env: CombatEnv, c: CombatantState, item: ItemId, rule: TargetRule, effects: readonly CombatEffect[], chosen: readonly CombatantId[]): string | null {
  const targets = resolveTargets(battle, c, rule, chosen).flatMap((id) => combatant(battle, id) ?? []);
  if (targets.length === 0) return 'no valid target';
  env.emit({ kind: 'item_used', actor: c.id, item });
  applyEffects(battle, env, { user: c, targets, rule, outcome: null, technique: false, counter: false, powerMult: 1 }, effects);
  return null;
}

/** Applies one non-item command for the acting player. */
export function playerCommand(battle: BattleState, env: CombatEnv, cmd: BattleCommand, fleeable: boolean): string | null {
  const c = activePlayer(battle);
  if (!c) return battle.phase === 'awaiting_command' ? 'it is not your turn' : 'wait for your turn';
  switch (cmd.kind) {
    case 'shift_stance':
      return shift(battle, env, c, cmd.stance);
    case 'technique': {
      const tech = env.content.techniques.find(cmd.technique);
      if (!tech) return 'unknown technique';
      const refused = castTechnique(battle, env, c, tech, cmd.targets, false);
      if (refused) return refused;
      endPlayerTurn(battle, env, c, tech.delayMult);
      return null;
    }
    case 'basic_attack': {
      const target = resolveTargets(battle, c, 'single_enemy', [cmd.target]).flatMap((id) => combatant(battle, id) ?? [])[0];
      if (!target || target.id !== cmd.target) return 'choose a standing foe';
      const kit = c.kit;
      const rider = kit?.weaponKind ? WEAPON_RIDERS[kit.weaponKind].basicRider : undefined;
      env.emit({ kind: 'basic_attack', actor: c.id, target: target.id });
      log(battle, `${c.name} strikes ${target.name}.`);
      const effects: CombatEffect[] = [{ kind: 'damage', power: BASIC_ATTACK_POWER, element: kit?.weaponElement ?? 'none', scaling: 'attack' }];
      if (kit && kit.weaponPosture > 0) effects.push({ kind: 'posture_damage', amount: kit.weaponPosture });
      applyEffects(battle, env, { user: c, targets: [target], rule: 'single_enemy', outcome: null, technique: false, counter: false, powerMult: 1, ...(rider ? { rider } : {}) }, effects);
      endPlayerTurn(battle, env, c, kit?.weaponDelay ?? 1);
      return null;
    }
    case 'wait':
      c.qi = Math.min(c.stats.maxQi, c.qi + Math.round(c.stats.maxQi * WAIT_QI_RATIO));
      env.emit({ kind: 'waited', actor: c.id });
      log(battle, `${c.name} steadies the breath.`);
      endPlayerTurn(battle, env, c, WAIT_DELAY_MULT);
      return null;
    case 'flee': {
      if (!fleeable) return 'there is no escape from this fight';
      const success = env.rng.chance(fleeChance(battle, c));
      env.emit({ kind: 'flee', actor: c.id, success });
      if (success) {
        log(battle, `${c.name} breaks away.`);
        battle.phase = 'fled';
        battle.active = null;
        return null;
      }
      log(battle, `${c.name} fails to break away.`);
      endPlayerTurn(battle, env, c, 1);
      return null;
    }
    case 'use_item':
      return 'belt items are used through the run';
    default:
      return 'unknown battle command';
  }
}
