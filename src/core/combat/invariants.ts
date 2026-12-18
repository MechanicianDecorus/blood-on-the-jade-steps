/**
 * @module core/combat/invariants
 * Structural checks on a BattleState (docs/05 §10): vitals within bounds,
 * the fallen at 0 HP with nothing declared, Flow 0..3, live statuses only,
 * unique ids and slots per side, nobody behind the clock, and a player turn
 * only while a player-controlled combatant is active. Returns messages;
 * tests and the sim fleet assert the list is empty.
 */
import { FORMATION_SLOTS } from '../constants.ts';
import type { BattleState } from '../schema/index.ts';
import { FLOW_MAX } from './constants.ts';

export function battleInvariantErrors(battle: BattleState): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const slots = new Set<string>();
  for (const c of battle.combatants) {
    const at = `${c.id}`;
    if (ids.has(c.id)) errors.push(`${at}: duplicate id`);
    ids.add(c.id);
    const slotKey = `${c.side}:${c.slot}`;
    if (slots.has(slotKey)) errors.push(`${at}: slot ${slotKey} taken twice`);
    slots.add(slotKey);
    if (c.slot < 0 || c.slot >= FORMATION_SLOTS[c.side]) errors.push(`${at}: slot ${c.slot} outside the formation`);
    if (!Number.isInteger(c.hp) || c.hp < 0 || c.hp > c.stats.maxHp) errors.push(`${at}: hp ${c.hp}/${c.stats.maxHp}`);
    if (!Number.isInteger(c.qi) || c.qi < 0 || c.qi > c.stats.maxQi) errors.push(`${at}: qi ${c.qi}/${c.stats.maxQi}`);
    if (!Number.isInteger(c.posture) || c.posture < 0 || c.posture > c.stats.maxPosture) errors.push(`${at}: posture ${c.posture}/${c.stats.maxPosture}`);
    if (c.defeated !== (c.hp === 0)) errors.push(`${at}: defeated=${c.defeated} with hp ${c.hp}`);
    if (c.defeated && c.declared) errors.push(`${at}: fallen but still declaring`);
    if (c.declared && c.controller === 'player') errors.push(`${at}: player-controlled combatants never declare`);
    if (c.declared && c.declared.chargeLeft < 0) errors.push(`${at}: negative charge`);
    if (c.flow < 0 || c.flow > FLOW_MAX) errors.push(`${at}: flow ${c.flow}`);
    if (c.statuses.some((s) => s.turns <= 0 || s.stacks < 1)) errors.push(`${at}: dead status entries`);
    if ((c.stance === null) !== (c.kit === null)) errors.push(`${at}: stance without kit (or kit without stance)`);
    if (!c.defeated && c.nextActAt < battle.clock) errors.push(`${at}: behind the clock (${c.nextActAt} < ${battle.clock})`);
  }
  if (battle.phase === 'awaiting_command') {
    const active = battle.combatants.find((c) => c.id === battle.active);
    if (!active || active.controller !== 'player' || active.defeated) errors.push(`awaiting a command from ${String(battle.active)}`);
  }
  if (battle.phantomsLeft < 0) errors.push(`phantomsLeft ${battle.phantomsLeft}`);
  return errors;
}
