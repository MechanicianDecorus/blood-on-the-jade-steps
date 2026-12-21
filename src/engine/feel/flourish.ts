/**
 * @module engine/feel/flourish
 * Two screen-wide feel cues as pure functions of time and state (docs/02 §5
 * row 9, §11; docs/08 M8), drawn by the post stack's overlay
 * (`postfx/FeelOverlay.ts`):
 *
 * - The Breakthrough Flourish: a radial bloom burst, three screen-space Qi
 *   rings opening outward, and one second of engine time dilation (the world
 *   slows while the bells ring, `audio` plays the cluster).
 * - The setback overlay: a chromatic split at the screen's edges and faint
 *   ink veins creeping in from them, from Qi Deviation 2 or Heart Demon 3,
 *   pulsing with the heartbeat unless motion or flashes are reduced.
 */

export const FLOURISH_SECONDS = 2.2;
/** Seconds the world runs slow, and how slow. */
export const DILATION_SECONDS = 1;
export const DILATION_SCALE = 0.3;
/** Start offsets (s) and life (s) of the Qi rings. */
export const RING_STARTS = [0, 0.22, 0.44] as const;
export const RING_SECONDS = 1.3;

export interface FlourishFrame {
  /** Radial bloom burst 0–1. */
  readonly burst: number;
  /** Each ring's progress 0–1 (radius) and alpha 0–1. */
  readonly rings: readonly { readonly progress: number; readonly alpha: number }[];
  /** Engine time scale (1 = normal). */
  readonly timeScale: number;
}

export const NO_FLOURISH: FlourishFrame = { burst: 0, rings: RING_STARTS.map(() => ({ progress: 0, alpha: 0 })), timeScale: 1 };

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** The flourish `t` seconds after it began (null or past its end: nothing). */
export function flourishAt(t: number | null, opts: { readonly flash: number; readonly dilation: boolean } = { flash: 1, dilation: true }): FlourishFrame {
  if (t === null || t < 0 || t >= FLOURISH_SECONDS) return NO_FLOURISH;
  // The burst blooms in 120 ms and fades over a second; under no-flashes it stays a soft glow.
  const burst = (t < 0.12 ? smooth(t / 0.12) : Math.max(0, 1 - (t - 0.12) / 1.0) ** 2) * (opts.flash > 0 ? 1 : 0.25);
  const rings = RING_STARTS.map((start) => {
    const p = (t - start) / RING_SECONDS;
    if (p <= 0 || p >= 1) return { progress: Math.max(0, Math.min(1, p)), alpha: 0 };
    return { progress: 1 - (1 - p) ** 2, alpha: smooth(p / 0.15) * (1 - p) };
  });
  let timeScale = 1;
  if (opts.dilation) {
    if (t < DILATION_SECONDS) timeScale = DILATION_SCALE;
    else if (t < DILATION_SECONDS + 0.3) timeScale = DILATION_SCALE + (1 - DILATION_SCALE) * smooth((t - DILATION_SECONDS) / 0.3);
  }
  return { burst, rings, timeScale };
}

export interface SetbackOverlay {
  /** Chromatic split at the edges 0–1. */
  readonly split: number;
  /** Ink veins 0–1. */
  readonly veins: number;
  /** The heartbeat the overlay pulses with (bpm). */
  readonly bpm: number;
}

export const NO_SETBACK: SetbackOverlay = { split: 0, veins: 0, bpm: 60 };

/** The overlay for the disciple's perceived afflictions: on from Qi Deviation 2 or Heart Demon 3. */
export function setbackOverlay(qiDeviation: number, heartDemon: number): SetbackOverlay {
  if (qiDeviation < 2 && heartDemon < 3) return NO_SETBACK;
  const qd = Math.max(0, Math.min(1, (qiDeviation - 1) / 2));
  const hd = Math.max(0, Math.min(1, (heartDemon - 2) / 3));
  return {
    split: Math.round((0.35 + 0.65 * Math.max(qd, hd * 0.5)) * 1000) / 1000,
    veins: Math.round((0.3 + 0.7 * Math.max(hd, qd * 0.5)) * 1000) / 1000,
    bpm: 60 + 10 * Math.max(0, Math.min(3, qiDeviation - 1)),
  };
}

/**
 * The overlay's pulse at time `t` (s): a heartbeat swell (two beats a cycle,
 * like the audio's thumps) between 0.7 and 1, or a steady 1 when pulsing is off.
 */
export function setbackPulse(t: number, bpm: number, pulse: boolean): number {
  if (!pulse) return 1;
  const phase = ((t * bpm) / 60) % 1;
  const beat = (x: number) => Math.exp(-((x / 0.06) ** 2));
  return 0.7 + 0.3 * Math.min(1, beat(phase) + 0.7 * beat(phase - 0.17) + beat(phase - 1));
}
