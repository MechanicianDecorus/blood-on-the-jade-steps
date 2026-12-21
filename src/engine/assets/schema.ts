/**
 * @module engine/assets/schema
 * Presentation-only Asset Manifest. The simulation never reads these types;
 * it refers to presentation by opaque keys (SpriteId, ArenaId, prop strings).
 * MVP sprites are text-authored pixel art; any entry can later be swapped for
 * a PNG sprite sheet without touching sim data. Spec: docs/02 §8 + docs/07 §13.
 */
import type { ArenaId, SpriteId, TimeSlot, Weather } from '../../core/schema/primitives.ts';
import type { TerrainKind } from '../../core/schema/world.ts';

export type Vec3 = readonly [x: number, y: number, z: number];
/** CSS hex colour "#rrggbb". */
export type Hex = `#${string}`;

/** One frame: `height` strings of `width` palette keys. '.' is always transparent. */
export type PixelFrame = readonly string[];

export interface PixelArtDef {
  readonly id: SpriteId;
  readonly width: number;
  readonly height: number;
  /** Single-character keys → colour. Key '.' is reserved for transparency. */
  readonly palette: Readonly<Record<string, Hex>>;
  /** Animation name → frames. Every sprite has at least 'idle'. */
  readonly frames: Readonly<Record<string, readonly PixelFrame[]>>;
  readonly fps: number;
  /** Pixel the sprite stands on (feet), from top-left. */
  readonly anchor: { readonly x: number; readonly y: number };
  /** Palette keys rendered emissive (bloom picks them up: lanterns, Qi glow). */
  readonly emissive?: readonly string[];
  /** Generated normal map style (docs/02 §3.3). */
  readonly normals: 'bevel' | 'sphere' | 'flat';
  readonly castsShadow: boolean;
}

export interface SpriteSheetDef {
  readonly id: SpriteId;
  readonly url: string;
  readonly normalUrl?: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly animations: Readonly<Record<string, { readonly row: number; readonly frames: number; readonly fps: number }>>;
  readonly anchor: { readonly x: number; readonly y: number };
  readonly castsShadow: boolean;
}

export type SpriteSource =
  | { readonly kind: 'pixel'; readonly art: PixelArtDef }
  | { readonly kind: 'sheet'; readonly sheet: SpriteSheetDef };

export interface PointLightDef {
  readonly color: Hex;
  readonly intensity: number;
  readonly distance: number;
  /** 0 = steady, 1 = guttering candle. Engine-side noise only (never sim RNG). */
  readonly flicker: number;
}

export interface PropDef {
  readonly id: string;
  readonly sprite?: SpriteId;
  readonly mesh?: {
    readonly shape: 'box' | 'cylinder' | 'roof' | 'plane';
    readonly size: Vec3;
    readonly color: Hex;
  };
  readonly light?: PointLightDef;
  readonly billboard: boolean;
  readonly castsShadow: boolean;
}

export interface LightingPreset {
  readonly slot: TimeSlot;
  readonly sun: { readonly color: Hex; readonly intensity: number; readonly azimuthDeg: number; readonly elevationDeg: number };
  readonly hemi: { readonly sky: Hex; readonly ground: Hex; readonly intensity: number };
  readonly fog: { readonly color: Hex; readonly near: number; readonly far: number };
  readonly lanternMult: number;
  readonly bloom: { readonly intensity: number; readonly threshold: number };
  readonly grade: { readonly hue: number; readonly saturation: number; readonly contrast: number; readonly warmth: number };
}

export interface WeatherVisual {
  readonly weather: Weather;
  readonly particles: 'none' | 'rain' | 'mist' | 'storm';
  readonly fogMult: number;
  readonly sunMult: number;
  readonly lightningFlashes: boolean;
}

export interface CameraShot {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  readonly focusDistance: number;
  readonly bokehScale: number;
}

/**
 * A battle stage as a tiny text-authored map, built by the same column builder
 * as the zone dioramas (docs/02 §3.1, §4). The map's centre is the world
 * origin; one height digit is 0.5 units.
 */
export interface ArenaStage {
  readonly legend: Readonly<Record<string, { readonly terrain: TerrainKind; readonly roof?: string }>>;
  /** `depth` rows (north to south) of `width` legend keys. */
  readonly terrain: readonly string[];
  /** Height digits 0–9, same shape as `terrain`. */
  readonly heights: readonly string[];
}

/** How an arena bends the time-of-day light: the slot still sets colour and strength. */
export interface ArenaLighting {
  readonly sunAzimuthDeg?: number;
  readonly sunElevationDeg?: number;
  /** Lanterns burn at least this bright (an alley lit at every hour). */
  readonly lanternFloor?: number;
  /** Pushes the fog back (> 1) for clear mountain air. */
  readonly fogMult?: number;
  /** Added to the slot's grade saturation (a crisp, high-key day). */
  readonly saturation?: number;
  /**
   * Lantern bounce without another light: the hemisphere fill leans toward
   * this colour by `amount` × the lantern level (the ground fully, the sky a
   * third as much), so a lantern-hung alley glows warm at night.
   */
  readonly glow?: { readonly color: Hex; readonly amount: number };
}

export interface ArenaDef {
  readonly id: ArenaId;
  readonly name: string;
  readonly biome: 'stone_ring' | 'forest_clearing' | 'back_alley' | 'jade_summit' | 'moon_pool';
  readonly stage: ArenaStage;
  /** Sprite props; `position` is centred world x/z, y is the lift above the ground under it. */
  readonly props: readonly { readonly prop: string; readonly position: Vec3 }[];
  /** World positions per formation slot (allies on the right, enemies on the left). */
  readonly allySlots: readonly Vec3[];
  readonly enemySlots: readonly Vec3[];
  readonly shots: { readonly establishing: CameraShot; readonly command: CameraShot; readonly counter: CameraShot };
  readonly lighting?: ArenaLighting;
  /** Multiplies a terrain kind's texture (jade paving); absent kinds keep their own colour. */
  readonly tints?: Readonly<Partial<Record<TerrainKind, Hex>>>;
  /** Something drifting over the stage in one Points draw (falling petals). */
  readonly drift?: 'petals';
  /** A drowned moon on the stage's water (moon_pool): centred world x/z and radius (docs/02 §3.5). */
  readonly moonDisc?: { readonly at: readonly [number, number]; readonly radius: number };
  readonly music: 'spar' | 'danger' | 'boss' | 'inheritance';
}

export interface AssetManifest {
  readonly sprites: Readonly<Record<SpriteId, SpriteSource>>;
  readonly props: Readonly<Record<string, PropDef>>;
  readonly arenas: Readonly<Record<ArenaId, ArenaDef>>;
  readonly lighting: Readonly<Record<TimeSlot, LightingPreset>>;
  readonly weather: Readonly<Record<Weather, WeatherVisual>>;
}
