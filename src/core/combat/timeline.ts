/**
 * @module core/combat/timeline
 * The Conditional Turn-Based timeline (docs/05 §2). Everyone carries
 * `nextActAt`; the smallest acts next (ties: allies first, then lower slot,
 * then id). Acting moves you on by round(TIMELINE_BASE × delayMult / speed).
 * Hasten and delay move a waiting combatant directly (never to or before
 * the present); on the combatant who is acting they collect in `tempo` and
 * apply when its turn advances.
 */
import { TIMELINE_BASE } from '../constants.ts';
import type { BattleState, CombatantId, CombatantState, Side } from '../schema/index.ts';
import { SLOWED_DELAY_MULT } from './constants.ts';
import { effectiveStats, hasStatus, living } from './stats.ts';

/** Ticks until the next turn at this speed and delay multiplier (at least 1). */
export function turnDelay(speed: number, delayMult: number): number {
  return Math.max(1, Math.round((TIMELINE_BASE * delayMult) / Math.max(1, speed)));
}

/** Opening position: one turn's delay plus the slot as a tie-break (docs/05 §2). */
export function initialNextActAt(speed: number, slot: number): number {
  return turnDelay(speed, 1) + slot;
}

const SIDE_ORDER: Readonly<Record<Side, number>> = { allies: 0, enemies: 1 };

interface Ordered {
  readonly id: CombatantId;
  readonly side: Side;
  readonly slot: number;
}

/** Tie-break order at equal `nextActAt`: allies first, then lower slot, then id. */
export function tieOrder(a: Ordered, b: Ordered): number {
  return SIDE_ORDER[a.side] - SIDE_ORDER[b.side] || a.slot - b.slot || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function turnOrder(a: CombatantState, b: CombatantState): number {
  return a.nextActAt - b.nextActAt || tieOrder(a, b);
}

/** The living combatant who acts next, or null when nobody is left. */
export function nextActor(battle: BattleState): CombatantState | null {
  let best: CombatantState | null = null;
  for (const c of living(battle)) if (best === null || turnOrder(c, best) < 0) best = c;
  return best;
}

/** The delay multiplier actually applied: × slowed. */
export function effectiveDelayMult(c: CombatantState, delayMult: number): number {
  return delayMult * (hasStatus(c, 'slowed') ? SLOWED_DELAY_MULT : 1);
}

/** Ends the acting combatant's turn: moves it along the timeline and spends its tempo. */
export function advance(battle: BattleState, c: CombatantState, delayMult: number): void {
  const step = turnDelay(effectiveStats(c).speed, effectiveDelayMult(c, delayMult));
  c.nextActAt = Math.max(battle.clock + 1, c.nextActAt + step + c.tempo);
  c.tempo = 0;
}

/** Positive ticks delay, negative ticks hasten. */
export function shiftTimeline(battle: BattleState, c: CombatantState, ticks: number): void {
  if (c.defeated || ticks === 0) return;
  if (battle.active === c.id && battle.clock === c.nextActAt) {
    c.tempo += ticks;
    return;
  }
  c.nextActAt = Math.max(battle.clock + 1, c.nextActAt + ticks);
}

export interface TimelineEntry {
  readonly id: CombatantId;
  readonly at: number;
}

/**
 * The next `count` turns as the timeline stands, assuming everyone acts at
 * delay 1 — except the acting combatant, whose next step uses `delayMult`
 * (the HUD's hover preview, docs/05 §2). The acting combatant itself is not
 * listed for the turn it is taking now.
 */
export function projectTimeline(battle: BattleState, count: number, delayMult = 1): TimelineEntry[] {
  const queue = living(battle).map((c) => {
    const speed = effectiveStats(c).speed;
    const acting = battle.active === c.id && battle.clock === c.nextActAt;
    const at = acting ? Math.max(battle.clock + 1, c.nextActAt + turnDelay(speed, effectiveDelayMult(c, delayMult)) + c.tempo) : c.nextActAt;
    return { id: c.id, side: c.side, slot: c.slot, speed, at };
  });
  const out: TimelineEntry[] = [];
  while (out.length < count && queue.length > 0) {
    queue.sort((a, b) => a.at - b.at || tieOrder(a, b));
    const head = queue[0];
    if (!head) break;
    out.push({ id: head.id, at: head.at });
    head.at += turnDelay(head.speed, 1);
  }
  return out;
}
