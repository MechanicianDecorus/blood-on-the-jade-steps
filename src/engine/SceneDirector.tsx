/**
 * @module engine/SceneDirector
 * The one R3F canvas (docs/02 §1, docs/01 §3): owns the renderer settings
 * (PCF "percentage" shadows, flat output with tone mapping in the post stack),
 * the render-info probe behind `__BOJS__.renderInfo()`, and the overlay the
 * ink labels and battle banners live in. Two scene kinds share it: the
 * explorable diorama (the title screen is the same diorama with no player)
 * and, since M3, the battle stage. A battle fades in through a 400 ms ink wash
 * (200 ms to black ink, swap, 200 ms back); the diorama is hidden, not
 * unmounted, so the zone is still there when the fight ends. Under `freeze=1`
 * the canvas renders on demand at a fixed pixel ratio and the swap is instant,
 * so a frame is a function of state. Since M8 the quality preset caps the
 * pixel ratio (Low: 1) and a frozen frame redraws when the settings or the
 * setback overlay change.
 */
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { BattleScene, type BattleSceneProps } from './battle/BattleScene.tsx';
import { DioramaScene, type DioramaSceneProps } from './DioramaScene.tsx';
import { useStageFx } from './feel/stageFx.ts';
import { RenderInfoProbe } from './renderInfo.tsx';
import { QUALITY_PROFILES, useEngineSettings, type QualityLevel } from './settings.ts';

/** The battle part of the stage: everything BattleScene needs but the shared rig. */
export type BattleStage = Pick<BattleSceneProps, 'battle' | 'arena' | 'batch' | 'shot'>;

export interface SceneDirectorProps extends Omit<DioramaSceneProps, 'labelRoot' | 'hidden'> {
  /** Non-null while a battle has the stage. */
  readonly battle?: BattleStage | null;
  /** Called once the WebGL context and the first scene graph exist. */
  readonly onReady?: () => void;
}

/** Half of the ink-wash crossfade (docs/08 M3: 400 ms in all). */
export const INK_WASH_HALF_MS = 200;

const OVERLAY_STYLE = { position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' } as const;
const WASH_STYLE = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  background:
    'radial-gradient(ellipse at 50% 55%, rgba(22,20,27,0.94) 0%, rgba(14,13,18,0.98) 55%, #0b0a0e 100%), repeating-linear-gradient(100deg, rgba(255,255,255,0.025) 0 3px, rgba(0,0,0,0) 3px 9px)',
  transition: `opacity ${INK_WASH_HALF_MS}ms ease-in-out`,
} as const;

/** On-demand rendering: draw again whenever what the scene shows changes. */
function Invalidator({ stamp }: { stamp: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate(2);
  }, [stamp, invalidate]);
  return null;
}

function pixelRatio(frozen: boolean, quality: QualityLevel): number | [number, number] {
  const cap = QUALITY_PROFILES[quality].dpr;
  if (!frozen) return [1, cap];
  return Math.min(cap, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
}

/**
 * Which scene is on stage, lagging the request by half the wash so the swap
 * happens under full ink. Keeps the last battle during the wash out.
 */
function useStageSwap(battle: BattleStage | null, frozen: boolean): { shown: BattleStage | null; wash: boolean } {
  const [shown, setShown] = useState<BattleStage | null>(frozen ? battle : null);
  const [wash, setWash] = useState(false);
  const want = battle !== null;
  const latest = useRef(battle);
  latest.current = battle;
  useEffect(() => {
    if (frozen) {
      setShown(latest.current);
      setWash(false);
      return;
    }
    if (want === (shown !== null)) return;
    setWash(true);
    const swap = setTimeout(() => {
      setShown(latest.current);
      setWash(false);
    }, INK_WASH_HALF_MS);
    return () => clearTimeout(swap);
  }, [want, frozen]); // eslint-disable-line react-hooks/exhaustive-deps
  // While on stage, follow the battle as it changes.
  const current = shown !== null && battle !== null ? battle : shown;
  return { shown: current, wash };
}

export function SceneDirector({ onReady, battle = null, ...scene }: SceneDirectorProps) {
  const [labelRoot, setLabelRoot] = useState<HTMLDivElement | null>(null);
  const { zone, location, slot, weather, moon, pose, frozen } = scene;
  const { shown, wash } = useStageSwap(battle, frozen);
  const settings = useEngineSettings();
  const fx = useStageFx();
  const b = shown?.battle;
  const stamp = [
    zone.id,
    location?.tile.x,
    location?.tile.y,
    location?.facing,
    slot,
    weather,
    moon,
    pose,
    (scene.folk ?? []).map((f) => `${f.id}@${f.tile.x},${f.tile.y}`).join(','),
    (scene.shimmer ?? []).join(','),
    (scene.moonPool ?? []).map((t) => `${t.x},${t.y}`).join(','),
    b ? `${b.encounter}:${b.turn}:${b.phase}:${b.active}:${b.clock}:${shown?.shot}` : 'explore',
    `${settings.quality}:${settings.reducedMotion}:${settings.noFlashes}:${fx.qiDeviation}:${fx.heartDemon}`,
  ].join('|');
  return (
    <div style={{ position: 'absolute', inset: 0 }} data-testid="diorama" data-stage={shown ? 'battle' : 'diorama'}>
      <Canvas
        shadows="percentage"
        flat
        dpr={pixelRatio(frozen, settings.quality)}
        frameloop={frozen ? 'demand' : 'always'}
        gl={{ antialias: false, preserveDrawingBuffer: frozen, powerPreference: 'high-performance' }}
        camera={{ fov: 22, near: 0.5, far: 140, position: [20, 14, 20] }}
        onCreated={() => onReady?.()}
      >
        <RenderInfoProbe />
        <DioramaScene {...scene} labelRoot={labelRoot} hidden={shown !== null} />
        {shown ? (
          <BattleScene
            key={shown.battle.encounter}
            battle={shown.battle}
            arena={shown.arena}
            batch={shown.batch}
            shot={shown.shot}
            slot={slot}
            weather={weather}
            moon={moon}
            frozen={frozen}
            overlayRoot={labelRoot}
          />
        ) : null}
        {frozen ? <Invalidator stamp={stamp} /> : null}
      </Canvas>
      <div ref={setLabelRoot} style={OVERLAY_STYLE} data-testid="labels" />
      <div style={{ ...WASH_STYLE, opacity: wash ? 1 : 0 }} data-testid="ink-wash" data-active={wash ? '1' : '0'} />
    </div>
  );
}
