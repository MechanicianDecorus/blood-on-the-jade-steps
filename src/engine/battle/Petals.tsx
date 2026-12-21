/**
 * @module engine/battle/Petals
 * Falling petals over the Jade Summit (docs/02 §4, docs/06 §7): one Points draw.
 * Each petal falls, sways and tumbles in the vertex shader from `uTime` (pinned
 * at 0 under `freeze=1`, so a screenshot still shows a drift of petals in the
 * air). The tumble squashes the sprite's width; the fragment cuts a pointed
 * oval with a deeper base. Positions come from the engine PRNG, never the sim.
 */
import { useFrame } from '@react-three/fiber';
import { scaled } from '../feel/stageFx.ts';
import { currentFeelScales } from '../settings.ts';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { prng } from '../diorama/terrainArt.ts';

const COUNT = 260;
const TOP = 9;

const VERT = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform float uScale;
varying float vTurn;
varying float vShade;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  float fall = 0.45 + aSeed.x * 0.35;
  p.y = mod(p.y - uTime * fall, ${TOP.toFixed(1)});
  p.x += sin(uTime * 0.6 + aSeed.y * 6.283) * 0.7;
  p.z += cos(uTime * 0.45 + aSeed.z * 6.283) * 0.4;
  vTurn = abs(sin(uTime * (1.2 + aSeed.z * 1.6) + aSeed.x * 6.283));
  vShade = aSeed.y;
  vec4 mvPosition = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = (0.55 + aSeed.z * 0.35) * uScale / -mvPosition.z;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform vec3 uPale;
uniform vec3 uDeep;
varying float vTurn;
varying float vShade;
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord - 0.5;
  q.x /= max(0.25, vTurn) * 0.55;
  // A pointed oval: narrower toward the tip.
  float w = 0.5 - q.y * 0.35;
  if (length(vec2(q.x / w, q.y * 2.1)) > 0.5) discard;
  vec3 col = mix(uPale, uDeep, clamp(0.5 - q.y + vShade * 0.4, 0.0, 1.0));
  gl_FragColor = vec4(col, 0.92);
  #include <fog_fragment>
}
`;

function petalGeometry(w: number, d: number): THREE.BufferGeometry {
  const r = prng(0x9e7a1);
  const pos = new Float32Array(COUNT * 3);
  const seed = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    pos.set([-6 + r() * (w + 6), r() * TOP, -1 + r() * (d + 1)], i * 3);
    seed.set([r(), r(), r()], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  return g;
}

export function Petals({ width, depth, frozen }: { width: number; depth: number; frozen: boolean }) {
  const time = useMemo(() => ({ value: 0 }), []);
  const points = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...THREE.UniformsLib.fog,
        uTime: time,
        uScale: { value: 520 },
        uPale: { value: new THREE.Color('#fde3ea') },
        uDeep: { value: new THREE.Color('#e98aa6') },
      },
    });
    const pts = new THREE.Points(petalGeometry(width, depth), mat);
    pts.name = 'drift:petals';
    pts.frustumCulled = false;
    return pts;
  }, [width, depth, time]);
  useEffect(() => () => points.geometry.dispose(), [points]);
  useFrame((_, delta) => {
    // Reduced motion slows the drift to a near-still fall; the flourish slows it with the world.
    if (!frozen) time.value += scaled(Math.min(delta, 0.1)) * currentFeelScales().particles;
  });
  return <primitive object={points} />;
}
