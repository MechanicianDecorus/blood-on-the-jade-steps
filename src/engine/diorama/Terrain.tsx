/**
 * @module engine/diorama/Terrain
 * Terrain columns and stair ramps for one zone plan (docs/02 §3.1 steps 1–3).
 * Columns are grouped into one InstancedMesh per terrain kind (height is per
 * instance). Walls on the camera-facing edge of a roof group get their own
 * mesh per group so they can drop to a stub (the cutaway) while the player is
 * under that roof; `userData` carries the stub height and the wall top.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { TerrainKind } from '../../core/schema/world.ts';
import { roughnessMap, terrainNormalMap } from '../sprites/normals.ts';
import { texture } from '../three/textures.ts';
import { PLINTH_Y, type ColumnInstance, type DioramaPlan, type RampInstance } from './plan.ts';
import { TILE, terrainStrip } from './terrainArt.ts';
import { NO_CUT, columnGeometry, columnInstanceData, terrainMaterial } from './terrainMaterial.ts';

/** How much wall is left standing in the cutaway, above the floor under the roof. */
export const CUTAWAY_STUB = 0.35;

interface ColumnGroup {
  readonly key: string;
  readonly cols: readonly ColumnInstance[];
  readonly fadeRoof: string | null;
  /** Cutaway stub top (world y) for a roof group's front walls. */
  readonly cutY: number;
}

function groupColumns(plan: DioramaPlan): ColumnGroup[] {
  const groups = new Map<string, ColumnGroup & { cols: ColumnInstance[] }>();
  for (const c of plan.columns) {
    if (c.kind === 'void') continue;
    const fade = c.frontWall ? c.roof : null;
    const key = fade ? `${c.kind}@${fade}` : c.kind;
    const g = groups.get(key) ?? { key, cols: [], fadeRoof: fade, cutY: NO_CUT };
    g.cols.push(c);
    groups.set(key, g);
  }
  // The stub stands a little above the lowest floor under the roof.
  return [...groups.values()].map((g) => {
    if (!g.fadeRoof) return g;
    const floors = plan.columns.filter((c) => c.roof === g.fadeRoof && !c.frontWall && c.kind !== 'wall').map((c) => c.top);
    const floor = floors.length > 0 ? Math.min(...floors) : Math.min(...g.cols.map((c) => c.top)) - 1;
    return { ...g, cutY: floor + CUTAWAY_STUB };
  });
}

const m4 = new THREE.Matrix4();

/** Per-kind colour multipliers (an arena's jade paving); absent kinds keep their stone. */
export type TerrainTints = Readonly<Partial<Record<TerrainKind, string>>>;

function ColumnMesh({ group, geometry, tint }: { group: ColumnGroup; geometry: THREE.BufferGeometry; tint: string | undefined }) {
  const kind = group.cols[0]?.kind ?? 'flagstone';
  const cut = useMemo(() => ({ value: NO_CUT }), []);
  const material = useMemo(() => {
    const m = terrainMaterial({ kind, cut });
    if (tint) m.color.set(tint);
    return m;
  }, [kind, cut, tint]);
  const mesh = useMemo(() => {
    const geo = geometry.clone();
    const data = columnInstanceData(group.cols.length);
    group.cols.forEach((c, i) => data.setXYZ(i, c.variant, c.sides, c.top));
    geo.setAttribute('iData', data);
    const m = new THREE.InstancedMesh(geo, material, group.cols.length);
    group.cols.forEach((c, i) => {
      m4.makeScale(1, c.top - PLINTH_Y, 1).setPosition(c.x + 0.5, PLINTH_Y, c.z + 0.5);
      m.setMatrixAt(i, m4);
    });
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    m.userData['fadeRoof'] = group.fadeRoof;
    m.userData['cut'] = cut;
    m.userData['cutY'] = group.cutY;
    m.userData['wallTop'] = Math.max(...group.cols.map((c) => c.top));
    m.name = `terrain:${group.key}`;
    return m;
  }, [group, geometry, material, cut]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

const RAMP_YAW: Readonly<Record<RampInstance['toward'], number>> = { n: 0, w: Math.PI / 2, s: Math.PI, e: -Math.PI / 2 };

/** A unit wedge rising toward −z (north): slope quad (group 0) and two side triangles (group 1). */
function rampGeometry(): THREE.BufferGeometry {
  const h = 0.5;
  // Slope: low edge at z = +h (y 0), high edge at z = −h (y 1); uv v runs up the slope.
  const pos = [-h, 0, h, h, 0, h, h, 1, -h, -h, 0, h, h, 1, -h, -h, 1, -h];
  const uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  // Side triangles (east and west), uv in the face plane.
  pos.push(h, 0, h, h, 0, -h, h, 1, -h, -h, 0, -h, -h, 0, h, -h, 1, -h);
  uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.addGroup(0, 6, 0);
  g.addGroup(6, 6, 1);
  return g;
}

/** One tile of the stairs strip as its own texture (the ramp uses plain uvs). */
function stripTile(index: number) {
  const strip = terrainStrip('stairs');
  const data = new Uint8ClampedArray(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) {
    data.set(strip.data.subarray((y * strip.width + index * TILE) * 4, (y * strip.width + (index + 1) * TILE) * 4), y * TILE * 4);
  }
  return { width: TILE, height: TILE, data };
}

function Ramps({ ramps, tint }: { ramps: readonly RampInstance[]; tint: string | undefined }) {
  const mesh = useMemo(() => {
    const mat = (i: number) =>
      new THREE.MeshStandardMaterial({
        ...(tint ? { color: tint } : {}),
        map: texture(`ramp:${i}`, true, () => stripTile(i)),
        normalMap: texture(`ramp:${i}:n`, false, () => terrainNormalMap(stripTile(i))),
        roughnessMap: texture(`ramp:${i}:r`, false, () => roughnessMap(stripTile(i), 'matte')),
        roughness: 1,
        metalness: 0,
      });
    const m = new THREE.InstancedMesh(rampGeometry(), [mat(0), mat(3)], Math.max(1, ramps.length));
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    ramps.forEach((r, i) => {
      q.setFromAxisAngle(up, RAMP_YAW[r.toward]);
      m4.compose(new THREE.Vector3(r.x + 0.5, r.low, r.z + 0.5), q, new THREE.Vector3(1, r.high - r.low, 1));
      m.setMatrixAt(i, m4);
    });
    m.count = ramps.length;
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    m.name = 'terrain:ramps';
    return m;
  }, [ramps, tint]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  return ramps.length > 0 ? <primitive object={mesh} /> : null;
}

export function Terrain({ plan, tints }: { plan: DioramaPlan; tints?: TerrainTints }) {
  const geometry = useMemo(columnGeometry, []);
  const groups = useMemo(() => groupColumns(plan), [plan]);
  return (
    <group name="terrain">
      {groups.map((g) => (
        <ColumnMesh key={`${plan.zoneId}:${g.key}`} group={g} geometry={geometry} tint={tints?.[g.cols[0]?.kind ?? 'void']} />
      ))}
      <Ramps ramps={plan.ramps} tint={tints?.stairs} />
    </group>
  );
}

/** Test seam: how many instanced draws the terrain needs for a plan (kinds + faded walls + ramps). */
export function terrainDrawGroups(plan: DioramaPlan): number {
  return groupColumns(plan).length + (plan.ramps.length > 0 ? 2 : 0);
}

