/**
 * @module engine/feel/Sparks
 * Hit sparks (docs/08 M3 feel v1): ink flecks for a plain blow, vermilion for
 * a Counter-Art, violet-teal motes for Qi, gold for a talisman, jade for a
 * mitigated or healed hit. One pooled `Points` cloud (a single draw call);
 * particles integrate on the director's scaled clock, so a hit-stop freezes
 * them mid-flight. Engine-local PRNG only.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { prng } from '../diorama/terrainArt.ts';
import type { SparkPalette } from './beats.ts';

const POOL = 240;
const GRAVITY = 7.5;
const DRAG = 2.2;

const PALETTES: Readonly<Record<SparkPalette, readonly string[]>> = {
  ink: ['#1b1a22', '#1b1a22', '#3a3646', '#efe6cf'],
  vermilion: ['#e0402a', '#ff7a3a', '#ffd08a', '#b02a22'],
  qi: ['#9a63e0', '#c9a2ff', '#2fb3a6', '#e8f4ff'],
  gold: ['#ffd98a', '#e0a858', '#fff4d0'],
  jade: ['#7fe0b0', '#3f7a64', '#d8f7e6'],
};

export interface SparkField {
  spawn(at: THREE.Vector3, palette: SparkPalette, count: number, spread?: number): void;
  step(seconds: number): void;
  readonly points: THREE.Points;
}

export function createSparkField(seed = 0x5a7c): SparkField {
  const rand = prng(seed);
  const pos = new Float32Array(POOL * 3).fill(-100);
  const col = new Float32Array(POOL * 3);
  const vel = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL);
  const geo = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(pos, 3);
  const colors = new THREE.BufferAttribute(col, 3);
  geo.setAttribute('position', positions);
  geo.setAttribute('color', colors);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const mat = new THREE.PointsMaterial({ size: 0.085, vertexColors: true, sizeAttenuation: true, depthWrite: false, toneMapped: false });
  const points = new THREE.Points(geo, mat);
  points.name = 'sparks';
  points.frustumCulled = false;
  points.renderOrder = 3;
  let next = 0;
  const c = new THREE.Color();
  return {
    points,
    spawn(at, palette, count, spread = 0.35) {
      const colours = PALETTES[palette];
      for (let k = 0; k < count; k++) {
        const i = next;
        next = (next + 1) % POOL;
        const a = rand() * Math.PI * 2;
        const up = 0.6 + rand() * 2.4;
        const out = 1.2 + rand() * 2.6;
        pos[i * 3] = at.x + (rand() - 0.5) * spread;
        pos[i * 3 + 1] = at.y + (rand() - 0.5) * spread;
        pos[i * 3 + 2] = at.z + (rand() - 0.5) * spread;
        vel[i * 3] = Math.cos(a) * out;
        vel[i * 3 + 1] = up;
        vel[i * 3 + 2] = Math.sin(a) * out * 0.6;
        life[i] = 0.35 + rand() * 0.45;
        c.set(colours[Math.floor(rand() * colours.length)] ?? '#ffffff');
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
      }
      colors.needsUpdate = true;
    },
    step(dt) {
      if (dt <= 0) return;
      const k = Math.exp(-DRAG * dt);
      let live = false;
      for (let i = 0; i < POOL; i++) {
        const left = (life[i] ?? 0) - dt;
        if (left + dt <= 0) continue;
        live = true;
        life[i] = left;
        const x = i * 3;
        if (left <= 0) {
          pos[x + 1] = -100;
          continue;
        }
        const vx = (vel[x] ?? 0) * k;
        const vy = (vel[x + 1] ?? 0) * k - GRAVITY * dt;
        const vz = (vel[x + 2] ?? 0) * k;
        vel[x] = vx;
        vel[x + 1] = vy;
        vel[x + 2] = vz;
        pos[x] = (pos[x] ?? 0) + vx * dt;
        pos[x + 1] = (pos[x + 1] ?? 0) + vy * dt;
        pos[x + 2] = (pos[x + 2] ?? 0) + vz * dt;
      }
      if (live) positions.needsUpdate = true;
    },
  };
}

/** Mounts a spark field; the owner spawns into it and steps it with scaled time. */
export function Sparks({ field }: { field: SparkField }) {
  useEffect(
    () => () => {
      field.points.geometry.dispose();
      (field.points.material as THREE.Material).dispose();
    },
    [field],
  );
  return useMemo(() => <primitive object={field.points} />, [field]);
}
