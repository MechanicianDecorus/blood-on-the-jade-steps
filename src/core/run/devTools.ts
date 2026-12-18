/**
 * @module core/run/devTools
 * Dev-only run patches behind `window.__BOJS__.teleport()` / `setSlot()` /
 * `startBattle()` and the diorama, battle-test and minigame URL params
 * (docs/01 §4.3, docs/08 M2–M4). They bypass the reducer
 * on purpose: no command, no Effect, no event. A patched run is therefore no
 * longer a faithful replay, and the UI drops its repro capsule when it applies
 * one. Pure: a new run is returned, the input is untouched, and bad input is a
 * reason string, never a throw.
 */
import { TOTAL_SLOTS } from '../constants.ts';
import { deriveState } from '../rng/prng.ts';
import { applyEffects } from '../rules/effects.ts';
import type { ContentDB, EncounterId, MinigameContext, RunSaveState, SlotActivity, TilePos, ZoneId } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { exitAt, isWalkable } from '../world/zones.ts';
import { resolveSchedules } from '../world/schedules.ts';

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

/**
 * Jumps the calendar to a slot (0-based, Day 1 Dawn = 0). Refused mid-activity
 * or after the end. Given the content, the sect's folk move to that slot's posts.
 */
export function devSetSlot(run: RunSaveState, slot: number, content?: ContentDB): DevPatch {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_SLOTS) return { ok: false, reason: `slot ${slot} is outside 0–${TOTAL_SLOTS - 1}` };
  if (run.pending) return { ok: false, reason: 'finish the pending activity first' };
  if (run.battle) return { ok: false, reason: 'not during a battle' };
  if (run.ended) return { ok: false, reason: 'the run has ended' };
  const next = cloneJson(run);
  next.calendar.slot = slot;
  next.world.slotKeys = [];
  if (content) resolveSchedules(next, content);
  return { ok: true, run: next };
}

/**
 * Opens an encounter on the spot, as its `start_battle` Effect would (the
 * encounter's real combatants, the run's own disciple and RNG). Refused
 * mid-activity, mid-battle or after the end.
 */
export function devStartBattle(run: RunSaveState, encounter: EncounterId, content: ContentDB): DevPatch {
  if (!content.encounters.find(encounter)) return { ok: false, reason: `unknown encounter ${encounter}` };
  if (run.pending) return { ok: false, reason: 'finish the pending activity first' };
  if (run.battle) return { ok: false, reason: 'a battle is already under way' };
  if (run.ended) return { ok: false, reason: 'the run has ended' };
  const result = applyEffects(run, [{ kind: 'start_battle', encounter }], content);
  if (!result.run.battle) return { ok: false, reason: `${encounter} did not open` };
  return { ok: true, run: result.run };
}

/** The playable minigames a dev scene can open (the Inheritance Trial arrives in M7). */
export const DEV_MINIGAMES = ['qi_gathering', 'body_tempering', 'pill_refining', 'meridian_circulation', 'scripture_study'] as const;
export type DevMinigame = (typeof DEV_MINIGAMES)[number];

/**
 * Opens a minigame session on the spot at `tier` (1–5), for `?scene=minigame:<kind>`.
 * The session seed is derived from the run seed (no RNG stream is consumed). The
 * cauldron refines the starting herbs into Qi Gathering Pills; the scripture is the
 * starting copy of the Outer Sect Sword Forms; the circuit clears a body with every
 * kind of channel damage on show (a fractured lung, a strained liver, a blocked spleen).
 */
export function devStartMinigame(run: RunSaveState, kind: DevMinigame, tier: number, content: ContentDB): DevPatch {
  if (!(DEV_MINIGAMES as readonly string[]).includes(kind)) return { ok: false, reason: `unknown minigame ${String(kind)}` };
  if (!Number.isInteger(tier) || tier < 1 || tier > 5) return { ok: false, reason: `tier ${tier} is outside 1–5` };
  if (run.pending) return { ok: false, reason: 'finish the pending activity first' };
  if (run.battle) return { ok: false, reason: 'not during a battle' };
  if (run.ended) return { ok: false, reason: 'the run has ended' };
  const next = cloneJson(run);
  const instance = (item: string) => next.inventory.items.find((i) => i.def === item)?.id;
  let activity: SlotActivity = 'cultivate';
  let context: MinigameContext;
  switch (kind) {
    case 'qi_gathering':
      context = { kind };
      break;
    case 'body_tempering':
      context = { kind, chore: null };
      break;
    case 'pill_refining': {
      const recipe = content.recipes.find('recipe.qi_gathering_pill');
      const herbs = recipe?.herbs.map((h) => instance(h.herb)) ?? [];
      if (!recipe || herbs.some((h) => h === undefined)) return { ok: false, reason: 'the starting herbs are missing' };
      next.character.skills.alchemy = Math.max(next.character.skills.alchemy, recipe.alchemyRequired);
      activity = 'refine_pill';
      context = { kind, recipe: recipe.id, herbs: herbs as NonNullable<(typeof herbs)[number]>[] };
      break;
    }
    case 'meridian_circulation':
      next.character.meridians.lung = 'fractured';
      next.character.meridians.liver = 'strained';
      next.character.meridians.spleen = 'blocked';
      context = { kind, purpose: 'clear', targets: ['spleen', 'liver'] };
      break;
    case 'scripture_study': {
      const copy = instance('item.manual_outer_sect_sword');
      if (!copy) return { ok: false, reason: 'the starting manual copy is missing' };
      activity = 'study_scripture';
      context = { kind, manual: 'manual.outer_sect_sword', copy };
      break;
    }
  }
  next.pending = { kind: 'minigame', activity, minigame: kind, tier, seed: deriveState(run.seed, `dev-minigame:${kind}:${tier}`), context };
  return { ok: true, run: next };
}
