/**
 * Living Sect fixtures (M5): move the clock so the folk take their posts,
 * stand the disciple beside someone, and peek at the next roll of a stream
 * without consuming it (so a test can predict a check exactly).
 */
import { Rng } from '../../src/core/rng/prng';
import { devSetSlot, devTeleport } from '../../src/core/run/devTools';
import type { NpcId, RngStream, RunSaveState } from '../../src/core/schema';
import { content } from './run';

/** The same run at another slot of Day 1 (0 Dawn … 3 Night), folk at their posts. */
export function atSlot(run: RunSaveState, slot: number): RunSaveState {
  const p = devSetSlot(run, slot, content);
  if (!p.ok) throw new Error(p.reason);
  return p.run;
}

/** Stand on a walkable tile next to `npc` (who must be about at this slot). */
export function standNear(run: RunSaveState, npc: NpcId): RunSaveState {
  const p = run.world.present.find((x) => x.npc === npc);
  if (!p) throw new Error(`${npc} is not about at slot ${run.calendar.slot}`);
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const t = devTeleport(run, p.zone, { x: p.at.x + dx, y: p.at.y + dy }, content);
    if (t.ok) return t.run;
  }
  throw new Error(`no free tile beside ${npc}`);
}

/** The next d21 (−10..+10) a stream would give, without consuming it. */
export function peekCheckRoll(run: RunSaveState, stream: RngStream): number {
  return Rng.fromState(run.rng[stream]).int(-10, 10);
}
