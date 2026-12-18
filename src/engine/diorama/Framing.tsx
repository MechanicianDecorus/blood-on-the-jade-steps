/**
 * @module engine/diorama/Framing
 * What surrounds the diorama (docs/02 §1 "a lantern-lit diorama on a monk's
 * desk", §3.1): a dark lacquered desk the slab sits on, lit in a soft pool
 * that falls off away from the map, and skirts, gradient curtains just outside
 * the map edges that sink the base of the cut-away cross-section into the
 * desk's shade. Both follow the fog every frame: by day the desk is a warm
 * dark brown tinted by the light; by night it is the fog's own navy, so the
 * surround never reads as a pale slab (fog-coloured) or a black void.
 * The bamboo framing itself is part of the billboard layer (plan.bamboo).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { PLINTH_Y } from './plan.ts';

const SKIRT_OUT = 0.7;
const SKIRT_TOP = 0.9;
/** How far the desk extends past the map on every side (world units). */
const DESK_MARGIN = 40;
/** Daylight desk: the fog's colour times a warm, dark lacquer (linear). Morning reads as about sRGB (70, 58, 48). */
const DESK_TINT = new THREE.Color(0.083, 0.0535, 0.0346);
/** Night desk: the fog's own colour, shaded (fog luminance below NIGHT_LUMA blends toward it). */
const NIGHT_SHADE = 0.4;
const NIGHT_LUMA = 0.2;
/** Light pool: full under the slab, falling to POOL_FLOOR about POOL_RADIUS units out. */
const POOL_FLOOR = 0.35;
const POOL_RADIUS = 7;
const POOL_TEXELS = 128;

/**
 * Linear-data falloff texture over the desk plane: 1 on the map footprint,
 * then an inverse-square fade by distance from its rectangle.
 */
function poolTexture(w: number, d: number): THREE.DataTexture {
  const n = POOL_TEXELS;
  const data = new Uint8Array(n * n * 4);
  const sizeX = w + 2 * DESK_MARGIN;
  const sizeZ = d + 2 * DESK_MARGIN;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * sizeX - DESK_MARGIN;
      // Plane UV v runs up the texture; after the -90° tilt that is toward -z (north).
      const z = (1 - (j + 0.5) / n) * sizeZ - DESK_MARGIN;
      const dx = Math.max(0, -x, x - w);
      const dz = Math.max(0, -z, z - d);
      const r = Math.hypot(dx, dz) / POOL_RADIUS;
      const v = POOL_FLOOR + (1 - POOL_FLOOR) / (1 + r * r);
      const k = (j * n + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = Math.round(v * 255);
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** The desk colour for a fog colour (linear in, linear out). */
export function deskColor(fog: THREE.Color, out: THREE.Color): THREE.Color {
  const luma = 0.2126 * fog.r + 0.7152 * fog.g + 0.0722 * fog.b;
  const night = 1 - Math.min(1, luma / NIGHT_LUMA);
  const r = fog.r * (DESK_TINT.r + (NIGHT_SHADE - DESK_TINT.r) * night);
  const g = fog.g * (DESK_TINT.g + (NIGHT_SHADE - DESK_TINT.g) * night);
  const b = fog.b * (DESK_TINT.b + (NIGHT_SHADE - DESK_TINT.b) * night);
  return out.setRGB(r, g, b);
}

function skirtGeometry(w: number, d: number): THREE.BufferGeometry {
  const lo = PLINTH_Y - 0.2;
  const corners: [number, number][] = [
    [-SKIRT_OUT, -SKIRT_OUT],
    [w + SKIRT_OUT, -SKIRT_OUT],
    [w + SKIRT_OUT, d + SKIRT_OUT],
    [-SKIRT_OUT, d + SKIRT_OUT],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i] as [number, number];
    const [bx, bz] = corners[(i + 1) % 4] as [number, number];
    pos.push(ax, lo, az, bx, lo, bz, bx, SKIRT_TOP, bz, ax, lo, az, bx, SKIRT_TOP, bz, ax, SKIRT_TOP, az);
    col.push(1, 1, 1, 0.92, 1, 1, 1, 0.92, 1, 1, 1, 0, 1, 1, 1, 0.92, 1, 1, 1, 0, 1, 1, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

export function Framing({ width, depth }: { width: number; depth: number }) {
  const scene = useThree((s) => s.scene);
  const { ground, skirt } = useMemo(() => {
    const g = new THREE.Mesh(
      new THREE.PlaneGeometry(width + 2 * DESK_MARGIN, depth + 2 * DESK_MARGIN),
      new THREE.MeshBasicMaterial({ color: '#1e1c22', map: poolTexture(width, depth), fog: true }),
    );
    g.rotation.x = -Math.PI / 2;
    g.position.set(width / 2, PLINTH_Y - 0.01, depth / 2);
    g.name = 'framing:ground';
    const s = new THREE.Mesh(
      skirtGeometry(width, depth),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    s.name = 'framing:mist';
    s.renderOrder = 3;
    return { ground: g, skirt: s };
  }, [width, depth]);
  useEffect(
    () => () => {
      ground.geometry.dispose();
      (ground.material as THREE.MeshBasicMaterial).map?.dispose();
      skirt.geometry.dispose();
    },
    [ground, skirt],
  );
  // Desk and skirt follow the fog, so the slab's base sinks into the same shade by day and night.
  useFrame(() => {
    const fog = scene.fog;
    if (!(fog instanceof THREE.Fog)) return;
    const desk = deskColor(fog.color, (ground.material as THREE.MeshBasicMaterial).color);
    (skirt.material as THREE.MeshBasicMaterial).color.copy(desk);
  });
  return (
    <group name="framing">
      <primitive object={ground} />
      <primitive object={skirt} />
    </group>
  );
}
