/**
 * @module ui/debugHook
 * `window.__BOJS__`: the scripted-inspection surface Playwright (and Claude
 * Code via headless Chromium) uses to read state and wait for readiness
 * without scraping pixels. Grows with the bridge (docs/01 §4.3).
 */
import { CORE_API_VERSION } from '../core';
import { useAppStore } from './store';

export interface BojsDebugHook {
  readonly coreApiVersion: string;
  /** True once the R3F canvas has been created. */
  ready(): boolean;
  seed(): string;
  previewSlot(): number;
}

declare global {
  interface Window {
    __BOJS__?: BojsDebugHook;
  }
}

export function installDebugHook(): void {
  window.__BOJS__ = {
    coreApiVersion: CORE_API_VERSION,
    ready: () => useAppStore.getState().sceneReady,
    seed: () => useAppStore.getState().seed,
    previewSlot: () => useAppStore.getState().previewSlot,
  };
}
