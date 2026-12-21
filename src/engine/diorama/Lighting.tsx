/**
 * @module engine/diorama/Lighting
 * The TimeOfDay rig (docs/02 §3.4): sun (or moon), hemisphere fill, fog and
 * background from `resolveLighting(slot, weather, moon)`, eased over 600 ms on
 * a slot change (snapped under `freeze=1`). Lanterns: six PointLights always
 * exist (so shaders never recompile); each frame the six lantern props nearest
 * the focus take them, flickering with engine-local value noise:
 *
 *   intensity = base × LANTERN_SCALE × lanternMult × (1 − flicker × 0.35 × n(t))
 *
 * The rest glow through their emissive pixels only. A hero lantern follows the
 * player (scaled by lanternMult, so off in the morning) so they stay readable at
 * night. Only the sun casts shadows: a shadowed point light would cost six more
 * shadow passes of every caster, past the M2 draw budget.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { MoonPhase, TimeSlot, Weather } from '../../core/schema/primitives.ts';
import { MANIFEST } from '../assets/manifest.ts';
import { resolveLighting, type ResolvedLighting } from '../assets/lighting.ts';
import type { ArenaLighting, PointLightDef } from '../assets/schema.ts';
import type { DioramaPlan } from './plan.ts';
import { hash, prng } from './terrainArt.ts';
import { scaled } from '../feel/stageFx.ts';
import { QUALITY_PROFILES, useEngineSettings } from '../settings.ts';
import type { WaterUniforms } from './Water.tsx';

export const MAX_LANTERN_LIGHTS = 6;
/** PointLightDef intensities are authored relative; three's physical lights need more. */
const LANTERN_SCALE = 4;
/** Lantern pools: a gentler falloff than physical (decay 2) and a longer reach, for readable pools of light. */
const LANTERN_DECAY = 1.4;
const LANTERN_REACH = 1.4;

/**
 * Renderer exposure per slot. The preset values (docs/02 §3.4) are authored as
 * display colours; with three's physical light units they leave the night at
 * about 1% of the day, unreadable. The moon and the hemisphere fill get a
 * calibration gain here; the authored ratios (moon phase, slot order, colours)
 * are untouched.
 */
export const EXPOSURE: Readonly<Record<TimeSlot, { readonly sun: number; readonly hemi: number }>> = {
  dawn: { sun: 1, hemi: 1.25 },
  morning: { sun: 1, hemi: 1 },
  afternoon: { sun: 1, hemi: 1 },
  night: { sun: 5, hemi: 9 },
};
/** The hero lantern: warm, just above the player and toward the camera. */
const HERO = { color: '#ffc890', intensity: 3.2, distance: 4.5, lift: 1.3, toward: 0.4 } as const;
/** Fog distances in presets are counted from this far in front of the camera target. */
const FOG_ORIGIN = 12;

export interface LanternSpot {
  readonly position: THREE.Vector3;
  readonly light: PointLightDef;
  readonly phase: number;
}

/** Light-carrying props of a plan, lifted to where their glow sits. */
export function lanternSpots(plan: DioramaPlan): LanternSpot[] {
  const out: LanternSpot[] = [];
  for (const p of plan.props) {
    const def = MANIFEST.props[p.prop];
    if (!def?.light) continue;
    const art = def.sprite ? MANIFEST.sprites[def.sprite] : undefined;
    const tall = art?.kind === 'pixel' ? art.art.height / 16 : 0.8;
    out.push({ position: new THREE.Vector3(p.x, p.y + tall * 0.7, p.z), light: def.light, phase: hash(`${p.x},${p.z}`) % 1000 });
  }
  return out;
}

/** 1D value noise in [0, 1] from a fixed engine-local table (never the sim RNG). */
const NOISE = (() => {
  const r = prng(0x1a77e2);
  return Array.from({ length: 256 }, () => r());
})();
export function valueNoise(t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const a = NOISE[i & 255] ?? 0;
  const b = NOISE[(i + 1) & 255] ?? 0;
  const s = f * f * (3 - 2 * f);
  return a + (b - a) * s;
}

export interface LightingProps {
  readonly plan: DioramaPlan;
  readonly slot: TimeSlot;
  readonly weather: Weather;
  readonly moon: MoonPhase;
  readonly focus: THREE.Vector3;
  readonly frozen: boolean;
  readonly water: WaterUniforms;
  /** Written by the weather (lightning): 0 = none, 1 = full flash. */
  readonly flash: { value: number };
  /** A battle arena's (or a zone's) turn of the sun, lantern floor and glow. */
  readonly arena?: ArenaLighting;
  readonly onResolved?: (r: ResolvedLighting) => void;
}

interface Live {
  sun: THREE.Color;
  sunI: number;
  sky: THREE.Color;
  ground: THREE.Color;
  hemiI: number;
  fog: THREE.Color;
  near: number;
  far: number;
  lantern: number;
  dir: THREE.Vector3;
}

