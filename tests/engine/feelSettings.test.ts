/**
 * M8 gate (docs/08 M8): game feel under the player's settings. Reduced motion
 * halves the hit-stop (never to 0) and stills the camera, no-flashes holds the
 * backlash vignette to a glow and drops the bloom strobe, the Low preset drops
 * depth of field, grain and the LUT; the Breakthrough Flourish's burst, rings
 * and one-second time dilation; the setback overlay's thresholds and pulse.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { HIT_STOP_MS } from '../../src/engine/feel/clock';
import { createStageDirector, enqueueBeats, tickStage } from '../../src/engine/feel/director';
import {
  DILATION_SCALE,
  DILATION_SECONDS,
  FLOURISH_SECONDS,
  NO_FLOURISH,
  NO_SETBACK,
  RING_STARTS,
  flourishAt,
  setbackOverlay,
  setbackPulse,
} from '../../src/engine/feel/flourish';
import { scaled, setTimeScale, timeScale } from '../../src/engine/feel/stageFx';
import {
  DEFAULT_ENGINE_SETTINGS,
  NO_FLASH_VIGNETTE,
  QUALITY_PROFILES,
  REDUCED_HIT_STOP,
  currentFeelScales,
  engineSettings,
  feelScales,
  setEngineSettings,
} from '../../src/engine/settings';

const RM = { ...DEFAULT_ENGINE_SETTINGS, reducedMotion: true };
const NF = { ...DEFAULT_ENGINE_SETTINGS, noFlashes: true };

/** Real seconds a director's clock stays stopped after one hit-stop beat. */
function stopLength(scales: { hitStop: number; vignette: number }, ms: number): number {
  const d = createStageDirector();
  d.scales = scales;
  enqueueBeats(d, [{ at: 0, kind: 'hitstop', ms }], 0);
  tickStage(d, 0);
  return d.clock.stopLeft;
}

describe('feel scales', () => {
  afterEach(() => setEngineSettings(DEFAULT_ENGINE_SETTINGS));

  it('defaults play every effect at full strength', () => {
    expect(feelScales(DEFAULT_ENGINE_SETTINGS)).toEqual({
      hitStop: 1,
      shake: 1,
      flash: 1,
      vignette: 1,
      grain: true,
      particles: 1,
      pulse: true,
      dilation: true,
    });
  });

  it('reduced motion halves the hit-stop, never to 0, and stills shake, grain, pulse and dilation', () => {
    const s = feelScales({ ...RM, shake: 1 });
    expect(REDUCED_HIT_STOP).toBe(0.5);
    expect(s.hitStop).toBe(0.5);
    expect(s.hitStop).toBeGreaterThan(0);
    expect(s.shake).toBe(0);
    expect(s.grain).toBe(false);
    expect(s.pulse).toBe(false);
    expect(s.dilation).toBe(false);
    expect(s.particles).toBeGreaterThan(0);
    expect(s.particles).toBeLessThan(1);
    // Flashes are a separate choice.
    expect(s.flash).toBe(1);
  });

  it('the stage director honours the scale: a 140 ms counter stop holds 70 ms, never 0', () => {
    expect(stopLength({ hitStop: 1, vignette: 1 }, HIT_STOP_MS.counter)).toBeCloseTo(0.14, 9);
    expect(stopLength({ hitStop: feelScales(RM).hitStop, vignette: 1 }, HIT_STOP_MS.counter)).toBeCloseTo(0.07, 9);
    expect(stopLength({ hitStop: feelScales(RM).hitStop, vignette: 1 }, HIT_STOP_MS.hit)).toBeCloseTo(0.045, 9);
    // Even a mistaken 0 scale keeps a sliver of the stop.
    expect(stopLength({ hitStop: 0, vignette: 1 }, HIT_STOP_MS.counter)).toBeGreaterThan(0);
  });

  it('no-flashes drops the strobe and holds the backlash vignette to a dim glow', () => {
    const s = feelScales(NF);
    expect(s.flash).toBe(0);
    expect(s.vignette).toBe(NO_FLASH_VIGNETTE);
    expect(s.pulse).toBe(false);
    expect(s.hitStop).toBe(1);
    expect(s.shake).toBe(1);
    const d = createStageDirector();
    d.scales = { hitStop: s.hitStop, vignette: s.vignette };
    enqueueBeats(d, [{ at: 0, kind: 'vignette', amount: 0.85 }], 0);
    tickStage(d, 0);
    expect(d.vignette).toBeCloseTo(0.85 * NO_FLASH_VIGNETTE, 9);
  });

  it('the shake slider scales camera shake and is clamped to 0–1', () => {
    expect(feelScales({ ...DEFAULT_ENGINE_SETTINGS, shake: 0.4 }).shake).toBeCloseTo(0.4, 9);
    expect(feelScales({ ...DEFAULT_ENGINE_SETTINGS, shake: 3 }).shake).toBe(1);
    expect(feelScales({ ...DEFAULT_ENGINE_SETTINGS, shake: -1 }).shake).toBe(0);
  });

  it('the Low preset drops depth of field, film grain and the LUT, with a 1024² shadow map at dpr 1', () => {
    expect(QUALITY_PROFILES.low).toMatchObject({ dpr: 1, shadowMapSize: 1024, depthOfField: false, filmGrain: false, lut: false });
    expect(QUALITY_PROFILES.medium).toMatchObject({ depthOfField: false, filmGrain: true, lut: true });
    expect(QUALITY_PROFILES.high).toMatchObject({ dpr: 2, shadowMapSize: 2048, depthOfField: true, filmGrain: true, lut: true });
    expect(feelScales({ ...DEFAULT_ENGINE_SETTINGS, quality: 'low' }).grain).toBe(false);
  });

  it('the live store recomputes the scales only when a setting changes', () => {
    const before = currentFeelScales();
    setEngineSettings({ ...DEFAULT_ENGINE_SETTINGS });
    expect(currentFeelScales()).toBe(before);
    setEngineSettings(RM);
    expect(engineSettings()).toEqual(RM);
    expect(currentFeelScales().hitStop).toBe(0.5);
  });
});

