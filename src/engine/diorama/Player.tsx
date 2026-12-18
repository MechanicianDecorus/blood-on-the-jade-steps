/**
 * @module engine/diorama/Player
 * The player's billboard (docs/02 §3.2, §6) and the camera rig (§1). The core
 * moves the player a whole tile at once; this module only shows it: the sprite
 * glides between tile centres (stairs ramp through their mid-height), picks
 * idle / walk / meditate, and mirrors with scale.x = −1 for E and W.
 *
 * Facings: S = front view (`idle`, `walk`), E = mirrored front; N = back view
 * (`idle_n`, `walk_n`), W = mirrored back (see engine/assets/sprites/outerDisciple.ts).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Facing, TilePos } from '../../core/schema/primitives.ts';
import type { ZoneDef } from '../../core/schema/world.ts';
import { PLAYER_SPRITE, pixelArt } from '../assets/manifest.ts';
import { rasterizeAtlas } from '../sprites/pixelArt.ts';
import { toTexture } from '../three/textures.ts';
import { CAMERA_YAW, PX } from './Billboards.tsx';
import { standPoint } from './plan.ts';

export type PlayerPose = 'auto' | 'meditate';

/** Seconds to cross one tile. */
export const STEP_SECONDS = 0.18;
const WALK_FPS = 8;

const FACING_VIEW: Readonly<Record<Facing, { back: boolean; mirror: boolean }>> = {
  s: { back: false, mirror: false },
  e: { back: false, mirror: true },
  n: { back: true, mirror: false },
  w: { back: true, mirror: true },
};

function usePlayerSheet() {
  return useMemo(() => {
    const art = pixelArt(PLAYER_SPRITE);
    if (!art) throw new Error(`${PLAYER_SPRITE} is not pixel art`);
    const { image, animations } = rasterizeAtlas(art);
    const tex = toTexture(image, true);
    const cols = image.width / art.width;
    const rows = image.height / art.height;
    tex.repeat.set(1 / cols, 1 / rows);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    return { art, tex, animations, cols, rows };
  }, []);
}

export interface PlayerProps {
  readonly zone: ZoneDef;
  readonly tile: TilePos;
  readonly facing: Facing;
  readonly pose: PlayerPose;
  readonly frozen: boolean;
  /** Written every frame: where the player's feet are (camera, lights and labels follow it). */
  readonly focus: THREE.Vector3;
}

export function Player({ zone, tile, facing, pose, frozen, focus }: PlayerProps) {
  const sheet = usePlayerSheet();
  const mesh = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const motion = useRef({ from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, clock: 0, zone: '' });
  const depth = useMemo(
    () => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sheet.tex, alphaTest: 0.5 }),
    [sheet],
  );

  useEffect(() => {
    const m = motion.current;
    const [x, y, z] = standPoint(zone, tile);
    const target = new THREE.Vector3(x, y, z);
    const sameZone = m.zone === zone.id;
    m.from.copy(sameZone && !frozen ? focus : target);
    m.to.copy(target);
    m.t = sameZone && !frozen && m.from.distanceToSquared(target) > 1e-6 ? 0 : 1;
    m.zone = zone.id;
    if (m.t >= 1) focus.copy(target);
    invalidate();
  }, [zone, tile.x, tile.y, frozen, focus, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, delta) => {
    const m = motion.current;
    const node = mesh.current;
    if (!node) return;
    const walking = m.t < 1;
    if (walking) {
      m.t = Math.min(1, m.t + delta / STEP_SECONDS);
      focus.lerpVectors(m.from, m.to, m.t);
    }
    if (!frozen) m.clock += delta;
    const view = FACING_VIEW[facing];
    const anim = pose === 'meditate' ? 'meditate' : `${walking ? 'walk' : 'idle'}${view.back ? '_n' : ''}`;
    const info = sheet.animations[anim] ?? sheet.animations['idle'];
    const fps = walking ? WALK_FPS : sheet.art.fps;
    const frame = info ? Math.floor(m.clock * fps) % info.frames : 0;
    const row = info?.row ?? 0;
    // Texture rows run bottom-up after the upload flip.
    sheet.tex.offset.set(frame / sheet.cols, 1 - (row + 1) / sheet.rows);
    const { art } = sheet;
    const w = art.width / PX;
    const h = art.height / PX;
    const mirror = pose !== 'meditate' && view.mirror;
    node.scale.set(mirror ? -w : w, h, 1);
    // Stand the anchor pixel's foot on the focus point. The plane is centred on
    // its origin and turned by the camera yaw, so undo the anchor's local offset.
    const lx = ((art.anchor.x + 0.5) / art.width - 0.5) * (mirror ? -w : w);
    const ly = (0.5 - (art.anchor.y + 1) / art.height) * h;
    node.position.set(focus.x - lx * Math.cos(CAMERA_YAW), focus.y - ly, focus.z + lx * Math.sin(CAMERA_YAW));
  });

  return (
    <mesh ref={mesh} rotation={[0, CAMERA_YAW, 0]} castShadow receiveShadow customDepthMaterial={depth} name="player" renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial map={sheet.tex} alphaTest={0.5} side={THREE.DoubleSide} roughness={0.9} metalness={0} />
    </mesh>
  );
}

export interface CameraRigProps {
  readonly focus: THREE.Vector3;
  readonly bounds: { readonly width: number; readonly depth: number };
  readonly frozen: boolean;
  /** Units from the target (docs/02 §1: 18–26). */
  readonly distance: number;
}

/** Pitch 35°, yaw 45° from the south-east, following the focus with a soft lag. */
export const CAMERA_PITCH = (35 * Math.PI) / 180;

export function cameraOffset(distance: number): THREE.Vector3 {
  return new THREE.Vector3(
    Math.cos(CAMERA_PITCH) * Math.sin(CAMERA_YAW) * distance,
    Math.sin(CAMERA_PITCH) * distance,
    Math.cos(CAMERA_PITCH) * Math.cos(CAMERA_YAW) * distance,
  );
}

export function CameraRig({ focus, bounds, frozen, distance }: CameraRigProps) {
  const camera = useThree((s) => s.camera);
  const target = useRef<THREE.Vector3 | null>(null);
  const offset = useMemo(() => cameraOffset(distance), [distance]);
  useFrame((_, delta) => {
    const want = new THREE.Vector3(
      THREE.MathUtils.clamp(focus.x, 3, Math.max(3, bounds.width - 3)),
      focus.y + 0.6,
      THREE.MathUtils.clamp(focus.z, 2.5, Math.max(2.5, bounds.depth - 2.5)),
    );
    if (!target.current || frozen) target.current = want.clone();
    else target.current.lerp(want, 1 - Math.exp(-delta * 6));
    camera.position.copy(target.current).add(offset);
    camera.lookAt(target.current);
  }, -10);
  return null;
}
