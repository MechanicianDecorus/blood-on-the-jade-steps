/**
 * @module core/qiyu/trigger
 * Right place, right time, right knowledge (docs/04 §8.2): pure predicates over
 * a run. A Qiyu's spot exists only when ALL hold:
 *
 *   time       the day is within `window.days`, the slot within `window.slots`,
 *              the day's weather within `window.weathers` (and the moon, if set)
 *   knowledge  one of `locationClues` held, plus at least one other of its clues
 *   status     'dormant' to trigger it; 'triggered' keeps it open for the trial
 *   place      the disciple in its zone, on (or within EXAMINE_REACH of) a spot tile
 *
 * The weather guarantee (core/calendar/weather.ts) leaves at least one valid
 * night per seed, so a disciple who knows enough is never locked out by luck.
 */
import { dayOf, moonPhaseOf, timeSlotOf } from '../calendar/time.ts';
import { TOTAL_SLOTS } from '../constants.ts';
import type { ClueId, ContentDB, QiyuDef, QiyuId, RunSaveState, SlotIndex, TilePos, Weather } from '../schema/index.ts';
import { chebyshev, EXAMINE_REACH } from '../world/zones.ts';

/** The calendar half: day, slot, weather and moon of `slot` fall in the window. */
export function windowOpen(def: QiyuDef, slot: SlotIndex, weather: readonly Weather[]): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_SLOTS) return false;
  const day = dayOf(slot);
  const w = def.window;
  if (day < w.days[0] || day > w.days[1]) return false;
  if (!w.slots.includes(timeSlotOf(slot))) return false;
  const today = weather[day - 1];
  if (today === undefined || !w.weathers.includes(today)) return false;
  return !w.moons || w.moons.includes(moonPhaseOf(day));
}

/** The knowledge half: a location clue, plus at least one other clue of this Qiyu. */
export function cluesSuffice(def: QiyuDef, clues: readonly ClueId[]): boolean {
  const held = def.clues.filter((c) => clues.includes(c));
  return held.some((c) => def.locationClues.includes(c)) && held.length >= 2;
}

/** The spot may be discovered now: the window is open, the clues suffice, and it is still dormant. */
export function canTrigger(run: RunSaveState, def: QiyuDef): boolean {
  return (
    run.world.qiyu[def.id] === 'dormant' &&
    windowOpen(def, run.calendar.slot, run.calendar.weather) &&
    cluesSuffice(def, run.world.clues)
  );
}

/** The spot exists for the disciple now (to be found, or knelt at once found). */
export function poolOpen(run: RunSaveState, def: QiyuDef): boolean {
  const status = run.world.qiyu[def.id];
  if (status !== 'dormant' && status !== 'triggered') return false;
  return windowOpen(def, run.calendar.slot, run.calendar.weather) && cluesSuffice(def, run.world.clues);
}

/** On a spot tile (`reach` 0) or within reach of one, in the Qiyu's zone. */
export function atSpot(run: RunSaveState, def: QiyuDef, reach = 0): boolean {
  const loc = run.world.location;
  return loc.zone === def.zone && def.spot.some((t: TilePos) => chebyshev(loc.tile, t) <= reach);
}

/** Whether the disciple can kneel at the triggered spot now (the commit check). */
export function canKneel(run: RunSaveState, def: QiyuDef): boolean {
  return run.world.qiyu[def.id] === 'triggered' && poolOpen(run, def) && atSpot(run, def, EXAMINE_REACH);
}

/** The Qiyu whose interactable this is, if any. */
export function qiyuOfInteractable(content: ContentDB, id: string): QiyuDef | undefined {
  return content.qiyu.all.find((q) => q.interactable === id);
}

/** Open spots in the disciple's zone, for the diorama (no hidden truth: the player knows the clues). */
export interface PerceivedQiyuSpot {
  readonly qiyu: QiyuId;
  readonly name: string;
  readonly spot: readonly TilePos[];
  readonly interactable: string;
  readonly status: 'dormant' | 'triggered';
}

export function openSpots(run: RunSaveState, content: ContentDB): PerceivedQiyuSpot[] {
  const out: PerceivedQiyuSpot[] = [];
  for (const def of content.qiyu.all) {
    if (def.zone !== run.world.location.zone || !poolOpen(run, def)) continue;
    const status = run.world.qiyu[def.id] === 'triggered' ? 'triggered' : 'dormant';
    out.push({ qiyu: def.id, name: def.name, spot: def.spot.map((t) => ({ ...t })), interactable: def.interactable, status });
  }
  return out;
}
