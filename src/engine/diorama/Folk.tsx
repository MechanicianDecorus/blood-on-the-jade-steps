/**
 * @module engine/diorama/Folk
 * The living sect in the diorama (docs/02 §7, docs/03 §6): the NPCs and rivals
 * the UI says are present this slot, standing at their scheduled tiles, and
 * the suspicion shimmer over whatever the disciple perceives as `suspicious`
 * (a site, an item on a stall, a person). Both come from perceived state; the
 * scene only shows them. Folk share the page atlas, so the whole crowd is one
 * shadow-casting instanced draw and the glints one more.
 *
 * Folk turn to face the disciple: the default front view looks screen-left,
 * mirrored when the disciple stands to their screen-right.
 */
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { SpriteId, TilePos } from '../../core/schema/primitives.ts';
import type { ZoneDef } from '../../core/schema/world.ts';
import { pixelArt } from '../assets/manifest.ts';
import { buildMesh, spriteAtlas, spriteMatrix, type Placement, type SpriteUniforms } from './Billboards.tsx';
import { standPoint } from './plan.ts';

/** One NPC standing in the zone, as the UI perceives it. */
export interface FolkSpec {
  readonly id: string;
  readonly name: string;
  readonly sprite: SpriteId;
  readonly tile: TilePos;
  /** `ScheduleEntry.doing`, shown on hover. */
  readonly doing: string;
  /** Something worth overhearing is being said here. */
  readonly eavesdrop: boolean;
}

const SHIMMER_SPRITE = 'sprite.fx_shimmer';

/** Screen-x of a world point under the fixed camera yaw (45°: right = (1, 0, −1)/√2). */
const screenX = (x: number, z: number): number => x - z;

export interface FolkProps {
  readonly zone: ZoneDef;
  readonly folk: readonly FolkSpec[];
  /** Subjects shimmering as perceived-suspicious: NPC ids or interactable ids. */
  readonly shimmer: readonly string[];
  readonly player: TilePos | null;
  readonly uniforms: SpriteUniforms;
  readonly glow: number;
}

interface FolkLayers {
  readonly crowd: THREE.InstancedMesh;
  readonly people: readonly Placement[];
  readonly glints: THREE.InstancedMesh;
}

function buildFolk(zone: ZoneDef, folk: readonly FolkSpec[], shimmer: readonly string[], uniforms: SpriteUniforms): FolkLayers {
  const { atlas } = spriteAtlas();
  const people: Placement[] = [];
  for (const f of folk) {
    const entry = atlas.entries.get(f.sprite);
    if (!entry || !pixelArt(f.sprite)) continue;
    const [x, y, z] = standPoint(zone, f.tile);
    people.push({ entry, x, y, z, scale: 1, flip: false });
  }
  const glints: Placement[] = [];
  const glint = atlas.entries.get(SHIMMER_SPRITE);
  if (glint) {
    const want = new Set(shimmer);
    const at: TilePos[] = [
      ...folk.filter((f) => want.has(f.id)).map((f) => f.tile),
      ...zone.interactables.filter((o) => want.has(o.id)).map((o) => o.at),
    ];
    for (const tile of at) {
      const [x, y, z] = standPoint(zone, tile);
      glints.push({ entry: glint, x, y: y + 0.05, z: z + 0.02, scale: 1.1, flip: false });
    }
  }
  return {
    crowd: buildMesh(people, false, true, uniforms, 'folk:crowd'),
    people,
    glints: buildMesh(glints, false, false, uniforms, 'folk:shimmer'),
  };
}

export function Folk({ zone, folk, shimmer, player, uniforms, glow }: FolkProps) {
  const layers = useMemo(() => buildFolk(zone, folk, shimmer, uniforms), [zone, folk, shimmer, uniforms]);
  useEffect(
    () => () => {
      layers.crowd.geometry.dispose();
      layers.glints.geometry.dispose();
    },
    [layers],
  );
  useEffect(() => {
    (layers.crowd.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.55 + 1.9 * glow;
    (layers.glints.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 + 1.2 * glow;
  }, [layers, glow]);
  // Turn toward the disciple whenever it moves.
  const px = player ? standPoint(zone, player) : null;
  const pScreen = px ? screenX(px[0], px[2]) : null;
  useEffect(() => {
    layers.people.forEach((p, i) => {
      const flip = pScreen !== null && pScreen > screenX(p.x, p.z) + 0.25;
      layers.crowd.setMatrixAt(i, spriteMatrix({ ...p, flip }, false));
    });
    layers.crowd.instanceMatrix.needsUpdate = true;
  }, [layers, pScreen]);
  return (
    <group name="folk">
      {layers.crowd.count > 0 && <primitive object={layers.crowd} />}
      {layers.glints.count > 0 && <primitive object={layers.glints} />}
    </group>
  );
}
