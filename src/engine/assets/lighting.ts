/**
 * @module engine/assets/lighting
 * Time-of-day lighting presets and weather visuals (docs/02 §3.4 and §3.6).
 * Pure data plus the small pure functions that combine them; the TimeOfDay
 * rig in `engine/diorama/lighting.tsx` applies the result to three.js lights.
 *
 * Directions: grid x runs east (+x), grid y runs south (+z), so north is −z.
 * Azimuth is measured clockwise from north (90° = east). The camera looks from
 * the south-east, so a western afternoon sun throws shadows toward the viewer.
 */
import type { MoonPhase, TimeSlot, Weather, ZoneId } from '../../core/schema/primitives.ts';
import type { ArenaLighting, LightingPreset, WeatherVisual } from './schema.ts';

export const LIGHTING: Readonly<Record<TimeSlot, LightingPreset>> = {
  dawn: {
    slot: 'dawn',
    sun: { color: '#ffd9b0', intensity: 1.4, azimuthDeg: 100, elevationDeg: 12 },
    hemi: { sky: '#9db7d6', ground: '#3c3a46', intensity: 0.9 },
    fog: { color: '#c9cfdc', near: 12, far: 40 },
    lanternMult: 0.4,
    bloom: { intensity: 0.8, threshold: 0.75 },
    grade: { hue: -0.04, saturation: 0.05, contrast: 0, warmth: -0.15 },
  },
  morning: {
    slot: 'morning',
    sun: { color: '#fff4e0', intensity: 2.2, azimuthDeg: 145, elevationDeg: 48 },
    hemi: { sky: '#b9d4ee', ground: '#4d4a3f', intensity: 1.0 },
    fog: { color: '#dfe6ee', near: 20, far: 60 },
    lanternMult: 0,
    bloom: { intensity: 0.6, threshold: 0.85 },
    grade: { hue: 0, saturation: 0, contrast: 0, warmth: 0 },
  },
  afternoon: {
    slot: 'afternoon',
    sun: { color: '#ffd08a', intensity: 2.0, azimuthDeg: 240, elevationDeg: 28 },
    hemi: { sky: '#e0c9a0', ground: '#4a3d2d', intensity: 0.9 },
    fog: { color: '#e6d3b3', near: 18, far: 55 },
    lanternMult: 0.2,
    bloom: { intensity: 0.8, threshold: 0.75 },
    grade: { hue: 0.02, saturation: 0.08, contrast: 0.03, warmth: 0.15 },
  },
  night: {
    slot: 'night',
    sun: { color: '#7d8fd8', intensity: 0.35, azimuthDeg: 200, elevationDeg: 40 },
    hemi: { sky: '#1d2238', ground: '#0c0b10', intensity: 0.55 },
    fog: { color: '#141826', near: 8, far: 30 },
    lanternMult: 1.0,
    bloom: { intensity: 1.1, threshold: 0.6 },
    grade: { hue: -0.06, saturation: -0.2, contrast: 0.1, warmth: -0.3 },
  },
};

export const WEATHER_VISUALS: Readonly<Record<Weather, WeatherVisual>> = {
  clear: { weather: 'clear', particles: 'none', fogMult: 1.0, sunMult: 1.0, lightningFlashes: false },
  overcast: { weather: 'overcast', particles: 'none', fogMult: 1.2, sunMult: 0.6, lightningFlashes: false },
  mist: { weather: 'mist', particles: 'mist', fogMult: 0.55, sunMult: 0.7, lightningFlashes: false },
  drizzle: { weather: 'drizzle', particles: 'rain', fogMult: 0.9, sunMult: 0.6, lightningFlashes: false },
  thunderstorm: { weather: 'thunderstorm', particles: 'storm', fogMult: 0.7, sunMult: 0.3, lightningFlashes: true },
};

