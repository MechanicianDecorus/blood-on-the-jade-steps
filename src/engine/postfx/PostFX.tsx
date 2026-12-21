/**
 * @module engine/postfx/PostFX
 * The post stack (docs/02 §5): tilt-shift (diorama) or depth of field
 * (battle) → bloom → hue/saturation + brightness/contrast grade → AgX tone
 * mapping → the 16³ LUT (M8) → vignette → film grain → the feel overlay (M8:
 * setback split and ink veins, the Breakthrough Flourish).
 *
 * Per-slot values, lightning flashes and the overlay are written to the
 * effects' uniforms every frame through refs, so a slot change never rebuilds
 * the merged shaders; the LUT's one texture is regraded in place, lerping
 * between moods with the 600 ms slot light. The LUT sits after tone mapping
 * (a deviation from the docs/02 §5 order: it grades display values in 0–1,
 * where pre-tone-mapping HDR would clip). Quality presets drop depth of field,
 * grain and the LUT (engine/settings.ts); reduced motion drops the grain.
 * The overlay runs in an EffectPass of its own (it reads neighbouring pixels
 * of the finished, graded frame), switched off while it has nothing to draw,
 * so an ordinary frame pays for no extra full-screen pass.
 * Battles pass a `lens`: the camera rig pulls its focus between shots.
 */
