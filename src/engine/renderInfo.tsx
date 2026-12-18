/**
 * @module engine/renderInfo
 * Per-frame draw statistics for the M2 budget (docs/02 §1: ≤150 draw calls,
 * ≤120k triangles) behind `window.__BOJS__.renderInfo()`. renderer.info is
 * switched to manual reset: cleared before anything renders (priority −1000)
 * and read after the post composer (priority 1000), so shadow maps, the scene
 * and every post-processing pass of one frame are all counted.
 *
 * `projectWorld` maps a world point to page (CSS) pixels with the live camera,
 * so browser probes can sample exact tiles (`__BOJS__.projectTile()`).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';

export interface RenderInfo {
  readonly calls: number;
  readonly triangles: number;
  readonly frames: number;
}

let last: RenderInfo = { calls: 0, triangles: 0, frames: 0 };
let view: { camera: THREE.Camera; canvas: HTMLCanvasElement } | null = null;

export function renderInfo(): RenderInfo {
  return last;
}

/** A world point in page pixels (null before the canvas exists or behind the camera). */
export function projectWorld(x: number, y: number, z: number): { x: number; y: number } | null {
  if (!view) return null;
  view.camera.updateMatrixWorld();
  const v = new THREE.Vector3(x, y, z).project(view.camera);
  if (v.z > 1) return null;
  const r = view.canvas.getBoundingClientRect();
  return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
}

export function RenderInfoProbe() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    view = { camera, canvas: gl.domElement };
    return () => {
      view = null;
    };
  }, [camera, gl]);
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);
  useFrame(() => gl.info.reset(), -1000);
  useFrame(() => {
    last = { calls: gl.info.render.calls, triangles: gl.info.render.triangles, frames: last.frames + 1 };
  }, 1000);
  return null;
}
