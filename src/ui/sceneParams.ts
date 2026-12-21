/**
 * @module ui/sceneParams
 * URL parameters for scripted checks and screenshots (docs/08 M2, docs/01 §7.3):
 *
 *   ?scene=title|diorama   start on the title card (default) or in the diorama
 *   ?scene=wheel           start on the Wheel (past lives and echoes, M7)
 *   ?scene=battle-test     dev: a fresh quick-start run thrown straight into a fight
 *   ?enc=<EncounterId>     …which encounter (default enc.spar_zhao)
 *   ?shot=establishing|command|counter   dev: hold the battle camera on one shot
 *   ?arena=<ArenaId>       dev: stage the battle on another arena (presentation only, M7)
 *   ?scene=minigame:<kind> dev: a fresh quick-start run with that minigame open
 *   ?tier=<1-5>            …at that tier (default 1)
 *   ?zone=<ZoneId>         dev: teleport the run to that zone's spawn
 *   ?at=<x>,<y>            dev: …or to that tile of it
 *   ?slot=<n>              dev: jump the calendar to slot n (0 = Day 1 Dawn)
 *   ?weather=<Weather>     presentation override only (the sim's weather is unchanged)
 *   ?freeze=1              deterministic rendering (no flicker, grain, rain motion or flashes)
 *   ?mute=1                start muted (freeze implies it: browser checks run muted)
 *
 * Pure: parses a query string; the caller decides what to apply.
 */
import { DEV_MINIGAMES, type DevMinigame } from '../core/run/devTools.ts';
import { WEATHERS, type Weather } from '../core/schema/primitives.ts';

/** What the app shows over the one canvas (a battle is the diorama's run, on stage). */
export type SceneKind = 'title' | 'creation' | 'diorama' | 'wheel';
export const BATTLE_SHOTS = ['establishing', 'command', 'counter'] as const;
export type BattleShot = (typeof BATTLE_SHOTS)[number];

export interface SceneParams {
  readonly scene: SceneKind | 'battle-test' | 'minigame';
  /** With scene 'minigame': which one, and its tier (1–5). */
  readonly minigame: DevMinigame | null;
  readonly tier: number;
  readonly encounter: string | null;
  readonly shot: BattleShot | null;
  readonly arena: string | null;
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
  const scene = q.get('scene');
  const enc = q.get('enc');
  const shot = q.get('shot');
  const arena = q.get('arena');
  const game = /^minigame:([a-z_]+)$/.exec(scene ?? '')?.[1] ?? null;
  const minigame = game !== null && (DEV_MINIGAMES as readonly string[]).includes(game) ? (game as DevMinigame) : null;
  const tierText = q.get('tier');
  return {
    scene: scene === 'diorama' || scene === 'battle-test' || scene === 'wheel' ? scene : minigame ? 'minigame' : 'title',
    minigame,
    tier: tierText !== null && /^[1-5]$/.test(tierText) ? Number(tierText) : 1,
    encounter: enc !== null && /^enc\.[a-z0-9_]+$/.test(enc) ? enc : null,
    shot: shot !== null && (BATTLE_SHOTS as readonly string[]).includes(shot) ? (shot as BattleShot) : null,
    arena: arena !== null && /^arena\.[a-z0-9_]+$/.test(arena) ? arena : null,
    zone: q.get('zone'),
    at: at ? { x: Number(at[1]), y: Number(at[2]) } : null,
    slot,
    weather: weather !== null && (WEATHERS as readonly string[]).includes(weather) ? (weather as Weather) : null,
    freeze,
    mute: freeze || q.get('mute') === '1',
  };
}
