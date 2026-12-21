/**
 * @module engine/DioramaScene
 * One explorable zone as an HD-2D diorama (docs/02 §3, docs/08 M2): terrain
 * columns and stair ramps, the water sheet, sprite props, roofs with the
 * cutaway fade, the walking player, the time-of-day rig, weather particles,
 * the framing skirt and the diegetic ink labels. The scene only presents: it
 * receives the zone and the perceived location from the UI and reports clicks
 * on labels back through `onExamine`. Since M5 it also stands the sect's folk
 * at their scheduled tiles and shimmers what the disciple perceives as
 * suspicious (engine/diorama/Folk.tsx); both arrive perceived from the UI.
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { consumesSlot } from '../core/world/zones.ts';
import type { Facing, MoonPhase, TilePos, TimeSlot, Weather } from '../core/schema/primitives.ts';
import type { ZoneDef } from '../core/schema/world.ts';
import { resolveLighting, ZONE_LIGHTING } from './assets/lighting.ts';
import { pixelArt, propDef } from './assets/manifest.ts';
import { Billboards, createSpriteUniforms, PX } from './diorama/Billboards.tsx';
import { Folk, type FolkSpec } from './diorama/Folk.tsx';
import { Framing } from './diorama/Framing.tsx';
import { Labels, type LabelSpec } from './diorama/Labels.tsx';
import { Lighting } from './diorama/Lighting.tsx';
import { moonDiscFor } from './diorama/moonPool.ts';
import { planDiorama, roofOver, standPoint } from './diorama/plan.ts';
import { CameraRig, Player, type PlayerPose } from './diorama/Player.tsx';
import { Roofs, useRoofFade } from './diorama/Roofs.tsx';
import { Terrain } from './diorama/Terrain.tsx';
import { createWaterUniforms, Water } from './diorama/Water.tsx';
import { WeatherParticles } from './diorama/Weather.tsx';
import { PostFX } from './postfx/PostFX.tsx';

export interface DioramaSceneProps {
  readonly zone: ZoneDef;
  /** Null on the title screen: no player, the camera rests on the spawn. */
  readonly location: { readonly tile: TilePos; readonly facing: Facing } | null;
  readonly slot: TimeSlot;
  readonly weather: Weather;
  readonly moon: MoonPhase;
  readonly pose: PlayerPose;
  readonly frozen: boolean;
  /** Where the ink labels go (a positioned element over the canvas). */
  readonly labelRoot: HTMLElement | null;
  readonly onExamine?: (id: string) => void;
  /**
   * A battle has the stage: the zone stays mounted (its columns, sprites and
   * textures survive the fight) but is hidden, and hands the camera, the
   * lights, the labels and the post stack to the battle scene.
   */
  readonly hidden?: boolean;
  /** NPCs present in this zone this slot (perceived). */
  readonly folk?: readonly FolkSpec[];
  /** Subjects the disciple perceives as suspicious: NPC or interactable ids. */
  readonly shimmer?: readonly string[];
  /** Qiyu spot tiles whose pool is open tonight: the drowned moon shows on their water (M7). */
  readonly moonPool?: readonly TilePos[] | null;
}

const NO_FOLK: readonly FolkSpec[] = [];
const NO_SHIMMER: readonly string[] = [];

/** docs/02 §1: 18–26. The far end shows a room and its surroundings at once. */
const CAMERA_DISTANCE = 26;
const LABEL_LIFT = 0.25;

/** Label anchors: just above each interactable's prop (or a man's height). */
export function labelSpecs(zone: ZoneDef): LabelSpec[] {
  return zone.interactables.map((obj) => {
    const [x, y, z] = standPoint(zone, obj.at);
    const prop = obj.prop ? propDef(obj.prop) : undefined;
    const art = prop?.sprite ? pixelArt(prop.sprite) : undefined;
    const tall = art ? (prop?.billboard === false ? 0.3 : art.height / PX) : 1.5;
    return { id: obj.id, name: obj.name, tile: obj.at, x, y: y + tall + LABEL_LIFT, z, seal: consumesSlot(obj) };
  });
}

