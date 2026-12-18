/**
 * @module engine/battle/Fighters
 * The combatants on the stage (docs/02 §4, docs/05 §9): one camera-facing
 * sprite per combatant, cut from its own animation sheet, standing on its
 * formation slot. Enemies are mirrored to face the allies. The resting pose
 * comes from the perceived state (stance, readied, casting, staggered); the
 * stage director plays beats over it (wind-up and lunge, hurt flash and
 * knock-back, the stagger shudder, the fade of the defeated). Under each
 * fighter sit a soft contact shadow and, while it telegraphs, the charging
 * ring in its intent colour. Head anchors are written for the DOM overlays.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CombatantId, IntentClass, SpriteId } from '../../core/schema/index.ts';
import { pixelArt } from '../assets/manifest.ts';
import type { PixelArtDef } from '../assets/schema.ts';
import { PX } from '../diorama/Billboards.tsx';
import { actorOverride, type StageDirector } from '../feel/director.ts';
import { rasterizeAtlas } from '../sprites/pixelArt.ts';
import { toTexture } from '../three/textures.ts';
import { INTENT_STYLE, type StagedActor } from './stage.ts';

interface Sheet {
  readonly art: PixelArtDef;
  readonly tex: THREE.DataTexture;
  readonly animations: Readonly<Record<string, { readonly row: number; readonly frames: number }>>;
  readonly cols: number;
  readonly rows: number;
}

const sheets = new Map<SpriteId, Sheet>();

/** One shared upload per sprite; fighters clone the texture for their own frame offset. */
export function fighterSheet(id: SpriteId): Sheet {
  const hit = sheets.get(id);
  if (hit) return hit;
  const art = pixelArt(id);
  if (!art) throw new Error(`${id} is not pixel art`);
  const { image, animations } = rasterizeAtlas(art);
  const tex = toTexture(image, true);
  const sheet = { art, tex, animations, cols: image.width / art.width, rows: image.height / art.height };
  sheets.set(id, sheet);
  return sheet;
}

/** Beat animations that play once over their beat; the rest loop. */
const ONE_SHOT = new Set(['attack', 'hurt']);
const HEAD_LIFT = 0.25;

export interface FighterProps {
  readonly actor: StagedActor;
  readonly telegraph: { readonly cls: IntentClass; readonly chargeLeft: number } | null;
  readonly active: boolean;
  readonly director: StageDirector;
  /** Written every frame: the point above the fighter's head. */
  readonly anchors: Map<CombatantId, THREE.Vector3>;
}

