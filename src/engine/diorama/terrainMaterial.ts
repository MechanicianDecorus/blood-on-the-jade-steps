/**
 * @module engine/diorama/terrainMaterial
 * The terrain column geometry and its MeshStandardMaterial patch (docs/02
 * §3.1, §3.3). One unit column (top + four sides, no bottom) is instanced per
 * tile. The `onBeforeCompile` injection:
 *
 *  - collapses side faces whose cull bit is clear (hidden by a taller or equal
 *    neighbour) to zero area;
 *  - clamps every vertex under `uCut` (world y): the cutaway that drops a
 *    roof group's camera-facing walls to a stub while the player is inside;
 *  - picks the atlas tile per fragment from world height: top variant, `cliff`
 *    for the first unit under the top edge (it carries the lip), `deep` below
 *    that, `plinth` under ground level (the cut-away cross-section);
 *  - samples map, normal and roughness maps at that atlas uv with an exact,
 *    per-face tangent frame (derivative TBNs would speckle at tile seams).
 */
import * as THREE from 'three';
import type { TerrainKind } from '../../core/schema/world.ts';
import { roughnessMap, terrainNormalMap } from '../sprites/normals.ts';
import { texture } from '../three/textures.ts';
import { STRIP, terrainFinish, terrainStrip } from './terrainArt.ts';

/** Face ids in the `aFace` attribute: 0 top, then the sides n, e, s, w (cull bits 1, 2, 4, 8). */
export function columnGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const face: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], f: number) => {
    for (const v of [a, b, c, a, c, d]) {
      pos.push(...v);
      nrm.push(...n);
      face.push(f);
    }
  };
  const h = 0.5;
  quad([-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h], [0, 1, 0], 0); // top
  quad([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], [0, 0, -1], 1); // north
  quad([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], [1, 0, 0], 2); // east
  quad([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], [0, 0, 1], 3); // south
  quad([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], [-1, 0, 0], 4); // west
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1));
  // The standard shader chunks still expect a uv attribute; the patch ignores it.
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return g;
}

const VERTEX_PARS = /* glsl */ `
attribute float aFace;
attribute vec3 iData; // variant, side cull mask, top (world y)
uniform float uCut;
varying vec3 vWorld;
varying float vFace;
varying float vVariant;
varying float vTop;
`;

const VERTEX_MAIN = /* glsl */ `
#include <begin_vertex>
vFace = aFace;
vVariant = iData.x;
vTop = min(iData.z, uCut);
// Columns are scaled and translated, never rotated: clamp in instance space.
transformed.y = min(transformed.y, (uCut - instanceMatrix[3][1]) / instanceMatrix[1][1]);
if (aFace > 0.5) {
  int bit = int(aFace + 0.5) - 1;
  if (((int(iData.y + 0.5) >> bit) & 1) == 0) transformed = vec3(0.0);
}
vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vWorld;
varying float vFace;
varying float vVariant;
varying float vTop;
uniform float uStripTiles;
uniform float uTint;
vec3 tTan; vec3 tBit; vec3 tNrm;
vec2 terrainUv() {
  int f = int(vFace + 0.5);
  float tile; vec2 local;
  if (f == 0) {
    tile = vVariant; local = vec2(fract(vWorld.x), fract(-vWorld.z));
    tTan = vec3(1., 0., 0.); tBit = vec3(0., 0., -1.); tNrm = vec3(0., 1., 0.);
  } else {
    if (f == 1) { local.x = fract(-vWorld.x); tTan = vec3(-1., 0., 0.); tNrm = vec3(0., 0., -1.); }
    else if (f == 2) { local.x = fract(-vWorld.z); tTan = vec3(0., 0., -1.); tNrm = vec3(1., 0., 0.); }
    else if (f == 3) { local.x = fract(vWorld.x); tTan = vec3(1., 0., 0.); tNrm = vec3(0., 0., 1.); }
    else { local.x = fract(vWorld.z); tTan = vec3(0., 0., 1.); tNrm = vec3(-1., 0., 0.); }
    tBit = vec3(0., 1., 0.);
    float depth = vTop - vWorld.y;
    if (vWorld.y < 0.0) { tile = 5.0; local.y = fract(vWorld.y); }
    else if (depth < 1.0) { tile = 3.0; local.y = 1.0 - depth; }
    else { tile = 4.0; local.y = fract(1.0 - depth); }
  }
  local = clamp(local, 0.001, 0.999);
  return vec2((tile + local.x) / uStripTiles, local.y);
}
`;

const FRAGMENT_MAP = /* glsl */ `
vec2 atlasUv = terrainUv();
vec4 sampledDiffuseColor = texture2D( map, atlasUv );
// Side faces sit in a little shade so terrace edges read (an ambient-occlusion stand-in).
if (vFace > 0.5) sampledDiffuseColor.rgb *= 0.85;
diffuseColor *= sampledDiffuseColor;
diffuseColor.rgb *= uTint;
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
float roughnessFactor = roughness * texture2D( roughnessMap, atlasUv ).g;
`;

const FRAGMENT_NORMAL = /* glsl */ `
vec3 mapN = texture2D( normalMap, atlasUv ).xyz * 2.0 - 1.0;
mapN.xy *= normalScale;
vec3 nWorld = normalize( tTan * mapN.x + tBit * mapN.y + tNrm * mapN.z );
normal = normalize( ( viewMatrix * vec4( nWorld, 0.0 ) ).xyz );
`;

export interface TerrainMaterialOptions {
  readonly kind: TerrainKind;
  /** The cutaway ceiling (world y); share the object to animate it. Defaults to no cut. */
  readonly cut?: { value: number };
}

/** No cutaway: far above any terrain. */
export const NO_CUT = 1000;

/** A per-kind terrain material; `uTint` lets the builder dim it, `cut` drops walls to a stub. */
export function terrainMaterial({ kind, cut = { value: NO_CUT } }: TerrainMaterialOptions): THREE.MeshStandardMaterial {
  const strip = () => terrainStrip(kind);
  const mat = new THREE.MeshStandardMaterial({
    map: texture(`terrain:${kind}`, true, strip),
    normalMap: texture(`terrain:${kind}:n`, false, () => terrainNormalMap(strip())),
    roughnessMap: texture(`terrain:${kind}:r`, false, () => roughnessMap(strip(), terrainFinish(kind))),
    roughness: 1,
    metalness: 0,
  });
  mat.normalScale.set(0.9, 0.9);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uStripTiles'] = { value: STRIP.length };
    shader.uniforms['uTint'] = { value: 1 };
    shader.uniforms['uCut'] = cut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', VERTEX_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <roughnessmap_fragment>', FRAGMENT_ROUGHNESS)
      .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
  };
  // Every kind compiles to the same program; the cache key keeps three from mixing patched and plain shaders.
  mat.customProgramCacheKey = () => 'terrain-column';
  return mat;
}

/** Per-instance data for the shader: [variant, side mask, top]. */
export function columnInstanceData(n: number): THREE.InstancedBufferAttribute {
  return new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
}
