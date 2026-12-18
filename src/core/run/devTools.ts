/**
 * @module core/run/devTools
 * Dev-only run patches behind `window.__BOJS__.teleport()` / `setSlot()` and
 * the diorama URL params (docs/01 §4.3, docs/08 M2). They bypass the reducer
 * on purpose: no command, no Effect, no event. A patched run is therefore no
 * longer a faithful replay, and the UI drops its repro capsule when it applies
 * one. Pure: a new run is returned, the input is untouched, and bad input is a
 * reason string, never a throw.
 */
import { TOTAL_SLOTS } from '../constants.ts';
import type { ContentDB, RunSaveState, TilePos, ZoneId } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { exitAt, isWalkable } from '../world/zones.ts';

export type DevPatch = { readonly ok: true; readonly run: RunSaveState } | { readonly ok: false; readonly reason: string };

/** Moves the player to a walkable, non-exit tile of any zone (its spawn by default). */
export function devTeleport(run: RunSaveState, zoneId: ZoneId, tile: TilePos | null, content: ContentDB): DevPatch {
  const zone = content.zones.all.find((z) => z.id === zoneId);
  if (!zone) return { ok: false, reason: `unknown zone ${zoneId}` };
  const at = tile ?? zone.spawn;
  if (!isWalkable(zone, at.x, at.y)) return { ok: false, reason: `(${at.x}, ${at.y}) is not walkable in ${zoneId}` };
  if (exitAt(zone, at.x, at.y)) return { ok: false, reason: `(${at.x}, ${at.y}) is an exit tile` };
  const next = cloneJson(run);
  next.world.location = { zone: zoneId, tile: { x: at.x, y: at.y }, facing: next.world.location.facing };
  return { ok: true, run: next };
}

/** Jumps the calendar to a slot (0-based, Day 1 Dawn = 0). Refused mid-activity or after the end. */
export function devSetSlot(run: RunSaveState, slot: number): DevPatch {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_SLOTS) return { ok: false, reason: `slot ${slot} is outside 0–${TOTAL_SLOTS - 1}` };
  if (run.pending) return { ok: false, reason: 'finish the pending activity first' };
  if (run.battle) return { ok: false, reason: 'not during a battle' };
  if (run.ended) return { ok: false, reason: 'the run has ended' };
  const next = cloneJson(run);
  next.calendar.slot = slot;
  next.world.slotKeys = [];
  return { ok: true, run: next };
}
