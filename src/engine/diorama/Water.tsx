/**
 * @module engine/diorama/Water
 * Water surfaces (docs/02 §3.5): every water tile of a zone merged into one
 * mesh (each body at its own level), drawn with a custom ShaderMaterial:
 *
 *  - two scrolling hash-noise height layers, sampled on the 16 px grid so the
 *    ripples stay pixel-crisp;
 *  - a Fresnel mix from the deep colour to the sky colour;
 *  - a quantised sun (or moon) glint;
 *  - shoreline foam from a baked shore-distance texture (plan.shore). The docs
 *    proposed the composer's depth texture; a baked tile mask is exact on a
 *    grid world, costs no depth pre-pass, and stays stable under `freeze=1`;
 *  - `uTime` from the engine clock, pinned at 0 under `freeze=1`;
 *  - the drowned moon (M7): on an active night, a pixel disc on the
 *    Moon-Drinking Pool, offset from its middle and mirrored (its bite on the
 *    wrong side), with a stepped halo and a texel-wobble from the ripples
 *    (engine/diorama/moonPool.ts places it). The moon_pool arena shows a giant one.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { MoonDisc } from './moonPool.ts';
import type { DioramaPlan } from './plan.ts';
import { TILE } from './terrainArt.ts';

const VERT = /* glsl */ `
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uSky;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform sampler2D uShore;
uniform vec2 uMapSize;
uniform vec4 uMoonPool; // x, z, radius, bite side (0 = no disc)
uniform vec3 uMoonColor;
varying vec3 vWorld;

float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float heightAt(vec2 p) {
  return vnoise(p * 1.7 + vec2(uTime * 0.21, uTime * 0.09)) * 0.6 + vnoise(p * 3.1 - vec2(uTime * 0.13, -uTime * 0.17)) * 0.4;
}

void main() {
  // Everything below runs on the 16-texels-per-unit grid.
  vec2 px = (floor(vWorld.xz * 16.0) + 0.5) / 16.0;
  float e = 1.0 / 16.0;
  float h = heightAt(px);
  float hx = heightAt(px + vec2(e, 0.0)) - h;
  float hz = heightAt(px + vec2(0.0, e)) - h;
  vec3 n = normalize(vec3(-hx * 6.0, 1.0, -hz * 6.0));
  vec3 v = normalize(cameraPosition - vWorld);
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);

  float shore = texture2D(uShore, vWorld.xz * 16.0 / uMapSize).r * 255.0;
  float shallow = 1.0 - clamp((shore - 1.0) / 5.0, 0.0, 1.0);
  vec3 base = mix(uDeep, uShallow, shallow * 0.7);
  float diffuse = max(dot(n, uSunDir), 0.0);
  vec3 col = base * (uAmbient + uSunColor * diffuse * 0.5);
  col = mix(col, uSky * (0.35 + 0.65 * length(uAmbient)), fresnel * 0.55);

  // Quantised glint: whole texels light up, never a smooth highlight.
  float spec = pow(max(dot(reflect(-uSunDir, n), v), 0.0), 48.0);
  col += uSunColor * step(0.55, spec) * 0.9;

  // Foam: a one- or two-texel band that breathes with the ripple height.
  float band = 1.2 + h * 1.6;
  float foam = step(shore, band) * step(0.5, shore);
  col = mix(col, uFoam * (uAmbient + uSunColor * 0.6), foam * 0.85);

  // The drowned moon: a quantised disc, offset and mirrored, trembling a texel with the ripples.
  float moonA = 0.0;
  if (uMoonPool.w != 0.0) {
    vec2 d = px - uMoonPool.xy;
    d.x += floor((h - 0.5) * 2.0 + 0.5) / 16.0;
    float r = uMoonPool.z;
    float disc = step(length(d), r);
    float bite = step(length(d - vec2(uMoonPool.w * r * 0.55, -r * 0.12)), r * 0.78);
    float lit = disc * (1.0 - bite * 0.82);
    float halo = step(length(d), r * 1.7) * (1.0 - disc) * 0.22 + step(length(d), r * 2.4) * (1.0 - step(length(d), r * 1.7)) * 0.08;
    col = mix(col, uMoonColor, lit * 0.92);
    col += uMoonColor * halo;
    moonA = lit * 0.3 + halo;
  }

  gl_FragColor = vec4(col, mix(0.78, 0.55, shallow) + foam * 0.2 + moonA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export interface WaterUniforms {
  readonly uTime: { value: number };
  readonly uSunDir: { value: THREE.Vector3 };
  readonly uSunColor: { value: THREE.Color };
  readonly uAmbient: { value: THREE.Color };
  readonly uSky: { value: THREE.Color };
}

function waterGeometry(plan: DioramaPlan): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const t of plan.water) {
    const [x0, x1, z0, z1, y] = [t.x, t.x + 1, t.z, t.z + 1, t.surface];
    pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  return g;
}

function shoreTexture(plan: DioramaPlan): THREE.DataTexture {
  const w = plan.width * TILE;
  const h = plan.depth * TILE;
  const data = new Uint8Array(w * h * 4);
  plan.shore.forEach((d, i) => {
    data[i * 4] = d;
    data[i * 4 + 3] = 255;
  });
  // Row 0 is z = 0, which DataTexture puts at v = 0: world z maps to v directly.
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function Water({ plan, uniforms, frozen, moon = null }: { plan: DioramaPlan; uniforms: WaterUniforms; frozen: boolean; moon?: MoonDisc | null }) {
  const mesh = useMemo(() => {
    const shore = shoreTexture(plan);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...THREE.UniformsLib.fog,
        ...uniforms,
        uDeep: { value: new THREE.Color('#1f4a55') },
        uShallow: { value: new THREE.Color('#4f8f8a') },
        uFoam: { value: new THREE.Color('#e6efe8') },
        uShore: { value: shore },
        uMapSize: { value: new THREE.Vector2(plan.width * TILE, plan.depth * TILE) },
        uMoonPool: { value: new THREE.Vector4(0, 0, 0, 0) },
        uMoonColor: { value: new THREE.Color('#f4ecd2') },
      },
    });
    const m = new THREE.Mesh(waterGeometry(plan), material);
    m.renderOrder = 2;
    m.name = 'water';
    return m;
  }, [plan, uniforms]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.ShaderMaterial).uniforms['uShore']?.value?.dispose();
      (mesh.material as THREE.ShaderMaterial).dispose();
    },
    [mesh],
  );
  // Frozen pages draw on demand: a moved disc asks for a frame of its own.
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const u = (mesh.material as THREE.ShaderMaterial).uniforms['uMoonPool'];
    if (u) (u.value as THREE.Vector4).set(moon?.x ?? 0, moon?.z ?? 0, moon?.radius ?? 0, moon ? moon.bite : 0);
    invalidate();
    ((window as unknown as { __dbgW: unknown[] }).__dbgW ??= []).push(mesh);
  }, [mesh, moon, invalidate]);
  useFrame((_, delta) => {
    if (!frozen) uniforms.uTime.value += delta;
  });
  return plan.water.length > 0 ? <primitive object={mesh} /> : null;
}

export function createWaterUniforms(): WaterUniforms {
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color('#ffffff') },
    uAmbient: { value: new THREE.Color('#888888') },
    uSky: { value: new THREE.Color('#b9d4ee') },
  };
}
