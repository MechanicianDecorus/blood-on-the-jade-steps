/**
 * @module core/rivals/pendingSabotage
 * Sabotage waiting to land on the disciple (`world.sabotage`, docs/03 §5.3;
 * endSlot step 2): adulterated purchases, a doctored copy, a hired ambush.
 * An entry is live while it has uses left and its window (if any) is open.
 * Planting a flaw adds one drawn from the method's pool, never a kind the
 * thing already carries.
 */
import { roll } from '../rules/context.ts';
import type { ContentDB, ItemInstance, PendingSabotage, RunSaveState, SabotageMethod } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';

export function liveSabotage(run: RunSaveState, method: SabotageMethod): PendingSabotage | null {
  const slot = run.calendar.slot;
  return run.world.sabotage.find((s) => s.method === method && s.uses > 0 && (s.until === null || slot < s.until)) ?? null;
}

/** Spend one use of a live entry; returns it (or null when none is live). */
export function consumeSabotage(run: RunSaveState, method: SabotageMethod): PendingSabotage | null {
  const entry = liveSabotage(run, method);
  if (!entry) return null;
  entry.uses -= 1;
  return entry;
}

/** Drop spent and lapsed entries (endSlot). */
export function pruneSabotage(run: RunSaveState): void {
  const slot = run.calendar.slot;
  run.world.sabotage = run.world.sabotage.filter((s) => s.uses > 0 && (s.until === null || slot < s.until));
}

/** Plant one of the method's flaws on a thing (on the 'rivals' stream). False when nothing could be planted. */
export function plantFlaw(run: RunSaveState, content: ContentDB, method: SabotageMethod, inst: ItemInstance): boolean {
  const pool = (content.sabotage[method].flaws ?? []).filter((f) => !inst.flaws.some((g) => g.kind === f.kind));
  if (pool.length === 0) return false;
  const flaw = roll(run, 'rivals', (rng) => rng.pick(pool));
  inst.flaws.push(cloneJson(flaw));
  return true;
}

const PURCHASE_TARGETS: Readonly<Partial<Record<SabotageMethod, readonly string[]>>> = {
  adulterate_herbs: ['herb', 'pill', 'material'],
  doctor_manual: ['manual'],
};

/** A fresh purchase may be the one a rival tampered with. */
export function plantOnPurchase(run: RunSaveState, content: ContentDB, inst: ItemInstance): void {
  const kind = content.items.get(inst.def).kind;
  for (const method of ['adulterate_herbs', 'doctor_manual'] as const) {
    if (!PURCHASE_TARGETS[method]?.includes(kind) || !liveSabotage(run, method)) continue;
    if (plantFlaw(run, content, method, inst)) consumeSabotage(run, method);
  }
}
