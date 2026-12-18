/**
 * @module engine/battle/probe
 * Browser-check hooks for the battle stage (docs/01 §4.3, docs/08 M3 gate),
 * behind `window.__BOJS__.fighters()` and the dev `hideFighters()`: each
 * fighter's sprite quad in page pixels, and a switch that takes fighters off
 * the stage (sprite, contact shadow and charge ring) so a probe can diff the
 * canvas with and without them. Presentation-only: it never reads or touches
 * the run.
 */
import * as THREE from 'three';
import type { CombatantId, Side } from '../../core/schema/index.ts';
import { projectWorld } from '../renderInfo.tsx';

export interface FighterBox {
  readonly id: CombatantId;
  readonly side: Side;
  readonly visible: boolean;
  /** The sprite quad's screen bounds in page pixels. */
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const fighters = new Map<CombatantId, { readonly side: Side; readonly mesh: THREE.Mesh }>();
let hidden: ReadonlySet<CombatantId> = new Set();
let redraw: (() => void) | null = null;

/** Called by each fighter while it is mounted; returns the unregister. */
export function registerFighter(id: CombatantId, side: Side, mesh: THREE.Mesh): () => void {
  fighters.set(id, { side, mesh });
  return () => {
    if (fighters.get(id)?.mesh === mesh) fighters.delete(id);
  };
}

/** The scene's frame request (on-demand rendering under `?freeze=1`). */
export function registerRedraw(fn: (() => void) | null): void {
  redraw = fn;
}

export function fighterHidden(id: CombatantId): boolean {
  return hidden.has(id);
}

/** Takes these fighters off the stage (an empty list brings them all back) and redraws. */
export function hideFighters(ids: readonly CombatantId[]): void {
  hidden = new Set(ids);
  redraw?.();
}

const CORNERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
] as const;

/** Every mounted fighter's quad in page pixels (empty outside a battle). */
export function fighterBoxes(): FighterBox[] {
  const v = new THREE.Vector3();
  const out: FighterBox[] = [];
  for (const [id, { side, mesh }] of fighters) {
    mesh.updateWorldMatrix(true, false);
    const pts = CORNERS.map(([x, y]) => {
      v.set(x, y, 0).applyMatrix4(mesh.matrixWorld);
      return projectWorld(v.x, v.y, v.z);
    });
    if (pts.some((p) => p === null)) continue;
    const xs = pts.map((p) => p?.x ?? 0);
    const ys = pts.map((p) => p?.y ?? 0);
    out.push({ id, side, visible: mesh.visible, left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) });
  }
  return out;
}