function Fighter({ actor, telegraph, active, director, anchors }: FighterProps) {
  const sheet = fighterSheet(actor.sprite);
  const tex = useMemo(() => {
    const t = sheet.tex.clone();
    t.repeat.set(1 / sheet.cols, 1 / sheet.rows);
    t.needsUpdate = true;
    return t;
  }, [sheet]);
  useEffect(() => () => tex.dispose(), [tex]);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, emissive: new THREE.Color('#000000') }),
    [tex],
  );
  const depth = useMemo(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 }), [tex]);
  useEffect(
    () => () => {
      material.dispose();
      depth.dispose();
    },
    [material, depth],
  );
  const mesh = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Group>(null);
  const head = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    anchors.set(actor.id, head);
    return () => {
      anchors.delete(actor.id);
    };
  }, [anchors, actor.id, head]);
  const ringColor = telegraph ? INTENT_STYLE[telegraph.cls].color : '#ffffff';

  useFrame(({ camera }) => {
    const node = mesh.current;
    if (!node) return;
    const { art } = sheet;
    const facing = actor.side === 'enemies' ? 1 : -1;
    const o = actorOverride(director, actor.id, facing);
    const anim = o.anim && sheet.animations[o.anim] ? o.anim : actor.anim;
    const info = sheet.animations[anim] ?? sheet.animations['idle'];
    const n = info?.frames ?? 1;
    const t = director.clock.time;
    const frame = o.anim === anim && ONE_SHOT.has(anim) ? Math.min(n - 1, Math.floor(o.progress * n)) : Math.floor(t * art.fps) % n;
    tex.offset.set(frame / sheet.cols, 1 - ((info?.row ?? 0) + 1) / sheet.rows);

    const gone = actor.defeated && !director.fades.has(actor.id);
    const opacity = gone ? 0 : o.opacity;
    node.visible = opacity > 0.01;
    material.transparent = opacity < 1;
    material.opacity = opacity;
    material.alphaTest = opacity < 1 ? 0.02 : 0.5;
    material.emissive.setRGB(o.flash * 0.55, o.flash * 0.42, o.flash * 0.36);

    const [x, y, z] = actor.position;
    const fx = x + o.dx;
    const yaw = Math.atan2(camera.position.x - fx, camera.position.z - z);
    const w = art.width / PX;
    const h = art.height / PX;
    const sx = actor.mirror ? -w : w;
    const lx = ((art.anchor.x + 0.5) / art.width - 0.5) * sx;
    const ly = (0.5 - (art.anchor.y + 1) / art.height) * h;
    node.rotation.set(0, yaw, 0);
    node.scale.set(sx, h, 1);
    node.position.set(fx - lx * Math.cos(yaw), y - ly, z + lx * Math.sin(yaw));
    head.set(fx, y + (art.anchor.y + 1) / PX + HEAD_LIFT, z);

    if (shadow.current) {
      shadow.current.position.set(fx, y + 0.015, z);
      shadow.current.visible = node.visible;
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.32 * opacity;
    }
    if (ring.current) {
      ring.current.position.set(x, y + 0.02, z);
      ring.current.visible = telegraph !== null && !actor.defeated;
      ring.current.rotation.y = t * (telegraph && telegraph.chargeLeft > 0 ? 0.9 : 2.2);
      const pulse = 0.55 + 0.35 * Math.sin(t * 5);
      ring.current.children.forEach((c, i) => {
        const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = i === 0 ? pulse : 0.9;
      });
    }
  });

  // The charge arc: full when the blow lands next turn, a third per turn still to charge.
  const arc = telegraph ? Math.PI * 2 * (1 / (1 + telegraph.chargeLeft)) : 0;
  return (
    <group name={`fighter:${actor.id}`}>
      <mesh ref={mesh} material={material} customDepthMaterial={depth} castShadow receiveShadow renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <circleGeometry args={[0.42, 20]} />
        <meshBasicMaterial color="#0b0a10" transparent opacity={0.32} depthWrite={false} />
      </mesh>
      <group ref={ring}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
          <ringGeometry args={[0.52, 0.6, 40]} />
          <meshBasicMaterial color={ringColor} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {arc > 0 ? (
          <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
            <ringGeometry args={[0.64, 0.74, 40, 1, 0, arc]} />
            <meshBasicMaterial color={ringColor} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        ) : null}
      </group>
      {active ? <ActiveMarker x={actor.position[0]} y={actor.position[1]} z={actor.position[2]} /> : null}
    </group>
  );
}

/** A small jade lozenge over whoever acts now. */
function ActiveMarker({ x, y, z }: { x: number; y: number; z: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.set(x, y + 1.78 + Math.sin(clock.elapsedTime * 3) * 0.04, z);
  });
  return (
    <mesh ref={ref} rotation={[0, 0, Math.PI / 4]}>
      <planeGeometry args={[0.16, 0.16]} />
      <meshBasicMaterial color="#7fe0b0" toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

export interface FightersProps {
  readonly actors: readonly StagedActor[];
  readonly telegraphs: ReadonlyMap<CombatantId, { readonly cls: IntentClass; readonly chargeLeft: number }>;
  readonly active: CombatantId | null;
  readonly director: StageDirector;
  readonly anchors: Map<CombatantId, THREE.Vector3>;
}

export function Fighters({ actors, telegraphs, active, director, anchors }: FightersProps) {
  return (
    <group name="fighters">
      {actors.map((a) => (
        <Fighter key={a.id} actor={a} telegraph={telegraphs.get(a.id) ?? null} active={active === a.id} director={director} anchors={anchors} />
      ))}
    </group>
  );
}
