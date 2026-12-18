/**
 * @module ui/debugHook
 * `window.__BOJS__`: the scripted-inspection surface Playwright (and Claude
 * Code via headless Chromium) uses to read state and drive the game without
 * scraping pixels (docs/01 §4.3).
 *
 *   M0  coreApiVersion · ready() · seed() · previewSlot()
 *   M1  state()     perceived snapshot (Perception Firewall: no flaws, no forged
 *                   merit flags, no RNG) or null before a run exists
 *       dispatch()  GameCommand → the DomainEvents it produced
 *       capsule()   { seed, creation, commands } repro capsule, or null
 *       events()    the stamped event ring buffer; eventSeq() its cursor
 *       dev only:   newRun(overrides?) quick-start · rawRun() the raw save
 *   M2  renderInfo()  { calls, triangles, frames } of the last rendered frame
 *       scene()       'title' | 'diorama'
 *       audio()       { state, muted, voices, sampleRate } of the Web Audio engine
 *       projectTile(x, y)  page pixel of a tile's walking surface in the current
 *                     zone (for pixel probes such as the shadow check)
 *       dev only:   teleport(zone, x?, y?) · setSlot(i): devTools patches that
 *                   bypass the reducer and drop the repro capsule
 *   M3  battle()      the perceived battle (shown telegraphs only) or null
 *       fighters()    each fighter's sprite quad in page pixels (for probes)
 *       dev only:   startBattle(enc) opens an encounter on the spot (a devTools
 *                   patch) · battleShot(shot | null) holds the battle camera ·
 *                   hideFighters(ids) takes fighters off the stage for a diff
 */
import { CORE_API_VERSION } from '../core/index.ts';
import type { AudioStatus } from '../audio/engine.ts';
import type { CreateRunResult } from '../core/run/createRun.ts';
import { devSetSlot, devStartBattle, devTeleport, type DevPatch } from '../core/run/devTools.ts';
import type { ReplayCapsule } from '../core/run/replay.ts';
import type { PerceivedRun } from '../core/scrutiny/perceive.ts';
import type { PerceivedBattle } from '../core/scrutiny/perceiveBattle.ts';
import type { CombatantId, CreationChoices, DomainEvent, EncounterId, GameCommand, RunSaveState, ZoneId } from '../core/schema/index.ts';
import { standPoint } from '../engine/diorama/plan.ts';
import { fighterBoxes, hideFighters, type FighterBox } from '../engine/battle/probe.ts';
import { projectWorld, renderInfo, type RenderInfo } from '../engine/renderInfo.tsx';
import { audioStatus } from './audio.ts';
import { selectPerceived } from './bridge/selectors.ts';
import { devCreation } from './devRun.ts';
import type { BattleShot, SceneKind } from './sceneParams.ts';
import { gameContent, gameStore, useAppStore, type StampedEvent } from './store.ts';

export interface BojsDebugHook {
  readonly coreApiVersion: string;
  /** True once the R3F canvas has been created. */
  ready(): boolean;
  seed(): string;
  previewSlot(): number;
  state(): PerceivedRun | null;
  dispatch(cmd: GameCommand): readonly DomainEvent[];
  capsule(): ReplayCapsule | null;
  events(): readonly StampedEvent[];
  eventSeq(): number;
  renderInfo(): RenderInfo;
  scene(): SceneKind;
  audio(): AudioStatus;
  /** `dx`, `dz` (0–1) pick a point within the tile; the centre by default. */
  projectTile(x: number, y: number, dx?: number, dz?: number): { x: number; y: number } | null;
  /** Dev builds only. */
  newRun?(overrides?: Partial<CreationChoices>): CreateRunResult;
  /** Dev builds only: hidden truth included. Never use it to drive gameplay. */
  rawRun?(): RunSaveState | null;
  /** Dev builds only: move to a zone (its spawn unless x and y are given). */
  teleport?(zone: ZoneId, x?: number, y?: number): DevPatch;
  /** Dev builds only: jump the calendar to slot i (0 = Day 1 Dawn). */
  setSlot?(slot: number): DevPatch;
  /** The battle through the Perception Firewall, or null outside one. */
  battle(): PerceivedBattle | null;
  /** Dev builds only: open an encounter now. */
  startBattle?(encounter: EncounterId): DevPatch;
  /** Each battle fighter's sprite quad in page pixels (empty outside a battle). */
  fighters(): readonly FighterBox[];
  /** Dev builds only: hold the battle camera on a shot (null: let it choose). */
  battleShot?(shot: BattleShot | null): void;
  /** Dev builds only: take these fighters off the stage (an empty list restores them). */
  hideFighters?(ids: readonly string[]): void;
}

declare global {
  interface Window {
    __BOJS__?: BojsDebugHook;
  }
}

export function installDebugHook(dev: boolean = import.meta.env.DEV): void {
  const hook: BojsDebugHook = {
    coreApiVersion: CORE_API_VERSION,
    ready: () => useAppStore.getState().sceneReady,
    seed: () => useAppStore.getState().seed,
    previewSlot: () => useAppStore.getState().previewSlot,
    state: () => selectPerceived(gameStore.getState().run),
    dispatch: (cmd) => gameStore.getState().dispatch(cmd),
    capsule: () => gameStore.getState().capsule,
    events: () => gameStore.getState().events,
    eventSeq: () => gameStore.getState().eventSeq,
    renderInfo,
    scene: () => useAppStore.getState().scene,
    audio: audioStatus,
    projectTile: (x, y, dx = 0.5, dz = 0.5) => {
      const run = gameStore.getState().run;
      const zone = gameContent.zones.find(selectPerceived(run)?.world.location.zone ?? 'zone.outer_courtyard');
      if (!zone) return null;
      const [, wy] = standPoint(zone, { x, y });
      return projectWorld(x + dx, wy, y + dz);
    },
    battle: () => selectPerceived(gameStore.getState().run)?.battle ?? null,
    fighters: fighterBoxes,
  };
  if (dev) {
    hook.newRun = (overrides = {}) => gameStore.getState().newRun({ ...devCreation(useAppStore.getState().seed), ...overrides });
    hook.rawRun = () => gameStore.getState().run;
    hook.teleport = (zone, x, y) =>
      gameStore.getState().devPatch((run) => devTeleport(run, zone, x === undefined || y === undefined ? null : { x, y }, gameContent));
    hook.setSlot = (slot) => gameStore.getState().devPatch((run) => devSetSlot(run, slot));
    hook.startBattle = (encounter) => gameStore.getState().devPatch((run) => devStartBattle(run, encounter, gameContent));
    hook.battleShot = (shot) => useAppStore.getState().setBattleShot(shot);
    hook.hideFighters = (ids) => hideFighters(ids as readonly CombatantId[]);
  }
  window.__BOJS__ = hook;
}
