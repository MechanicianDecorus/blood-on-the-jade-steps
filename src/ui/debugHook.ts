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
 */
import { CORE_API_VERSION } from '../core/index.ts';
import type { CreateRunResult } from '../core/run/createRun.ts';
import type { ReplayCapsule } from '../core/run/replay.ts';
import type { PerceivedRun } from '../core/scrutiny/perceive.ts';
import type { CreationChoices, DomainEvent, GameCommand, RunSaveState } from '../core/schema/index.ts';
import { selectPerceived } from './bridge/selectors.ts';
import { devCreation } from './devRun.ts';
import { gameStore, useAppStore, type StampedEvent } from './store.ts';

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
  /** Dev builds only. */
  newRun?(overrides?: Partial<CreationChoices>): CreateRunResult;
  /** Dev builds only: hidden truth included. Never use it to drive gameplay. */
  rawRun?(): RunSaveState | null;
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
  };
  if (dev) {
    hook.newRun = (overrides = {}) => gameStore.getState().newRun({ ...devCreation(useAppStore.getState().seed), ...overrides });
    hook.rawRun = () => gameStore.getState().run;
  }
  window.__BOJS__ = hook;
}
