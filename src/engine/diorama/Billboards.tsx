/**
 * @module engine/diorama/Billboards
 * Every prop sprite, background figure and framing bamboo clump in a zone,
 * drawn from one shared atlas (docs/02 §3.2, §9): one InstancedMesh for
 * shadow-casting billboards, one for the rest, one for flat ground decals.
 * Billboards are cylindrical (yaw only) and face the fixed camera yaw; their
 * shadows use an alpha-tested depth material, so they are silhouettes.
 */
import { useFrame } from '@react-three/fiber';
import { scaled } from '../feel/stageFx.ts';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { MANIFEST, pixelArt } from '../assets/manifest.ts';
import { SPRITE_ART } from '../assets/sprites/index.ts';
import { packAtlas, type AtlasEntry, type SpriteAtlas } from '../sprites/atlas.ts';
import { toTexture } from '../three/textures.ts';
import type { DioramaPlan } from './plan.ts';

export const PX = 16;
/** The camera's fixed yaw (docs/02 §1): billboards turn to face it once. */
export const CAMERA_YAW = Math.PI / 4;

let shared: { atlas: SpriteAtlas; map: THREE.DataTexture; normal: THREE.DataTexture; emissive: THREE.DataTexture } | null = null;

/** The page-wide sprite atlas and its textures (built on first use). */
export function spriteAtlas() {
  if (!shared) {
    const atlas = packAtlas(SPRITE_ART);
    shared = { atlas, map: toTexture(atlas.image, true), normal: toTexture(atlas.normals, false), emissive: toTexture(atlas.emissive, true) };
  }
  return shared;
}

const VERT_PARS = /* glsl */ `
attribute vec4 iRect;
attribute vec2 iAnim;
uniform float uTime;
uniform vec2 uAtlasSize;
`;
const VERT_UV = /* glsl */ `
#include <uv_vertex>
{
  float frame = iAnim.x > 1.5 ? mod(floor(uTime * iAnim.y + iRect.x * 0.37), iAnim.x) : 0.0;
  vec2 atlasPx = vec2(iRect.x + (frame + uv.x) * iRect.z, iRect.y + (1.0 - uv.y) * iRect.w);
  vec2 auv = vec2(atlasPx.x / uAtlasSize.x, 1.0 - atlasPx.y / uAtlasSize.y);
  #ifdef USE_MAP
  vMapUv = auv;
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv = auv;
  #endif
  #ifdef USE_EMISSIVEMAP
  vEmissiveMapUv = auv;
  #endif
}
`;

export interface SpriteUniforms {
  readonly uTime: { value: number };
  readonly uAtlasSize: { value: THREE.Vector2 };
}

/** Patches a material to read its uvs from the per-instance atlas rect. */
export function atlasPatch(mat: THREE.Material, uniforms: SpriteUniforms, cacheKey: string): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = uniforms.uTime;
    shader.uniforms['uAtlasSize'] = uniforms.uAtlasSize;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <uv_vertex>', VERT_UV);
  };
  mat.customProgramCacheKey = () => cacheKey;
}

/** Plane with its pivot at bottom centre: x ∈ [−½, ½], y ∈ [0, 1]. */
function pivotPlane(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.translate(0, 0.5, 0);
  return g;
}

export interface Placement {
  readonly entry: AtlasEntry;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly flip: boolean;
}

const tmp = {
  m: new THREE.Matrix4(),
  r: new THREE.Matrix4(),
  o: new THREE.Matrix4(),
  s: new THREE.Matrix4(),
};

/** World matrix of one sprite: stand on the anchor pixel (billboard) or centre on it (decal). */
export function spriteMatrix(p: Placement, decal: boolean, yaw: number = CAMERA_YAW): THREE.Matrix4 {
  const { entry: e, scale } = p;
  const w = (e.width / PX) * scale;
  const h = (e.height / PX) * scale;
  const lx = (e.anchor.x + 0.5) / e.width - 0.5;
  const ly = decal ? 1 - (e.anchor.y + 0.5) / e.height : 1 - (e.anchor.y + 1) / e.height;
  const sx = p.flip ? -w : w;
  tmp.s.makeScale(sx, h, 1);
  tmp.o.makeTranslation(-lx * sx, -ly * h, 0);
  if (decal) tmp.r.makeRotationX(-Math.PI / 2);
  else tmp.r.makeRotationY(yaw);
  return tmp.m.makeTranslation(p.x, p.y + (decal ? 0.012 : 0), p.z).multiply(tmp.r).multiply(tmp.o).multiply(tmp.s);
}

