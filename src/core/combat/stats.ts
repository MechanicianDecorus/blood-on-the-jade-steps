/**
 * @module core/combat/stats
 * Small reads and writes on combatants shared by every combat module:
 * effective stats (held stance, chill), status bookkeeping, sides and
 * targeting pools, and the Flow bonus (docs/05 §3.5, §4.5).
 */
import type { BattleState, CombatantId, CombatantState, CombatStats, Side, StatusId } from '../schema/index.ts';
import { CHILL_SPEED_MULT, FLOW_BONUS, FLOW_BONUS_TRI, FLOW_MAX, POISON_MAX_STACKS } from './constants.ts';

/** Stats with the held stance (and its passive) applied; chill slows. */
export function effectiveStats(c: CombatantState): CombatStats {
  const base = c.kit && c.stance ? c.kit.stanceStats[c.stance] : c.stats;
  if (!hasStatus(c, 'chill')) return base;
  return { ...base, speed: Math.max(1, Math.round(base.speed * CHILL_SPEED_MULT)) };
}

export function hasStatus(c: CombatantState, status: StatusId): boolean {
  return c.statuses.some((s) => s.status === status && s.turns > 0);
}

export function statusStacks(c: CombatantState, status: StatusId): number {
  return c.statuses.find((s) => s.status === status && s.turns > 0)?.stacks ?? 0;
}

/** Adds or refreshes a status (turns take the max; poison stacks to 3). Returns true if it is new. */
export function addStatus(c: CombatantState, status: StatusId, turns: number): boolean {
  const existing = c.statuses.find((s) => s.status === status);
  if (existing) {
    existing.turns = Math.max(existing.turns, turns);
    if (status === 'poison') existing.stacks = Math.min(POISON_MAX_STACKS, existing.stacks + 1);
    return false;
  }
  c.statuses.push({ status, turns, stacks: 1 });
  return true;
}

export function removeStatus(c: CombatantState, status: StatusId): void {
  c.statuses = c.statuses.filter((s) => s.status !== status);
}

/** Consumes a one-shot status (guarded, focused, shock); true if it was present. */
export function consumeStatus(c: CombatantState, status: StatusId): boolean {
  if (!hasStatus(c, status)) return false;
  removeStatus(c, status);
  return true;
}

export function combatant(battle: BattleState, id: CombatantId): CombatantState | undefined {
  return battle.combatants.find((c) => c.id === id);
}

export function living(battle: BattleState, side?: Side): CombatantState[] {
  return battle.combatants.filter((c) => !c.defeated && (side === undefined || c.side === side));
}

export function otherSide(side: Side): Side {
  return side === 'allies' ? 'enemies' : 'allies';
}

/** Front row: allies slots 0–1, enemies slots 0–2; falls back to everyone when the row is empty. */
export function frontRow(battle: BattleState, side: Side): CombatantState[] {
  const all = living(battle, side);
  const front = all.filter((c) => c.slot < (side === 'allies' ? 2 : 3));
  return front.length > 0 ? front : all;
}

export function protagonist(battle: BattleState): CombatantState | undefined {
  return battle.combatants.find((c) => c.ref.kind === 'protagonist');
}

/** Flow bonus per stack: +10%, or +20% for tri roots. */
export function flowBonus(c: CombatantState): number {
  return c.kit?.rootGrade === 'tri' ? FLOW_BONUS_TRI : FLOW_BONUS;
}

export function flowMult(c: CombatantState): number {
  return 1 + flowBonus(c) * Math.min(FLOW_MAX, Math.max(0, c.flow));
}

export function ratio(value: number, max: number): number {
  return max > 0 ? value / max : 0;
}
