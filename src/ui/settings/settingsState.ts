/**
 * @module ui/settings/settingsState
 * Player settings (docs/08 M8): quality preset, volumes, mute and the
 * accessibility switches. Persisted in localStorage under
 * `STORAGE_KEYS.settings`, apart from the run save and the reincarnation meta
 * (settings are the player's, not the disciple's: a new life keeps them).
 *
 * Pure: the shape, defaults, validation (every field is coerced and clamped,
 * so a hand-edited or older blob never breaks the boot) and load/save over a
 * `KeyValueStore`. `settingsStore.ts` is the live Zustand store.
 */
import { STORAGE_KEYS } from '../../core/constants.ts';
import type { KeyValueStore } from '../bridge/storage.ts';

export const QUALITY_PRESETS = ['low', 'medium', 'high'] as const;
export type QualityPreset = (typeof QUALITY_PRESETS)[number];

export const SETTINGS_VERSION = 1;

export interface Volumes {
  /** 0–1 each. */
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
}

export interface SettingsState {
  readonly version: typeof SETTINGS_VERSION;
  readonly quality: QualityPreset;
  readonly volume: Volumes;
  readonly muted: boolean;
  /** Screen-shake scale, 0 (none) – 1 (full). */
  readonly shake: number;
  /** No strobes: storm lightning and the red vignette flashes are suppressed. */
  readonly noFlashes: boolean;
  /**
   * Reduced motion: hit-stop at half length (never 0: the beat still reads),
   * no camera shake, no film grain or drifting particles, no pulsing setback
   * chromatic split.
   */
  readonly reducedMotion: boolean;
}

export const DEFAULT_SETTINGS: SettingsState = {
  version: SETTINGS_VERSION,
  quality: 'high',
  volume: { master: 0.8, music: 0.7, sfx: 0.9 },
  muted: false,
  shake: 1,
  noFlashes: false,
  reducedMotion: false,
};

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A number in [0, 1], rounded to hundredths; anything else falls back. */
function unit(x: unknown, fallback: number): number {
  return typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.min(1, Math.max(0, x)) * 100) / 100 : fallback;
}

const flag = (x: unknown, fallback: boolean): boolean => (typeof x === 'boolean' ? x : fallback);

/** Coerces anything (a parsed blob, a partial patch) into valid settings over `base`. */
export function validateSettings(raw: unknown, base: SettingsState = DEFAULT_SETTINGS): SettingsState {
  if (!isObject(raw)) return base;
  const vol = isObject(raw['volume']) ? raw['volume'] : {};
  const quality = raw['quality'];
  return {
    version: SETTINGS_VERSION,
    quality: QUALITY_PRESETS.includes(quality as QualityPreset) ? (quality as QualityPreset) : base.quality,
    volume: {
      master: unit(vol['master'], base.volume.master),
      music: unit(vol['music'], base.volume.music),
      sfx: unit(vol['sfx'], base.volume.sfx),
    },
    muted: flag(raw['muted'], base.muted),
    shake: unit(raw['shake'], base.shake),
    noFlashes: flag(raw['noFlashes'], base.noFlashes),
    reducedMotion: flag(raw['reducedMotion'], base.reducedMotion),
  };
}

export function serializeSettings(s: SettingsState): string {
  return JSON.stringify(validateSettings(s));
}

/** Reads settings; a missing, unparsable or foreign blob yields the defaults. */
export function loadSettings(store: KeyValueStore | null): SettingsState {
  if (!store) return DEFAULT_SETTINGS;
  try {
    const text = store.getItem(STORAGE_KEYS.settings);
    return text === null ? DEFAULT_SETTINGS : validateSettings(JSON.parse(text));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Writes settings; reports false where storage refuses (quota, private mode). */
export function saveSettings(store: KeyValueStore | null, s: SettingsState): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEYS.settings, serializeSettings(s));
    return true;
  } catch {
    return false;
  }
}

/** The settings patch a control may send: any field, volumes partially. */
export type SettingsPatch = Partial<Omit<SettingsState, 'version' | 'volume'>> & { readonly volume?: Partial<Volumes> };

export function applyPatch(s: SettingsState, patch: SettingsPatch): SettingsState {
  return validateSettings({ ...s, ...patch, volume: { ...s.volume, ...patch.volume } }, s);
}