export function buildMesh(list: readonly Placement[], decal: boolean, casts: boolean, uniforms: SpriteUniforms, name: string) {
  const { map, normal, emissive } = spriteAtlas();
  const geo = pivotPlane();
  const rect = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
  const anim = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap: normal,
    emissiveMap: emissive,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 1,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0,
  });
  atlasPatch(mat, uniforms, 'sprite-atlas');
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  list.forEach((p, i) => {
    rect.setXYZW(i, p.entry.x, p.entry.y, p.entry.width, p.entry.height);
    anim.setXY(i, p.entry.frames, p.entry.fps);
    mesh.setMatrixAt(i, spriteMatrix(p, decal));
  });
  geo.setAttribute('iRect', rect);
  geo.setAttribute('iAnim', anim);
  mesh.count = list.length;
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  if (casts) {
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    atlasPatch(depth, uniforms, 'sprite-atlas-depth');
    mesh.customDepthMaterial = depth;
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = name;
  return mesh;
}

export interface BillboardLayers {
  readonly casters: THREE.InstancedMesh;
  readonly plain: THREE.InstancedMesh;
  readonly decals: THREE.InstancedMesh;
  /** The standing sprites behind each layer, for re-aiming at a moving camera. */
  readonly standing: readonly { readonly mesh: THREE.InstancedMesh; readonly list: readonly Placement[] }[];
}

/** Sorts a zone's props and framing into the three instanced layers. */
export function buildBillboards(plan: DioramaPlan, uniforms: SpriteUniforms): BillboardLayers {
  const { atlas } = spriteAtlas();
  const casters: Placement[] = [];
  const plain: Placement[] = [];
  const decals: Placement[] = [];
  for (const p of plan.props) {
    const def = MANIFEST.props[p.prop];
    const entry = def?.sprite ? atlas.entries.get(def.sprite) : undefined;
    if (!def || !entry || !def.sprite || !pixelArt(def.sprite)) continue;
    const placement: Placement = { entry, x: p.x, y: p.y, z: p.z, scale: 1, flip: false };
    (!def.billboard ? decals : def.castsShadow ? casters : plain).push(placement);
  }
  const bamboo = atlas.entries.get('sprite.prop_bamboo_clump');
  if (bamboo) for (const b of plan.bamboo) casters.push({ entry: bamboo, x: b.x, y: b.y, z: b.z, scale: b.scale, flip: b.flip });
  const layers = {
    casters: buildMesh(casters, false, true, uniforms, 'billboards:casters'),
    plain: buildMesh(plain, false, false, uniforms, 'billboards:plain'),
    decals: buildMesh(decals, true, false, uniforms, 'billboards:decals'),
  };
  return { ...layers, standing: [{ mesh: layers.casters, list: casters }, { mesh: layers.plain, list: plain }] };
}

export function createSpriteUniforms(): SpriteUniforms {
  const { atlas } = spriteAtlas();
  return { uTime: { value: 0 }, uAtlasSize: { value: new THREE.Vector2(atlas.image.width, atlas.image.height) } };
}

export interface BillboardsProps {
  readonly plan: DioramaPlan;
  readonly uniforms: SpriteUniforms;
  readonly frozen: boolean;
  readonly glow: number;
  /**
   * Battle stages: turn every standing sprite toward the camera (cylindrical,
   * per instance) whenever it moves. The diorama's camera keeps one yaw, so
   * its sprites are aimed once.
   */
  readonly faceCamera?: boolean;
}

export function Billboards({ plan, uniforms, frozen, glow, faceCamera = false }: BillboardsProps) {
  const layers = useMemo(() => buildBillboards(plan, uniforms), [plan, uniforms]);
  const aimedFrom = useMemo(() => new THREE.Vector3(Infinity, 0, 0), [layers]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      for (const m of [layers.casters, layers.plain, layers.decals]) m.geometry.dispose();
    },
    [layers],
  );
  useEffect(() => {
    // Lantern paper and embers glow brighter as the light fails.
    for (const m of [layers.casters, layers.plain, layers.decals]) (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.55 + 1.9 * glow;
  }, [layers, glow]);
  useFrame(({ camera }, delta) => {
    if (!frozen) uniforms.uTime.value += scaled(delta);
    if (!faceCamera || camera.position.distanceToSquared(aimedFrom) < 1e-6) return;
    aimedFrom.copy(camera.position);
    for (const { mesh, list } of layers.standing) {
      list.forEach((p, i) => mesh.setMatrixAt(i, spriteMatrix(p, false, Math.atan2(camera.position.x - p.x, camera.position.z - p.z))));
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group name="billboards">
      {layers.casters.count > 0 && <primitive object={layers.casters} />}
      {layers.plain.count > 0 && <primitive object={layers.plain} />}
      {layers.decals.count > 0 && <primitive object={layers.decals} />}
    </group>
  );
}
