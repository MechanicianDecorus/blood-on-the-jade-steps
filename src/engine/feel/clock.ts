/**
 * @module engine/feel/clock
 * The presentation clock with hit-stop (docs/05 §9 "feel", docs/08 M3). A
 * landed blow freezes every battle animation for a beat (90 ms; 140 ms for a
 * Counter-Art; a heavy blow adds 50 ms). The frozen time is not lost: once the
 * stop ends the clock runs at 1.15× until it has caught up with real time, so
 * a flurry of hits never drifts the scene behind the HUD. Pure and
 * frame-rate independent: the caller feeds real seconds and gets scaled ones.
 */

export const HIT_STOP_MS = { hit: 90, counter: 140, heavyExtra: 50 } as const;
/** Clock speed while repaying the time a hit-stop held back. */
export const CATCH_UP_RATE = 1.15;

export interface FeelClock {
  /** Scaled presentation time, seconds. */
  time: number;
  /** Seconds of stop still to hold. */
  stopLeft: number;
  /** Seconds the clock is behind real time. */
  debt: number;
}

export function createFeelClock(): FeelClock {
  return { time: 0, stopLeft: 0, debt: 0 };
}

/** Holds the clock for `ms`. Overlapping stops do not add up: the longer one wins. */
export function hitStop(clock: FeelClock, ms: number): void {
  clock.stopLeft = Math.max(clock.stopLeft, Math.max(0, ms) / 1000);
}

/** Advances by `real` seconds and returns the scaled seconds that passed. */
export function advanceFeelClock(clock: FeelClock, real: number): number {
  let left = Math.max(0, real);
  let scaled = 0;
  if (clock.stopLeft > 0) {
    const held = Math.min(left, clock.stopLeft);
    // Snap float residue (0.14 − 0.1 − 0.04) so a spent stop reads as over.
    clock.stopLeft = clock.stopLeft - held < 1e-9 ? 0 : clock.stopLeft - held;
    clock.debt += held;
    left -= held;
  }
  if (left > 0 && clock.debt > 0) {
    // Running at 1.15× repays 0.15 s of debt per real second.
    const repay = Math.min(left, clock.debt / (CATCH_UP_RATE - 1));
    scaled += repay * CATCH_UP_RATE;
    clock.debt = Math.max(0, clock.debt - repay * (CATCH_UP_RATE - 1));
    left -= repay;
  }
  scaled += left;
  clock.time += scaled;
  return scaled;
}

/** True while the clock is frozen by a hit-stop. */
export function stopped(clock: FeelClock): boolean {
  return clock.stopLeft > 0;
}