import { useFrame, useThree } from '@react-three/fiber';
import {
  Bloom,
  BrightnessContrast,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  LUT,
  Noise,
  TiltShift2,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import {
  BlendFunction,
  EffectPass,
  type EffectComposer as EffectComposerImpl,
  LookupTexture,
  ToneMappingMode,
  type BloomEffect,
  type BrightnessContrastEffect,
  type DepthOfFieldEffect,
  type HueSaturationEffect,
} from 'postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import { UnsignedByteType } from 'three';
import type { TimeSlot } from '../../core/schema/primitives.ts';
import type { ResolvedLighting } from '../assets/lighting.ts';
import { flourishAt, setbackOverlay, setbackPulse } from '../feel/flourish.ts';
import { setTimeScale, stageFx } from '../feel/stageFx.ts';
import { currentFeelScales, QUALITY_PROFILES, useEngineSettings } from '../settings.ts';
import { FeelOverlayEffect } from './FeelOverlay.ts';
import { generateLut, LUT_SIZE, lutMood, mixGrades, sameGrade, type LutGrade } from './lut.ts';

export interface PostFXProps {
  readonly lighting: ResolvedLighting | null;
  readonly frozen: boolean;
  /** Lightning flash 0–1, written by the weather. */
  readonly flash: { value: number };
  /** Battle lens, written by the camera rig every frame (world-unit focus distance). */
  readonly lens?: { focusDistance: number; focusRange: number; bokehScale: number };
  /** The zone or arena id whose mood the LUT grades, and the slot that bends it. */
  readonly place: string;
  readonly slot: TimeSlot;
}

/** Whether the feel overlay has anything to draw this frame. */
function overlayActive(v: { split: number; veins: number; burst: number; rings: readonly { alpha: number }[] }): boolean {
  return v.split + v.veins + v.burst + v.rings.reduce((sum, r) => sum + r.alpha, 0) > 0.0001;
}

/**
 * Enables the overlay's pass only while it draws; the pass before it then
 * renders to the screen itself. Checked every frame, because the composer
 * rebuilds its other passes when the stack's children change (the setter
 * only recompiles on an actual change, once per variant).
 */
function syncOverlayPass(composer: EffectComposerImpl, pass: EffectPass, active: boolean): void {
  const i = composer.passes.indexOf(pass);
  const before = i > 0 ? composer.passes[i - 1] : undefined;
  if (!before) return;
  pass.enabled = active;
  before.renderToScreen = !active;
}

/** Seconds to lerp from one LUT mood to the next (the slot light's 600 ms). */
const GRADE_SECONDS = 0.6;

function useGradedLut(place: string, slot: TimeSlot, frozen: boolean) {
  const target = useMemo(() => lutMood(place, slot), [place, slot]);
  const state = useRef<{ from: LutGrade; to: LutGrade; shown: LutGrade; t: number }>({ from: target, to: target, shown: target, t: 1 });
  const texture = useMemo(() => {
    const tex = new LookupTexture(generateLut(target), LUT_SIZE);
    tex.type = UnsignedByteType;
    tex.needsUpdate = true;
    return tex;
    // The one texture lives as long as the stack; moods are written into it.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    const s = state.current;
    s.from = s.shown;
    s.to = target;
    s.t = frozen ? 1 : 0;
  }, [target, frozen]);
  const step = (delta: number) => {
    const s = state.current;
    if (s.t >= 1 && sameGrade(s.shown, s.to)) return;
    s.t = Math.min(1, s.t + delta / GRADE_SECONDS);
    const k = s.t * s.t * (3 - 2 * s.t);
    s.shown = s.t >= 1 ? s.to : mixGrades(s.from, s.to, k);
    generateLut(s.shown, LUT_SIZE, texture.image.data as Uint8Array);
    texture.needsUpdate = true;
  };
  return { texture, step };
}

export function PostFX({ lighting, frozen, flash, lens, place, slot }: PostFXProps) {
  const settings = useEngineSettings();
  const profile = QUALITY_PROFILES[settings.quality];
  const bloom = useRef<BloomEffect>(null);
  const hue = useRef<HueSaturationEffect>(null);
  const bc = useRef<BrightnessContrastEffect>(null);
  const dof = useRef<DepthOfFieldEffect>(null);
  // The overlay samples its input at offset UVs, so it needs a pass of its own: merged
  // into the grade's pass, its `inputBuffer` would be the ungraded HDR frame.
  const camera = useThree((s) => s.camera);
  const overlay = useMemo(() => new FeelOverlayEffect(), []);
  const overlayPass = useMemo(() => new EffectPass(camera, overlay), [camera, overlay]);
  useEffect(() => () => overlayPass.dispose(), [overlayPass]);
  const composer = useRef<EffectComposerImpl>(null);
  // A scene that unmounts mid-flourish must not leave the world slowed.
  useEffect(() => () => setTimeScale(1), []);
  const lut = useGradedLut(place, slot, frozen);
  const clock = useRef({ time: 0, flourishSeen: stageFx().flourishes, flourishAt: null as number | null });

  useFrame((_, delta) => {
    const c = clock.current;
    const real = frozen ? 0 : Math.min(0.1, delta);
    c.time += real;
    const scales = currentFeelScales();
    lut.step(frozen ? 1 : real);
    // The feel overlay: setback split and veins, and a requested flourish.
    const fx = stageFx();
    if (fx.flourishes !== c.flourishSeen) {
      c.flourishSeen = fx.flourishes;
      c.flourishAt = c.time;
    }
    const f = flourishAt(c.flourishAt === null ? null : c.time - c.flourishAt, { flash: scales.flash, dilation: scales.dilation });
    if (c.flourishAt !== null && f.timeScale === 1 && f.burst === 0 && f.rings.every((r) => r.alpha === 0)) c.flourishAt = null;
    setTimeScale(f.timeScale);
    const sb = setbackOverlay(fx.qiDeviation, fx.heartDemon);
    const pulse = setbackPulse(frozen ? 0.5 : c.time, sb.bpm, scales.pulse && !frozen);
    const drawn = { split: sb.split * pulse, veins: sb.veins * (0.85 + 0.15 * pulse), burst: f.burst, rings: f.rings };
    overlay.set(drawn);
    if (composer.current) syncOverlayPass(composer.current, overlayPass, overlayActive(drawn));

    if (dof.current && lens) {
      dof.current.cocMaterial.focusDistance = lens.focusDistance;
      dof.current.cocMaterial.focusRange = lens.focusRange;
      dof.current.bokehScale = lens.bokehScale;
    }
    if (!lighting) return;
    const g = lighting.preset.grade;
    if (bloom.current) {
      bloom.current.intensity = lighting.preset.bloom.intensity + f.burst * 1.2;
      bloom.current.luminanceMaterial.threshold = lighting.bloomThreshold;
    }
    if (hue.current) {
      hue.current.hue = g.hue;
      hue.current.saturation = lighting.saturation;
    }
    if (bc.current) {
      bc.current.brightness = flash.value * 0.35 * scales.flash;
      bc.current.contrast = g.contrast;
    }
  });

  const grain = !frozen && profile.filmGrain && !settings.reducedMotion;
  return (
    <EffectComposer ref={composer} multisampling={0}>
      {lens ? (
        profile.depthOfField ? (
          <DepthOfField ref={dof} focusDistance={lens.focusDistance} focusRange={lens.focusRange} bokehScale={lens.bokehScale} resolutionScale={0.5} />
        ) : (
          <></>
        )
      ) : (
        <TiltShift2 blur={0.22} taper={0.6} start={[0, 0.52]} end={[1, 0.52]} samples={profile.tiltShiftSamples} />
      )}
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={0.75} intensity={0.8} levels={5} />
      <HueSaturation ref={hue} />
      <BrightnessContrast ref={bc} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      {profile.lut ? <LUT lut={lut.texture} /> : <></>}
      <Vignette offset={0.3} darkness={0.45} />
      {grain ? <Noise opacity={0.04} blendFunction={BlendFunction.OVERLAY} /> : <></>}
      <primitive object={overlayPass} />
    </EffectComposer>
  );
}