function target(r: ResolvedLighting): Live {
  const glow = r.glow ? new THREE.Color(r.glow.color) : null;
  const lean = (r.glow?.amount ?? 0) * r.lanternMult;
  const sky = new THREE.Color(r.preset.hemi.sky);
  const ground = new THREE.Color(r.preset.hemi.ground);
  if (glow) {
    sky.lerp(glow, lean / 3);
    ground.lerp(glow, lean);
  }
  return {
    sun: new THREE.Color(r.preset.sun.color),
    sunI: r.sunIntensity * EXPOSURE[r.preset.slot].sun,
    sky,
    ground,
    hemiI: r.preset.hemi.intensity * EXPOSURE[r.preset.slot].hemi * (0.75 + 0.25 * r.weather.sunMult),
    fog: new THREE.Color(r.preset.fog.color),
    near: r.fogNear + FOG_ORIGIN,
    far: r.fogFar + FOG_ORIGIN,
    lantern: r.lanternMult,
    dir: new THREE.Vector3(...r.sunDir),
  };
}

export function Lighting({ plan, slot, weather, moon, focus, frozen, water, flash, arena, onResolved }: LightingProps) {
  const scene = useThree((s) => s.scene);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const points = useRef<(THREE.PointLight | null)[]>([]);
  const hero = useRef<THREE.PointLight>(null);
  const resolved = useMemo(() => resolveLighting(slot, weather, moon, arena), [slot, weather, moon, arena]);
  const goal = useMemo(() => target(resolved), [resolved]);
  const live = useRef<Live | null>(null);
  const spots = useMemo(() => lanternSpots(plan), [plan]);
  const clock = useRef(0);
  const centre = useMemo(() => new THREE.Vector3(plan.width / 2, 0, plan.depth / 2), [plan]);
  const radius = Math.hypot(plan.width, plan.depth) / 2 + 3;
  // The quality preset's shadow map (Low: 1024²); a new size needs a new map.
  const shadowSize = QUALITY_PROFILES[useEngineSettings().quality].shadowMapSize;
  useEffect(() => {
    const light = sun.current;
    if (!light) return;
    light.shadow.mapSize.set(shadowSize, shadowSize);
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }, [shadowSize]);

  useEffect(() => onResolved?.(resolved), [resolved, onResolved]);
  useEffect(() => {
    if (!scene.fog) scene.fog = new THREE.Fog('#000000', 10, 60);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, delta) => {
    const L = live.current ?? (live.current = target(resolved));
    const k = frozen ? 1 : 1 - Math.exp(-delta / 0.2); // ~600 ms to settle
    L.sun.lerp(goal.sun, k);
    L.sky.lerp(goal.sky, k);
    L.ground.lerp(goal.ground, k);
    L.fog.lerp(goal.fog, k);
    L.sunI += (goal.sunI - L.sunI) * k;
    L.hemiI += (goal.hemiI - L.hemiI) * k;
    L.near += (goal.near - L.near) * k;
    L.far += (goal.far - L.far) * k;
    L.lantern += (goal.lantern - L.lantern) * k;
    L.dir.lerp(goal.dir, k).normalize();
    if (!frozen) clock.current += scaled(delta);
    const f = flash.value;

    const s = sun.current;
    if (s) {
      s.color.copy(L.sun).lerp(new THREE.Color('#ffffff'), f);
      s.intensity = L.sunI + f * 3;
      s.position.copy(centre).addScaledVector(L.dir, 40);
      s.target.position.copy(centre);
      s.target.updateMatrixWorld();
    }
    const h = hemi.current;
    if (h) {
      h.color.copy(L.sky);
      h.groundColor.copy(L.ground);
      h.intensity = L.hemiI + f * 2;
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(L.fog);
      scene.fog.near = L.near;
      scene.fog.far = L.far;
    }
    scene.background = L.fog;

    water.uSunDir.value.copy(L.dir);
    water.uSunColor.value.copy(L.sun).multiplyScalar(Math.min(1.5, L.sunI));
    water.uAmbient.value.copy(L.sky).multiplyScalar(L.hemiI * 0.55);
    water.uSky.value.copy(L.sky);

    const he = hero.current;
    if (he) {
      he.position.set(focus.x + HERO.toward, focus.y + HERO.lift, focus.z + HERO.toward);
      he.intensity = HERO.intensity * L.lantern;
    }

    // Lantern lights: the six nearest the focus.
    const ranked = spots
      .map((spot) => ({ spot, d: spot.position.distanceToSquared(focus) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_LANTERN_LIGHTS);
    for (let i = 0; i < MAX_LANTERN_LIGHTS; i++) {
      const pl = points.current[i];
      if (!pl) continue;
      const entry = ranked[i];
      if (!entry || L.lantern <= 0.001) {
        pl.intensity = 0;
        continue;
      }
      const { spot } = entry;
      const n = frozen ? 0.5 : valueNoise(clock.current * 7 + spot.phase);
      pl.position.copy(spot.position);
      pl.color.set(spot.light.color);
      pl.distance = spot.light.distance * LANTERN_REACH;
      pl.intensity = spot.light.intensity * LANTERN_SCALE * L.lantern * (1 - spot.light.flicker * 0.35 * n);
    }
  });

  return (
    <group name="lighting">
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-radius}
        shadow-camera-right={radius}
        shadow-camera-top={radius}
        shadow-camera-bottom={-radius}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <pointLight ref={hero} color={HERO.color} intensity={0} distance={HERO.distance} decay={LANTERN_DECAY} />
      {Array.from({ length: MAX_LANTERN_LIGHTS }, (_, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            points.current[i] = el;
          }}
          intensity={0}
          decay={LANTERN_DECAY}
        />
      ))}
    </group>
  );
}
