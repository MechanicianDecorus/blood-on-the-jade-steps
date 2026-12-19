/**
 * @module core/world/presence
 * Who stands where this slot (docs/03 §6): `world.present` is resolved from
 * schedules at slot start (core/world/schedules.ts). Free social actions need
 * the disciple close by: talking, trading and appraisals within TALK_REACH of
 * the NPC, eavesdropping within EAVESDROP_REACH (docs/03 §6.1), looks at a
 * site within EXAMINE_REACH. Reach is a king-move (Chebyshev) distance.
 */
import type { ContentDB, InteractableDef, InteractableId, NpcId, PresentNpc, RunSaveState, ZoneDef } from '../schema/index.ts';
import { EXAMINE_REACH, chebyshev, findInteractable } from './zones.ts';

export const TALK_REACH = 2;
export const EAVESDROP_REACH = 3;

export function presentNpc(run: RunSaveState, npc: NpcId): PresentNpc | null {
  return run.world.present.find((p) => p.npc === npc) ?? null;
}

/** The NPC's presence entry when they stand within `reach` of the disciple, else a denial reason. */
export function nearNpc(run: RunSaveState, content: ContentDB, npc: NpcId, reach: number): PresentNpc | string {
  const def = content.npcs.find(npc);
  if (!def) return 'there is no one by that name';
  const here = presentNpc(run, npc);
  const loc = run.world.location;
  if (!here || here.zone !== loc.zone) return `${def.name} is not here`;
  if (chebyshev(here.at, loc.tile) > reach) return `${def.name} is too far away`;
  return here;
}

/** A site the disciple stands within EXAMINE_REACH of, else a denial reason. */
export function nearSite(
  run: RunSaveState,
  content: ContentDB,
  id: InteractableId,
): { readonly zone: ZoneDef; readonly obj: InteractableDef } | string {
  const found = typeof id === 'string' ? findInteractable(content, id) : null;
  if (!found) return 'there is nothing like that here';
  const loc = run.world.location;
  if (found.zone.id !== loc.zone) return `the ${found.obj.name} is not in this place`;
  if (chebyshev(loc.tile, found.obj.at) > EXAMINE_REACH) return `the ${found.obj.name} is too far away`;
  return found;
}