describe('the Breakthrough Flourish', () => {
  afterEach(() => setTimeScale(1));

  it('bursts, opens three rings in turn, and slows the world for one second', () => {
    expect(flourishAt(null)).toBe(NO_FLOURISH);
    expect(flourishAt(FLOURISH_SECONDS)).toBe(NO_FLOURISH);
    const peak = flourishAt(0.12);
    expect(peak.burst).toBeCloseTo(1, 6);
    expect(peak.timeScale).toBe(DILATION_SCALE);
    expect(flourishAt(DILATION_SECONDS - 0.01).timeScale).toBe(DILATION_SCALE);
    expect(flourishAt(DILATION_SECONDS + 0.15).timeScale).toBeGreaterThan(DILATION_SCALE);
    expect(flourishAt(DILATION_SECONDS + 0.4).timeScale).toBe(1);
    expect(flourishAt(1.5).burst).toBe(0);
    // The rings open one after another and grow outward.
    const t = 0.3;
    const f = flourishAt(t);
    expect(f.rings).toHaveLength(RING_STARTS.length);
    expect(f.rings[0]!.progress).toBeGreaterThan(f.rings[1]!.progress);
    expect(f.rings[2]!.alpha).toBe(0);
    expect(flourishAt(0.6).rings[0]!.progress).toBeGreaterThan(f.rings[0]!.progress);
    expect(flourishAt(FLOURISH_SECONDS - 0.01).rings.every((r) => r.alpha === 0)).toBe(true);
  });

  it('no-flashes keeps the burst a soft glow; reduced motion keeps time at full speed', () => {
    expect(flourishAt(0.12, { flash: 0, dilation: true }).burst).toBeCloseTo(0.25, 6);
    const still = flourishAt(0.5, { flash: 1, dilation: false });
    expect(still.timeScale).toBe(1);
    expect(still.rings[0]!.alpha).toBeGreaterThan(0);
  });

  it('the engine time scale dilates frame deltas and is clamped', () => {
    setTimeScale(DILATION_SCALE);
    expect(scaled(0.1)).toBeCloseTo(0.03, 9);
    setTimeScale(5);
    expect(timeScale()).toBe(1);
    setTimeScale(-1);
    expect(scaled(0.1)).toBe(0);
  });
});

describe('the setback overlay', () => {
  it('appears from Qi Deviation 2 or Heart Demon 3, and grows with each', () => {
    expect(setbackOverlay(0, 0)).toBe(NO_SETBACK);
    expect(setbackOverlay(1, 2)).toBe(NO_SETBACK);
    const qd2 = setbackOverlay(2, 0);
    const hd3 = setbackOverlay(0, 3);
    expect(qd2.split).toBeGreaterThan(0);
    expect(hd3.veins).toBeGreaterThan(0);
    // Qi Deviation leads with the chromatic split, the Heart Demon with ink veins.
    expect(qd2.split).toBeGreaterThan(hd3.split);
    expect(hd3.veins).toBeGreaterThan(qd2.veins);
    const worst = setbackOverlay(3, 5);
    expect(worst.split).toBeGreaterThan(qd2.split);
    expect(worst.veins).toBeGreaterThan(hd3.veins);
    expect(worst.split).toBeLessThanOrEqual(1);
    expect(worst.veins).toBeLessThanOrEqual(1);
    expect(worst.bpm).toBeGreaterThan(qd2.bpm);
  });

  it('pulses with the heartbeat between 0.7 and 1, or holds steady when pulsing is off', () => {
    const bpm = setbackOverlay(3, 0).bpm;
    const samples = Array.from({ length: 200 }, (_, i) => setbackPulse(i / 100, bpm, true));
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0.7);
    expect(Math.max(...samples)).toBeLessThanOrEqual(1);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(0.2);
    for (let i = 0; i < 50; i++) expect(setbackPulse(i / 10, bpm, false)).toBe(1);
  });
});
