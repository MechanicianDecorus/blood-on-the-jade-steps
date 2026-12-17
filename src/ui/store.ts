/**
 * @module ui/store
 * Zustand State Bridge (M0 stub). In M1 this grows into the full bridge from
 * docs/01 §4: { meta, run, view, events, dispatch(cmd) } wrapping the pure core
 * reducer. For now it holds the seed and a preview slot to prove the wiring.
 */
import { create } from 'zustand';
import { TOTAL_SLOTS } from '../core/constants';

export interface AppState {
  readonly seed: string;
  readonly previewSlot: number;
  readonly sceneReady: boolean;
  setSeed(seed: string): void;
  advancePreviewSlot(): void;
  markSceneReady(): void;
}

function initialSeed(): string {
  if (typeof window === 'undefined') return 'jade-0001';
  return new URLSearchParams(window.location.search).get('seed') ?? 'jade-0001';
}

export const useAppStore = create<AppState>()((set) => ({
  seed: initialSeed(),
  previewSlot: 0,
  sceneReady: false,
  setSeed: (seed) => set({ seed }),
  advancePreviewSlot: () => set((s) => ({ previewSlot: (s.previewSlot + 1) % TOTAL_SLOTS })),
  markSceneReady: () => set({ sceneReady: true }),
}));
