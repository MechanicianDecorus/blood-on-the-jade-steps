/**
 * @module engine/PostFX
 * The diorama post stack (docs/02 §5): tilt-shift → bloom → hue/saturation +
 * brightness/contrast grade → AgX tone mapping → vignette → film grain (off
 * under `freeze=1`). Per-slot values and lightning flashes are written to the
 * effects' uniforms every frame through refs, so a slot change never rebuilds
 * the merged effect shader. Battles pass a `lens`: depth of field replaces the
 * tilt-shift, and the camera rig pulls its focus between shots (docs/02 §4).
 */
import { useFrame } from '@react-three/fiber';
import {
  Bloom,
  BrightnessContrast,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  Noise,
  TiltShift2,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import {
  BlendFunction,
  ToneMappingMode,
  type BloomEffect,
  type BrightnessContrastEffect,
  type DepthOfFieldEffect,
  type HueSaturationEffect,
} from 'postprocessing';
import { useRef } from 'react';
import type { ResolvedLighting } from './assets/lighting.ts';

export interface PostFXProps {
  readonly lighting: ResolvedLighting | null;
  readonly frozen: boolean;
  /** Lightning flash 0–1, written by the weather. */
  readonly flash: { value: number };
  /** Battle lens, written by the camera rig every frame (world-unit focus distance). */
  readonly lens?: { focusDistance: number; focusRange: number; bokehScale: number };
}

export function PostFX({ lighting, frozen, flash, lens }: PostFXProps) {
  const bloom = useRef<BloomEffect>(null);
  const hue = useRef<HueSaturationEffect>(null);
  const bc = useRef<BrightnessContrastEffect>(null);
  const dof = useRef<DepthOfFieldEffect>(null);
  useFrame(() => {
    if (dof.current && lens) {
      dof.current.cocMaterial.focusDistance = lens.focusDistance;
      dof.current.cocMaterial.focusRange = lens.focusRange;
      dof.current.bokehScale = lens.bokehScale;
    }
    if (!lighting) return;
    const g = lighting.preset.grade;
    if (bloom.current) {
      bloom.current.intensity = lighting.preset.bloom.intensity;
      bloom.current.luminanceMaterial.threshold = lighting.bloomThreshold;
    }
    if (hue.current) {
      hue.current.hue = g.hue;
      hue.current.saturation = lighting.saturation;
    }
    if (bc.current) {
      bc.current.brightness = flash.value * 0.35;
      bc.current.contrast = g.contrast;
    }
  });
  return (
    <EffectComposer multisampling={0}>
      {lens ? (
        <DepthOfField ref={dof} focusDistance={lens.focusDistance} focusRange={lens.focusRange} bokehScale={lens.bokehScale} resolutionScale={0.5} />
      ) : (
        <TiltShift2 blur={0.22} taper={0.6} start={[0, 0.52]} end={[1, 0.52]} samples={8} />
      )}
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={0.75} intensity={0.8} levels={5} />
      <HueSaturation ref={hue} />
      <BrightnessContrast ref={bc} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.3} darkness={0.45} />
      {!frozen ? <Noise opacity={0.04} blendFunction={BlendFunction.OVERLAY} /> : <></>}
    </EffectComposer>
  );
}
