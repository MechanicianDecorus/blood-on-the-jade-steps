/**
 * @module engine/diorama/Weather
 * Weather particles (docs/02 §3.6): rain and storm streaks as one LineSegments
 * draw, mist as one Points draw of soft, flat wisps, both animated in the vertex
 * shader from `uTime` (pinned at 0 under `freeze=1`, so screenshots still show
 * the streaks). Thunderstorms flash: an engine-PRNG schedule drives `flash`
 * (read by the lighting rig and the post stack), never under `freeze=1`.
 */
import { useFrame } from '@react-three/fiber';
import { scaled } from '../feel/stageFx.ts';
import { currentFeelScales } from '../settings.ts';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Weather } from '../../core/schema/primitives.ts';
import { WEATHER_VISUALS } from '../assets/lighting.ts';
import { prng } from './terrainArt.ts';

const RAIN_COUNT = { none: 0, mist: 0, rain: 1500, storm: 3000 } as const;
const MIST_COUNT = 300;
const RAIN_TOP = 12;

const RAIN_VERT = /* glsl */ `
attribute float aEnd;
uniform float uTime;
uniform float uSpeed;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  p.y = mod(p.y - uTime * uSpeed, ${RAIN_TOP.toFixed(1)}) - 1.0;
  p += aEnd * vec3(0.06, -0.42, 0.06);
  vec4 mvPosition = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const RAIN_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(uColor, uAlpha);
  #include <fog_fragment>
}
`;

const MIST_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aSize;
#include <fog_pars_vertex>
void main() {
  vec3 p = position + vec3(sin(uTime * 0.07 + position.z) * 1.4, 0.0, cos(uTime * 0.05 + position.x) * 1.1);
  vec4 mvPosition = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = aSize * uScale / -mvPosition.z;
  #include <fog_vertex>
}
`;
const MIST_FRAG = /* glsl */ `
uniform vec3 uColor;
#include <fog_pars_fragment>
void main() {
  // A wide, flat, soft-edged wisp rather than a disc (discs read as bokeh or snow).
  vec2 q = (gl_PointCoord - 0.5) * vec2(2.0, 4.4);
  float r = length(q);
  float a = (1.0 - smoothstep(0.0, 1.0, r)) * 0.1;
  gl_FragColor = vec4(uColor, a);
  #include <fog_fragment>
}
`;

function rainGeometry(count: number, w: number, d: number): THREE.BufferGeometry {
  const r = prng(0x5a1f + count);
  const pos = new Float32Array(count * 6);
  const end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = -4 + r() * (w + 8);
    const y = r() * RAIN_TOP;
    const z = -4 + r() * (d + 8);
    pos.set([x, y, z, x, y, z], i * 6);
    end.set([0, 1], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(w / 2, RAIN_TOP / 2, d / 2), Math.hypot(w, d, RAIN_TOP));
  return g;
}

function mistGeometry(w: number, d: number): THREE.BufferGeometry {
  const r = prng(0x3157);
  const pos = new Float32Array(MIST_COUNT * 3);
  const size = new Float32Array(MIST_COUNT);
  for (let i = 0; i < MIST_COUNT; i++) {
    pos.set([-3 + r() * (w + 6), 0.2 + r() * 2.2, -3 + r() * (d + 6)], i * 3);
    size[i] = 6 + r() * 8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(w / 2, 1.5, d / 2), Math.hypot(w, d));
  return g;
}

export interface WeatherProps {
  readonly weather: Weather;
  readonly width: number;
  readonly depth: number;
  readonly frozen: boolean;
  readonly flash: { value: number };
}

export function WeatherParticles({ weather, width, depth, frozen, flash }: WeatherProps) {
  const visual = WEATHER_VISUALS[weather];
  const time = useMemo(() => ({ value: 0 }), []);
  const rain = useMemo(() => {
    const count = RAIN_COUNT[visual.particles];
    if (count === 0) return null;
    const mat = new THREE.ShaderMaterial({
      vertexShader: RAIN_VERT,
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        ...THREE.UniformsLib.fog,
        uTime: time,
        uSpeed: { value: visual.particles === 'storm' ? 14 : 9 },
        uColor: { value: new THREE.Color('#b8c6d6') },
        uAlpha: { value: visual.particles === 'storm' ? 0.5 : 0.38 },
      },
    });
    const lines = new THREE.LineSegments(rainGeometry(count, width, depth), mat);
    lines.name = 'weather:rain';
    lines.frustumCulled = false;
    return lines;
  }, [visual.particles, width, depth, time]);
  const mist = useMemo(() => {
    if (visual.particles !== 'mist') return null;
    const mat = new THREE.ShaderMaterial({
      vertexShader: MIST_VERT,
      fragmentShader: MIST_FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: { ...THREE.UniformsLib.fog, uTime: time, uScale: { value: 380 }, uColor: { value: new THREE.Color('#e8edf2') } },
    });
    const pts = new THREE.Points(mistGeometry(width, depth), mat);
    pts.name = 'weather:mist';
    pts.frustumCulled = false;
    return pts;
  }, [visual.particles, width, depth, time]);
  useEffect(() => () => rain?.geometry.dispose(), [rain]);
  useEffect(() => () => mist?.geometry.dispose(), [mist]);

  // Lightning: engine-PRNG intervals of 4–10 s, a two-step flash (bright, dim, bright).
  const storm = useRef({ next: 3, t: -1, rnd: prng(0x7e57) });
  useFrame((_, delta) => {
    if (frozen) {
      flash.value = 0;
      return;
    }
    const scales = currentFeelScales();
    time.value += scaled(delta) * scales.particles;
    // No-flashes: the storm still rolls, but its lightning never strobes the screen.
    if (!visual.lightningFlashes || scales.flash === 0) {
      flash.value = 0;
      return;
    }
    const s = storm.current;
    s.next -= delta;
    if (s.next <= 0) {
      s.t = 0;
      s.next = 4 + s.rnd() * 6;
    }
    if (s.t >= 0) {
      s.t += delta;
      flash.value = s.t < 0.06 ? 1 : s.t < 0.12 ? 0.25 : s.t < 0.18 ? 0.8 : Math.max(0, 0.8 - (s.t - 0.18) * 4);
      if (s.t > 0.4) s.t = -1;
    } else flash.value = 0;
  });

  return (
    <group name="weather">
      {rain && <primitive object={rain} />}
      {mist && <primitive object={mist} />}
    </group>
  );
}
