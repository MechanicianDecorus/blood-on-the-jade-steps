/**
 * @module core/world/schedules
 * NPC schedules (docs/03 §6). Each slot starts by resolving every NpcDef's
 * schedule into `world.present`: the first override whose slot matches and
 * whose condition holds wins, else `base[slot]`. Rivals' overrides read
 * `rival_action`, so a rival stands where their last action took them (Zhao
 * at the Martial Grounds after a spar). Expelled rivals are gone from the sect.
 */
import { evaluateCondition } from '../rules/conditions.ts';
import { currentTimeSlot } from '../run/selectors.ts';
import type { ContentDB, NpcDef, PresentNpc, RunSaveState, ScheduleEntry } from '../schema/index.ts';

/** The schedule entry that places `npc` this slot, with its index (−1 = base), or null when absent. */
export function scheduledEntry(run: RunSaveState, content: ContentDB, npc: NpcDef): { entry: ScheduleEntry; index: number } | null {
  if (run.rivals[npc.id]?.expelled) return null;
  const slot = currentTimeSlot(run);
  const index = npc.schedule.overrides.findIndex((o) => o.slot === slot && evaluateCondition(run, o.when, content));
  const pick = index >= 0 ? npc.schedule.overrides[index]!.entry : npc.schedule.base[slot];
  return pick === 'absent' ? null : { entry: pick, index };
}

/** The entry this slot's presence record came from (its eavesdrop lives there). */
export function entryOf(run: RunSaveState, content: ContentDB, p: PresentNpc): ScheduleEntry | null {
  const npc = content.npcs.find(p.npc);
  if (!npc) return null;
  const pick = p.entry >= 0 ? npc.schedule.overrides[p.entry]?.entry : npc.schedule.base[currentTimeSlot(run)];
  return pick && pick !== 'absent' ? pick : null;
}

/** Slot start: place every scheduled NPC. */
export function resolveSchedules(draft: RunSaveState, content: ContentDB): void {
  const present: PresentNpc[] = [];
  for (const npc of content.npcs.all) {
    const placed = scheduledEntry(draft, content, npc);
    if (!placed) continue;
    const { entry, index } = placed;
    present.push({
      npc: npc.id,
      zone: entry.zone,
      at: { x: entry.at.x, y: entry.at.y },
      doing: entry.doing,
      entry: index,
      eavesdrop: entry.eavesdrop !== undefined,
    });
  }
  draft.world.present = present;
}
