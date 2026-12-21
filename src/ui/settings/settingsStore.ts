/**
 * @module ui/settings/settingsStore
 * The live settings (docs/08 M8): a Zustand store over `settingsState.ts`,
 * persisted to localStorage on every change and mirrored where it acts:
 *
 * - the engine's share (quality, shake, flashes, motion) → `engine/settings.ts`
 * - mute → the app store's `muted` (the HUD's Sound button and the engine);
 *   `?mute=1` / `?freeze=1` force mute for the session without saving it
 * - `data-quality`, `data-reduced-motion` and `data-no-flashes` on <html>, so
 *   CSS and browser checks can see them
 *
 * Volumes reach the audio engine through `ui/audio.ts`.
 */
import { create } from 'zustand';
import { setEngineSettings } from '../../engine/settings.ts';
import { browserStore, type KeyValueStore } from '../bridge/storage.ts';
import { useAppStore } from '../store.ts';
import { applyPatch, loadSettings, saveSettings, type SettingsPatch, type SettingsState } from './settingsState.ts';

export interface SettingsStore {
  readonly settings: SettingsState;
  /** The settings modal is open. */
  readonly open: boolean;
  update(patch: SettingsPatch): void;
  setOpen(open: boolean): void;
}

const storage: KeyValueStore | null = browserStore();

function mirror(s: SettingsState): void {
  setEngineSettings({ quality: s.quality, shake: s.shake, noFlashes: s.noFlashes, reducedMotion: s.reducedMotion });
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.dataset['quality'] = s.quality;
    root.dataset['reducedMotion'] = String(s.reducedMotion);
    root.dataset['noFlashes'] = String(s.noFlashes);
  }
}

const initial = loadSettings(storage);
mirror(initial);

export const useSettingsStore = create<SettingsStore>()((set, get) => ({
  settings: initial,
  open: false,
  update(patch) {
    const next = applyPatch(get().settings, patch);
    saveSettings(storage, next);
    mirror(next);
    set({ settings: next });
    if (patch.muted !== undefined) useAppStore.getState().setMuted(next.muted);
  },
  setOpen: (open) => set({ open }),
}));

/** The HUD's Sound button: flips mute, persists it, and lifts a session's forced mute. */
export function toggleMute(): void {
  useSettingsStore.getState().update({ muted: !useAppStore.getState().muted });
}

/** Saved settings mute the app at boot (the URL's forced mute is applied by the app store). */
if (initial.muted && !useAppStore.getState().muted) useAppStore.getState().setMuted(true);
