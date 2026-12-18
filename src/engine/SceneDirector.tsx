/**
 * @module engine/SceneDirector
 * The one R3F canvas (docs/02 §1, docs/01 §3): owns the renderer settings
 * (PCF "percentage" shadows, flat output with tone mapping in the post stack),
 * the render-info probe behind `__BOJS__.renderInfo()`, and the overlay the
 * ink labels live in. M2 has a single scene kind, the explorable diorama; the
 * title screen is the same diorama with no player. Under `freeze=1` the canvas
 * renders on demand at a fixed pixel ratio, so a frame is a function of state.
 */
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { DioramaScene, type DioramaSceneProps } from './DioramaScene.tsx';
import { RenderInfoProbe } from './renderInfo.tsx';

export interface SceneDirectorProps extends Omit<DioramaSceneProps, 'labelRoot'> {
  /** Called once the WebGL context and the first scene graph exist. */
  readonly onReady?: () => void;
}

const OVERLAY_STYLE = { position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' } as const;

/** On-demand rendering: draw again whenever what the scene shows changes. */
function Invalidator({ stamp }: { stamp: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate(2);
  }, [stamp, invalidate]);
  return null;
}

function pixelRatio(frozen: boolean): number | [number, number] {
  if (!frozen) return [1, 2];
  return Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
}

export function SceneDirector({ onReady, ...scene }: SceneDirectorProps) {
  const [labelRoot, setLabelRoot] = useState<HTMLDivElement | null>(null);
  const { zone, location, slot, weather, moon, pose, frozen } = scene;
  const stamp = [zone.id, location?.tile.x, location?.tile.y, location?.facing, slot, weather, moon, pose].join('|');
  return (
    <div style={{ position: 'absolute', inset: 0 }} data-testid="diorama">
      <Canvas
        shadows="percentage"
        flat
        dpr={pixelRatio(frozen)}
        frameloop={frozen ? 'demand' : 'always'}
        gl={{ antialias: false, preserveDrawingBuffer: frozen, powerPreference: 'high-performance' }}
        camera={{ fov: 22, near: 0.5, far: 140, position: [20, 14, 20] }}
        onCreated={() => onReady?.()}
      >
        <RenderInfoProbe />
        <DioramaScene {...scene} labelRoot={labelRoot} />
        {frozen ? <Invalidator stamp={stamp} /> : null}
      </Canvas>
      <div ref={setLabelRoot} style={OVERLAY_STYLE} data-testid="labels" />
    </div>
  );
}