/** Name tags over the folk: the name, `doing` on hover, the ear when an eavesdrop is possible. */
export function folkLabels(zone: ZoneDef, folk: readonly FolkSpec[]): LabelSpec[] {
  return folk.map((f) => {
    const [x, y, z] = standPoint(zone, f.tile);
    const art = pixelArt(f.sprite);
    const tall = art ? art.height / PX : 1.5;
    return { id: f.id, name: f.name, tile: f.tile, x, y: y + tall + LABEL_LIFT, z, seal: false, detail: f.doing, ear: f.eavesdrop };
  });
}

export function DioramaScene({
  zone,
  location,
  slot,
  weather,
  moon,
  pose,
  frozen,
  labelRoot,
  onExamine,
  hidden = false,
  folk = NO_FOLK,
  shimmer = NO_SHIMMER,
  moonPool = null,
}: DioramaSceneProps) {
  const plan = useMemo(() => planDiorama(zone), [zone]);
  const poolKey = moonPool?.map((t) => `${t.x},${t.y}`).join(';') ?? '';
  const moonDisc = useMemo(() => (moonPool && moonPool.length > 0 ? moonDiscFor(plan, moonPool) : null), [plan, poolKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const focus = useMemo(() => {
    // The title (no player) frames the middle of the zone.
    const centre = { x: Math.floor(zone.map.width / 2), y: Math.floor(zone.map.height / 2) };
    const [x, y, z] = standPoint(zone, location?.tile ?? centre);
    return new THREE.Vector3(x, y, z);
    // A new zone re-seats the focus; steps inside a zone are tweened by the Player.
  }, [zone]); // eslint-disable-line react-hooks/exhaustive-deps
  const water = useMemo(createWaterUniforms, []);
  const sprites = useMemo(createSpriteUniforms, []);
  const flash = useMemo(() => ({ value: 0 }), []);
  const bend = ZONE_LIGHTING[zone.id];
  const lighting = useMemo(() => resolveLighting(slot, weather, moon, bend), [slot, weather, moon, bend]);
  const specs = useMemo(() => [...labelSpecs(zone), ...folkLabels(zone, folk)], [zone, folk]);
  const fadeRoot = useRef<THREE.Group>(null);
  const inside = location ? roofOver(zone, location.tile) : null;
  useRoofFade(fadeRoot, inside, frozen);
  const bounds = useMemo(() => ({ width: plan.width, depth: plan.depth }), [plan]);

  return (
    <>
      <group name="diorama" visible={!hidden}>
        <group ref={fadeRoot} key={zone.id}>
          <Terrain plan={plan} />
          <Roofs roofs={plan.roofs} />
        </group>
        <Water key={`water:${zone.id}`} plan={plan} uniforms={water} frozen={frozen} moon={moonDisc} />
        <Billboards key={`props:${zone.id}`} plan={plan} uniforms={sprites} frozen={frozen} glow={lighting.lanternMult} />
        <Folk zone={zone} folk={folk} shimmer={shimmer} player={location?.tile ?? null} uniforms={sprites} glow={lighting.lanternMult} />
        {location ? (
          <Player zone={zone} tile={location.tile} facing={location.facing} pose={pose} frozen={frozen} focus={focus} />
        ) : null}
        <WeatherParticles weather={weather} width={plan.width} depth={plan.depth} frozen={frozen} flash={flash} />
        <Framing width={plan.width} depth={plan.depth} />
      </group>
      {hidden ? null : (
        <>
          <CameraRig focus={focus} bounds={bounds} frozen={frozen} distance={CAMERA_DISTANCE} />
          <Lighting plan={plan} slot={slot} weather={weather} moon={moon} focus={focus} frozen={frozen} water={water} flash={flash} {...(bend ? { arena: bend } : {})} />
          {location ? <Labels specs={specs} container={labelRoot} player={location.tile} onExamine={onExamine} frozen={frozen} /> : null}
          <PostFX lighting={lighting} frozen={frozen} flash={flash} place={zone.id} slot={slot} />
        </>
      )}
    </>
  );
}
