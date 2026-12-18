/**
 * @module engine/diorama/Roofs
 * Roof meshes over roof groups and the roof cutaway (docs/02 §3.1 step 5).
 * Each group gets a gable roof with a gently concave (swept) profile, glazed
 * blue-grey tiles and a dark ridge beam. While the player stands on a tile of
 * a group, that roof fades to 15% and the group's camera-facing walls to 30%,
 * so the interior reads; the faded roof stops casting its shadow.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { toTexture } from '../three/textures.ts';
import type { RoofPlan } from './plan.ts';
import { TILE } from './terrainArt.ts';

export const ROOF_FADE = 0.15;
const OVERHANG = 0.4;

/** 16×16 glazed tile rows: channels every 4 px, courses every 4 px, a lighter drip lip. */
function roofTileImage() {
  const data = new Uint8ClampedArray(TILE * TILE * 4);
  const ramp = [
    [0x1b, 0x1a, 0x22],
    [0x2c, 0x36, 0x42],
    [0x3c, 0x4a, 0x58],
    [0x50, 0x61, 0x70],
    [0x6a, 0x7c, 0x8a],
  ] as const;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const cx = x % 4;
      const cy = y % 4;
      let k = cx === 0 ? 0 : cx === 1 ? 3 : cx === 2 ? 2 : 1;
      if (cy === 3) k = Math.max(0, k - 1);
      if (cy === 0 && cx !== 0) k = Math.min(4, k + 1);
      const c = ramp[k] ?? ramp[0];
      const i = (y * TILE + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  }
  return { width: TILE, height: TILE, data };
}

let roofTex: THREE.DataTexture | null = null;
function roofTexture(): THREE.DataTexture {
  if (!roofTex) roofTex = toTexture(roofTileImage(), true, true);
  return roofTex;
}

/**
 * Gable roof geometry in world space. Built in (along, across) coordinates,
 * `along` following the ridge; the profile sags between eave and ridge.
 */
