/**
 * @module ui/controls
 * Free-roam input rules (docs/03 §3.1, docs/08 M2): which key walks where, and
 * what `E`/`Space` examines. Pure functions here; `useDioramaControls` binds
 * them to the keyboard with a held-key repeat matched to the step tween.
 *
 * Grid north is up the screen-right diagonal (the camera looks from the
 * south-east), so W/↑ walks north (−y), D/→ east, S/↓ south, A/← west.
 */
import { DIRECTION_DELTAS, EXAMINE_REACH } from '../core/world/zones.ts';
import type { Facing, InteractableId, TilePos } from '../core/schema/primitives.ts';
import type { ZoneDef } from '../core/schema/world.ts';

/** Held-key repeat: one step per tween (engine `STEP_SECONDS` = 0.18 s). */
export const STEP_REPEAT_MS = 180;

const KEY_DIRECTIONS: Readonly<Record<string, Facing>> = {
  w: 'n',
  arrowup: 'n',
  d: 'e',
  arrowright: 'e',
  s: 's',
  arrowdown: 's',
  a: 'w',
  arrowleft: 'w',
};

export function keyDirection(key: string): Facing | null {
  return KEY_DIRECTIONS[key.toLowerCase()] ?? null;
}

export function isExamineKey(key: string): boolean {
  return key === ' ' || key.toLowerCase() === 'e';
}

const chebyshev = (a: TilePos, b: TilePos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * What `E` examines: the interactable on the faced tile, else the nearest one
 * within reach (ties broken by the zone's listing order), else nothing.
 */
export function examineTarget(zone: ZoneDef, at: TilePos, facing: Facing): InteractableId | null {
  const d = DIRECTION_DELTAS[facing];
  const ahead = { x: at.x + d.dx, y: at.y + d.dy };
  const faced = zone.interactables.find((o) => o.at.x === ahead.x && o.at.y === ahead.y);
  if (faced) return faced.id;
  let best: { id: InteractableId; d: number } | null = null;
  for (const o of zone.interactables) {
    const dist = chebyshev(at, o.at);
    if (dist <= EXAMINE_REACH && (!best || dist < best.d)) best = { id: o.id, d: dist };
  }
  return best?.id ?? null;
}
