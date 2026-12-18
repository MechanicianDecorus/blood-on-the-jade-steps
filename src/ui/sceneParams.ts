/**
 * @module ui/sceneParams
 * URL parameters for scripted checks and screenshots (docs/08 M2, docs/01 §7.3):
 *
 *   ?scene=title|diorama   start on the title card (default) or in the diorama
 *   ?zone=<ZoneId>         dev: teleport the run to that zone's spawn
 *   ?at=<x>,<y>            dev: …or to that tile of it
 *   ?slot=<n>              dev: jump the calendar to slot n (0 = Day 1 Dawn)
 *   ?weather=<Weather>     presentation override only (the sim's weather is unchanged)
 *   ?freeze=1              deterministic rendering (no flicker, grain, rain motion or flashes)
 *   ?mute=1                start muted (freeze implies it: browser checks run muted)
 *
 * Pure: parses a query string; the caller decides what to apply.
 */
import { WEATHERS, type Weather } from '../core/schema/primitives.ts';

export type SceneKind = 'title' | 'diorama';

export interface SceneParams {
  readonly scene: SceneKind;
  readonly zone: string | null;
  readonly at: { readonly x: number; readonly y: number } | null;
  readonly slot: number | null;
  readonly weather: Weather | null;
  readonly freeze: boolean;
  readonly mute: boolean;
}

export function readSceneParams(search: string): SceneParams {
  const q = new URLSearchParams(search);
  const slotText = q.get('slot');
  const slot = slotText !== null && /^\d+$/.test(slotText) ? Number(slotText) : null;
  const weather = q.get('weather');
  const freeze = q.get('freeze') === '1';
  const at = /^(\d+),(\d+)$/.exec(q.get('at') ?? '');
  return {
    scene: q.get('scene') === 'diorama' ? 'diorama' : 'title',
    zone: q.get('zone'),
    at: at ? { x: Number(at[1]), y: Number(at[2]) } : null,
    slot,
    weather: weather !== null && (WEATHERS as readonly string[]).includes(weather) ? (weather as Weather) : null,
    freeze,
    mute: freeze || q.get('mute') === '1',
  };
}
