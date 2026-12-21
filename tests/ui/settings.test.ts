/**
 * M8 gate (docs/08 M8): player settings. Defaults, validation (every field
 * coerced and clamped, so a hand-edited or older blob never breaks the boot),
 * a round trip through storage kept apart from the run save and the meta,
 * partial volume patches, and the live store mirroring the engine's share
 * (quality, shake, flashes, motion) and the app's mute.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../src/core/constants';
import { currentFeelScales, engineSettings } from '../../src/engine/settings';
import { memoryStore } from '../../src/ui/bridge/storage';
import {
  DEFAULT_SETTINGS,
  QUALITY_PRESETS,
  SETTINGS_VERSION,
  applyPatch,
  loadSettings,
  saveSettings,
  serializeSettings,
  validateSettings,
  type SettingsState,
} from '../../src/ui/settings/settingsState';
import { toggleMute, useSettingsStore } from '../../src/ui/settings/settingsStore';
import { useAppStore } from '../../src/ui/store';

const CUSTOM: SettingsState = {
  version: SETTINGS_VERSION,
  quality: 'low',
  volume: { master: 0.35, music: 0.2, sfx: 1 },
  muted: true,
  shake: 0.5,
  noFlashes: true,
  reducedMotion: true,
};

describe('settings state', () => {
  it('defaults to High quality, audible, full shake and no accessibility switches', () => {
    expect(QUALITY_PRESETS).toEqual(['low', 'medium', 'high']);
    expect(DEFAULT_SETTINGS).toEqual({
      version: 1,
      quality: 'high',
      volume: { master: 0.8, music: 0.7, sfx: 0.9 },
      muted: false,
      shake: 1,
      noFlashes: false,
      reducedMotion: false,
    });
  });

  it('round-trips through storage under its own key, apart from the run and the meta', () => {
    const store = memoryStore();
    expect(saveSettings(store, CUSTOM)).toBe(true);
    expect([...store.data.keys()]).toEqual([STORAGE_KEYS.settings]);
    expect(STORAGE_KEYS.settings).not.toBe(STORAGE_KEYS.run);
    expect(STORAGE_KEYS.settings).not.toBe(STORAGE_KEYS.meta);
    expect(loadSettings(store)).toEqual(CUSTOM);
    expect(JSON.parse(serializeSettings(CUSTOM))).toEqual(CUSTOM);
  });

  it('a missing, corrupt or foreign blob loads the defaults; no storage at all does too', () => {
    expect(loadSettings(memoryStore())).toBe(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStore({ [STORAGE_KEYS.settings]: '{not json' }))).toBe(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStore({ [STORAGE_KEYS.settings]: '[1,2,3]' }))).toBe(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStore({ [STORAGE_KEYS.settings]: 'null' }))).toBe(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toBe(DEFAULT_SETTINGS);
    expect(saveSettings(null, CUSTOM)).toBe(false);
  });

  it('a refusing store (quota, private mode) reports false instead of throwing', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
    expect(saveSettings(full, CUSTOM)).toBe(false);
    const broken = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {}, removeItem: () => {} };
    expect(loadSettings(broken)).toBe(DEFAULT_SETTINGS);
  });

  it('validation coerces each field on its own: bad values fall back, numbers clamp to 0–1', () => {
    const v = validateSettings({
      version: 99,
      quality: 'ultra',
      volume: { master: 7, music: -2, sfx: 'loud' },
      muted: 'yes',
      shake: 0.333333,
      noFlashes: true,
      reducedMotion: 1,
      extra: 'ignored',
    });
    expect(v).toEqual({
      version: 1,
      quality: 'high',
      volume: { master: 1, music: 0, sfx: 0.9 },
      muted: false,
      shake: 0.33,
      noFlashes: true,
      reducedMotion: false,
    });
    expect(validateSettings({ volume: [0.1], shake: Number.NaN }).volume).toEqual(DEFAULT_SETTINGS.volume);
    expect(validateSettings({ shake: Number.POSITIVE_INFINITY }).shake).toBe(1);
    // An older or partial blob keeps what it has and defaults the rest.
    expect(validateSettings({ quality: 'medium' })).toEqual({ ...DEFAULT_SETTINGS, quality: 'medium' });
  });

  it('patches touch only what they name, volumes channel by channel', () => {
    const s = applyPatch(CUSTOM, { volume: { music: 0.6 } });
    expect(s.volume).toEqual({ master: 0.35, music: 0.6, sfx: 1 });
    expect(s.quality).toBe('low');
    expect(applyPatch(s, { reducedMotion: false }).reducedMotion).toBe(false);
    expect(applyPatch(s, { shake: 4 }).shake).toBe(1);
    // A bad patch value keeps the current one, not the default.
    expect(applyPatch(s, { quality: 'ultra' as never }).quality).toBe('low');
  });
});

describe('the live settings store', () => {
  afterEach(() => {
    useSettingsStore.getState().update(DEFAULT_SETTINGS);
    useAppStore.getState().setMuted(false);
  });

  it('mirrors quality, shake, flashes and motion to the engine', () => {
    useSettingsStore.getState().update({ quality: 'low', reducedMotion: true, noFlashes: true, shake: 0.4 });
    expect(useSettingsStore.getState().settings).toMatchObject({ quality: 'low', reducedMotion: true, noFlashes: true, shake: 0.4 });
    expect(engineSettings()).toEqual({ quality: 'low', shake: 0.4, noFlashes: true, reducedMotion: true });
    const scales = currentFeelScales();
    expect(scales.hitStop).toBe(0.5);
    expect(scales.shake).toBe(0);
    expect(scales.flash).toBe(0);
    useSettingsStore.getState().update({ reducedMotion: false });
    expect(currentFeelScales().shake).toBeCloseTo(0.4, 9);
  });

  it('the Sound buttons and the M key share one persisted mute with the app', () => {
    expect(useAppStore.getState().muted).toBe(false);
    toggleMute();
    expect(useAppStore.getState().muted).toBe(true);
    expect(useSettingsStore.getState().settings.muted).toBe(true);
    toggleMute();
    expect(useAppStore.getState().muted).toBe(false);
    expect(useSettingsStore.getState().settings.muted).toBe(false);
    // A session's forced mute (?mute=1) lifts on the first toggle and saves "sound on".
    useAppStore.getState().setMuted(true);
    toggleMute();
    expect(useAppStore.getState().muted).toBe(false);
    expect(useSettingsStore.getState().settings.muted).toBe(false);
  });

  it('opens and closes the modal without touching the settings', () => {
    const before = useSettingsStore.getState().settings;
    useSettingsStore.getState().setOpen(true);
    expect(useSettingsStore.getState().open).toBe(true);
    useSettingsStore.getState().setOpen(false);
    expect(useSettingsStore.getState().settings).toBe(before);
  });
});