export function roofGeometry(r: RoofPlan): THREE.BufferGeometry {
  const alongX = r.ridge === 'x';
  const a0 = (alongX ? r.minX : r.minZ) - OVERHANG;
  const a1 = (alongX ? r.maxX : r.maxZ) + 1 + OVERHANG;
  const c0 = (alongX ? r.minZ : r.minX) - OVERHANG;
  const c1 = (alongX ? r.maxZ : r.maxX) + 1 + OVERHANG;
  const cm = (c0 + c1) / 2;
  const half = (c1 - c0) / 2;
  const rise = Math.min(2.2, half * 0.62);
  const eave = r.eave - 0.05;
  // Profile from the eave (sweeping up a little at the very edge) to the ridge.
  const profile: [number, number][] = [
    [0, eave + 0.1],
    [0.45, eave + rise * 0.28],
    [1, eave + rise],
  ];
  const world = (a: number, c: number, y: number): [number, number, number] => (alongX ? [a, y, c] : [c, y, a]);
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (p: [number, number, number][], t: [number, number][]) => {
    for (let i = 0; i < 3; i++) {
      pos.push(...(p[i] as [number, number, number]));
      uv.push(...(t[i] as [number, number]));
    }
  };
  for (const side of [-1, 1]) {
    let slope = 0;
    for (let i = 0; i + 1 < profile.length; i++) {
      const [f0, y0] = profile[i] as [number, number];
      const [f1, y1] = profile[i + 1] as [number, number];
      const ca = cm + side * half * (1 - f0);
      const cb = cm + side * half * (1 - f1);
      const len = Math.hypot(half * (f1 - f0), y1 - y0);
      const v0 = slope;
      const v1 = slope + len;
      slope = v1;
      const p00 = world(a0, ca, y0);
      const p10 = world(a1, ca, y0);
      const p01 = world(a0, cb, y1);
      const p11 = world(a1, cb, y1);
      tri([p00, p10, p11], [[a0, v0], [a1, v0], [a1, v1]]);
      tri([p00, p11, p01], [[a0, v0], [a1, v1], [a0, v1]]);
    }
  }
  // Gable ends: fans from the eave midpoint.
  for (const a of [a0 + OVERHANG * 0.6, a1 - OVERHANG * 0.6]) {
    const ring: [number, number][] = [
      ...profile.map(([f, y]): [number, number] => [cm - half * (1 - f), y]),
      ...profile
        .slice(0, -1)
        .reverse()
        .map(([f, y]): [number, number] => [cm + half * (1 - f), y]),
    ];
    for (let i = 0; i + 1 < ring.length; i++) {
      const [ca, ya] = ring[i] as [number, number];
      const [cb, yb] = ring[i + 1] as [number, number];
      tri([world(a, cm, eave), world(a, ca, ya), world(a, cb, yb)], [[cm, eave], [ca, ya], [cb, yb]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function ridgeBeam(r: RoofPlan): THREE.Mesh {
  const alongX = r.ridge === 'x';
  const len = (alongX ? r.maxX - r.minX : r.maxZ - r.minZ) + 1 + OVERHANG * 2.4;
  const half = ((alongX ? r.maxZ - r.minZ : r.maxX - r.minX) + 1) / 2 + OVERHANG;
  const top = r.eave - 0.05 + Math.min(2.2, half * 0.62);
  const geo = new THREE.BoxGeometry(alongX ? len : 0.22, 0.2, alongX ? 0.22 : len);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#25222c', roughness: 0.7, transparent: true }));
  m.position.set(alongX ? (r.minX + r.maxX + 1) / 2 : (r.minX + r.maxX + 1) / 2, top + 0.06, alongX ? (r.minZ + r.maxZ + 1) / 2 : (r.minZ + r.maxZ + 1) / 2);
  m.castShadow = true;
  m.userData['roofKey'] = r.key;
  return m;
}

export function Roofs({ roofs }: { roofs: readonly RoofPlan[] }) {
  const meshes = useMemo(
    () =>
      roofs.flatMap((r) => {
        const mat = new THREE.MeshStandardMaterial({
          map: roofTexture(),
          roughness: 0.55,
          metalness: 0,
          side: THREE.DoubleSide,
          transparent: true,
        });
        const roof = new THREE.Mesh(roofGeometry(r), mat);
        roof.castShadow = true;
        roof.receiveShadow = true;
        roof.userData['roofKey'] = r.key;
        roof.name = `roof:${r.key}`;
        return [roof, ridgeBeam(r)];
      }),
    [roofs],
  );
  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);
  return (
    <group name="roofs">
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </group>
  );
}

/**
 * The cutaway while the player is under a roof: roofs (`roofKey`) fade to
 * ROOF_FADE and stop casting shadows; that roof group's camera-facing walls
 * (`fadeRoof`) sink to their stub through the terrain shader's `uCut`.
 */
export function useRoofFade(root: RefObject<THREE.Object3D | null>, inside: string | null, frozen: boolean): void {
  useFrame((_, delta) => {
    root.current?.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const roof = o.userData['roofKey'] as string | undefined;
      const wall = o.userData['fadeRoof'] as string | undefined;
      if (roof) {
        const mat = o.material as THREE.MeshStandardMaterial;
        const faded = roof === inside;
        const goal = faded ? ROOF_FADE : 1;
        mat.opacity = frozen ? goal : THREE.MathUtils.damp(mat.opacity, goal, 10, delta);
        mat.depthWrite = mat.opacity > 0.98;
        o.castShadow = !faded;
      } else if (wall) {
        const cut = o.userData['cut'] as { value: number };
        const top = o.userData['wallTop'] as number;
        const stub = o.userData['cutY'] as number;
        // Ease within [stub, top]; above the top the clamp is a no-op.
        const cutting = wall === inside;
        const goal = cutting ? stub : top + 0.01;
        // A cut wall stops casting its full-height shadow into the room, as the faded roof does.
        o.castShadow = !cutting;
        const from = Math.min(cut.value, top + 0.01);
        cut.value = frozen ? goal : THREE.MathUtils.damp(from, goal, 12, delta);
      }
    });
  });
}
