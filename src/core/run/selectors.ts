/**
 * @module core/run/selectors
 * Pure readers over RunSaveState that rules, activities and perception share.
 * No rule logic and no hidden-truth filtering here: what the player may see
 * is decided only by core/scrutiny/perceive.ts (Perception Firewall, docs/01 §4.1).
 */
import { TOTAL_SLOTS } from '../constants.ts';
import { invariant } from '../assert.ts';
import { dayOf, timeSlotOf } from '../calendar/time.ts';
import type {
  ContentDB,
  Day,
  ItemId,
  ItemInstance,
  ItemInstanceId,
  Loadout,
  MeritState,
  RealmLayerDef,
  RunSaveState,
  TimeSlot,
  Weather,
} from '../schema/index.ts';

/** The slot index clamped into the calendar (a finished run may sit on its last slot). */
function calendarSlot(run: RunSaveState): number {
  return Math.min(Math.max(run.calendar.slot, 0), TOTAL_SLOTS - 1);
}

export function currentDay(run: RunSaveState): Day {
  return dayOf(calendarSlot(run));
}

export function currentTimeSlot(run: RunSaveState): TimeSlot {
  return timeSlotOf(calendarSlot(run));
}

export function weatherOn(run: RunSaveState, day: Day): Weather {
  return run.calendar.weather[day - 1] ?? 'clear';
}

export function todayWeather(run: RunSaveState): Weather {
  return weatherOn(run, currentDay(run));
}

/**
 * Merit accounting (docs/06 §7.2): `earned` is every credit including forged
 * ones, `falsified` is the forged subset of `earned`, `spent` is every debit.
 * Net merit, the figure the Assessment scores, is `earned − spent`.
 */
export function netMerit(merit: MeritState): number {
  return merit.earned - merit.spent;
}

export function itemCount(run: RunSaveState, item: ItemId): number {
  let n = 0;
  for (const inst of run.inventory.items) if (inst.def === item) n += inst.qty;
  return n;
}

export function findInstance(run: RunSaveState, id: ItemInstanceId): ItemInstance | undefined {
  return run.inventory.items.find((i) => i.id === id);
}

export function equippedIds(loadout: Loadout): ItemInstanceId[] {
  const out: ItemInstanceId[] = [];
  for (const id of [loadout.weapon, ...loadout.relics, ...loadout.belt]) if (id !== null) out.push(id);
  return out;
}

export function isEquipped(loadout: Loadout, id: ItemInstanceId): boolean {
  return equippedIds(loadout).includes(id);
}

/** Numeric part of an instance id (`ii.12` → 12). */
export function instanceSeq(id: ItemInstanceId): number {
  return Number(id.slice(3));
}

export function layerDef(content: ContentDB, layer: number): RealmLayerDef {
  const def = content.realmLayers.find((l) => l.layer === layer);
  invariant(def, `no RealmLayerDef for layer ${layer}`);
  return def;
}

export function maxLayer(content: ContentDB): number {
  let max = 0;
  for (const l of content.realmLayers) max = Math.max(max, l.layer);
  return max;
}