/** Extra grading per weather (docs/02 §3.6 "Extra" column). */
export const WEATHER_GRADE: Readonly<Record<Weather, { readonly desaturate: number; readonly bloomThresholdDelta: number }>> = {
  clear: { desaturate: 0, bloomThresholdDelta: 0 },
  overcast: { desaturate: 0.15, bloomThresholdDelta: 0 },
  mist: { desaturate: 0.05, bloomThresholdDelta: -0.1 },
  drizzle: { desaturate: 0.1, bloomThresholdDelta: 0 },
  thunderstorm: { desaturate: 0.2, bloomThresholdDelta: 0 },
};

/** Moonlight by phase (docs/02 §3.4): new 0.15, quarter 0.3, full 0.5. */
export const MOONLIGHT: Readonly<Record<MoonPhase, number>> = {
  new: 0.15,
  waxing_crescent: 0.22,
  first_quarter: 0.3,
  waxing_gibbous: 0.4,
  full: 0.5,
  waning_gibbous: 0.4,
  last_quarter: 0.3,
  waning_crescent: 0.22,
};

export interface ResolvedLighting {
  readonly preset: LightingPreset;
  readonly weather: WeatherVisual;
  /** Final sun (or moon) intensity after weather and moon phase. */
  readonly sunIntensity: number;
  readonly fogNear: number;
  readonly fogFar: number;
  /** Unit vector pointing FROM the ground TOWARD the sun. */
  readonly sunDir: readonly [x: number, y: number, z: number];
  readonly lanternMult: number;
  readonly saturation: number;
  readonly bloomThreshold: number;
  /** The arena's or zone's lantern bounce, if any (scaled by `lanternMult` in the rig). */
  readonly glow: ArenaLighting['glow'] | null;
}

/**
 * Zones that bend the time-of-day light the way an arena does (docs/02 §3.4).
 * The Black Market's stalls and hanging lanterns wash its alleys amber at
 * night; the rig still lights only six lanterns (MAX_LANTERN_LIGHTS).
 */
export const ZONE_LIGHTING: Readonly<Partial<Record<ZoneId, ArenaLighting>>> = {
  'zone.black_market': { glow: { color: '#9a5a2a', amount: 0.55 } },
};

const DEG = Math.PI / 180;

/**
 * Combines a slot preset, the weather and (at night) the moon phase. Pure.
 * A battle arena may turn the sun for its composition, keep its lanterns lit,
 * thin its fog and lift its colour (`ArenaLighting`); the slot still decides
 * the light's colour and strength.
 */
export function resolveLighting(slot: TimeSlot, weather: Weather, moon: MoonPhase, arena?: ArenaLighting): ResolvedLighting {
  const base0 = LIGHTING[slot];
  const preset: LightingPreset = arena
    ? {
        ...base0,
        sun: {
          ...base0.sun,
          azimuthDeg: arena.sunAzimuthDeg ?? base0.sun.azimuthDeg,
          elevationDeg: arena.sunElevationDeg ?? base0.sun.elevationDeg,
        },
      }
    : base0;
  const w = WEATHER_VISUALS[weather];
  const g = WEATHER_GRADE[weather];
  const base = slot === 'night' ? MOONLIGHT[moon] : preset.sun.intensity;
  const az = preset.sun.azimuthDeg * DEG;
  const el = preset.sun.elevationDeg * DEG;
  const horiz = Math.cos(el);
  // Clockwise from north (−z): east (+x) at 90°, south (+z) at 180°.
  const sunDir = [Math.sin(az) * horiz, Math.sin(el), -Math.cos(az) * horiz] as const;
  return {
    preset,
    weather: w,
    sunIntensity: base * w.sunMult,
    fogNear: preset.fog.near * w.fogMult * (arena?.fogMult ?? 1),
    fogFar: preset.fog.far * w.fogMult * (arena?.fogMult ?? 1),
    sunDir,
    // Storms and overcast skies light the lanterns early.
    lanternMult: Math.max(arena?.lanternFloor ?? 0, Math.min(1, preset.lanternMult + (w.sunMult < 0.65 ? 0.3 : 0))),
    saturation: preset.grade.saturation - g.desaturate + (arena?.saturation ?? 0),
    bloomThreshold: preset.bloom.threshold + g.bloomThresholdDelta,
    glow: arena?.glow ?? null,
  };
}
