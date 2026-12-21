/**
 * @module engine/settings
 * What the player's settings mean to the renderer (docs/08 M8): the quality
 * presets and the accessibility scales on game feel. The UI owns the
 * persisted settings (ui/settings) and pushes the engine's share here with
 * `setEngineSettings`; scene components read it with `useEngineSettings()`
 * (or `engineSettings()` inside a frame loop).
 *
 *   quality        Low: no depth of field, film grain or 3D LUT, a 1024²
 *                  shadow map and a device-pixel ratio of 1. Medium: the LUT
 *                  and grain, no depth of field, dpr ≤ 1.5. High: everything.
 *   shake          camera-shake scale 0–1
 *   noFlashes      storm lightning, the red backlash vignette and the
 *                  breakthrough's bloom burst are held to a glow, never a strobe
 *   reducedMotion  hit-stop at half length (never 0), no camera shake, no
 *                  grain, still particles, a steady (unpulsed) setback overlay
 */
import { useSyncExternalStore } from 'react';

export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export interface EngineSettings {
  readonly quality: QualityLevel;
  /** Camera-shake scale 0–1. */
  readonly shake: number;
  readonly noFlashes: boolean;
  readonly reducedMotion: boolean;
}

export const DEFAULT_ENGINE_SETTINGS: EngineSettings = { quality: 'high', shake: 1, noFlashes: false, reducedMotion: false };

export interface QualityProfile {
  /** Device-pixel-ratio cap. */
  readonly dpr: number;
  readonly shadowMapSize: number;
  readonly depthOfField: boolean;
  readonly filmGrain: boolean;
  readonly lut: boolean;
  /** Tilt-shift samples (the diorama's miniature blur). */
  readonly tiltShiftSamples: number;
}

export const QUALITY_PROFILES: Readonly<Record<QualityLevel, QualityProfile>> = {
  low: { dpr: 1, shadowMapSize: 1024, depthOfField: false, filmGrain: false, lut: false, tiltShiftSamples: 4 },
  medium: { dpr: 1.5, shadowMapSize: 2048, depthOfField: false, filmGrain: true, lut: true, tiltShiftSamples: 6 },
  high: { dpr: 2, shadowMapSize: 2048, depthOfField: true, filmGrain: true, lut: true, tiltShiftSamples: 8 },
};

/** How strongly each feel effect plays under the current settings. */
export interface FeelScales {
  /** Hit-stop length multiplier: 1, or 0.5 under reduced motion (never 0: the beat still reads). */
  readonly hitStop: number;
  /** Camera-shake multiplier (0 under reduced motion). */
  readonly shake: number;
  /** Full-screen flash multiplier (storm lightning, the breakthrough's bloom burst): 0 under no-flashes. */
  readonly flash: number;
  /** The red backlash vignette: held to a dim glow (0.3) under no-flashes, never a strobe. */
  readonly vignette: number;
  /** Film grain allowed. */
  readonly grain: boolean;
  /** Particle drift multiplier (petals, rain, motes): 0.2 under reduced motion. */
  readonly particles: number;
  /** Whether overlays may pulse (the setback chromatic split). */
  readonly pulse: boolean;
  /** Engine time-dilation allowed (the breakthrough's slow second). */
  readonly dilation: boolean;
}

/** The reduced-motion hit-stop scale: half length, never 0. */
export const REDUCED_HIT_STOP = 0.5;
/** The backlash vignette's ceiling under no-flashes. */
export const NO_FLASH_VIGNETTE = 0.3;

export function feelScales(s: EngineSettings): FeelScales {
  const rm = s.reducedMotion;
  return {
    hitStop: rm ? REDUCED_HIT_STOP : 1,
    shake: rm ? 0 : Math.min(1, Math.max(0, s.shake)),
    flash: s.noFlashes ? 0 : 1,
    vignette: s.noFlashes ? NO_FLASH_VIGNETTE : 1,
    grain: !rm && QUALITY_PROFILES[s.quality].filmGrain,
    particles: rm ? 0.2 : 1,
    pulse: !rm && !s.noFlashes,
    dilation: !rm,
  };
}

// ── The live settings (a tiny external store; React reads it with useSyncExternalStore) ──
let current: EngineSettings = DEFAULT_ENGINE_SETTINGS;
let scales: FeelScales = feelScales(current);
const listeners = new Set<() => void>();

export function setEngineSettings(next: EngineSettings): void {
  if (
    next.quality === current.quality &&
    next.shake === current.shake &&
    next.noFlashes === current.noFlashes &&
    next.reducedMotion === current.reducedMotion
  )
    return;
  current = next;
  scales = feelScales(next);
  for (const l of listeners) l();
}

export function engineSettings(): EngineSettings {
  return current;
}

/** The feel scales for the current settings (cheap: recomputed only on change). */
export function currentFeelScales(): FeelScales {
  return scales;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useEngineSettings(): EngineSettings {
  return useSyncExternalStore(subscribe, engineSettings, engineSettings);
}
