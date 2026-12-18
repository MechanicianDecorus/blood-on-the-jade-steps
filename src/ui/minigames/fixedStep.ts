/**
 * @module ui/minigames/fixedStep
 * The fixed-step loop of the timing minigames (docs/01 §3.2, docs/04 §3): the
 * sims advance in whole 1/60 s ticks whatever the display's refresh rate. A
 * requestAnimationFrame accumulator converts wall time into ticks; a long
 * stall (a background tab) is clamped rather than replayed in a burst, so the
 * game pauses instead of racing. Frozen pages (`?freeze=1`) never run the
 * loop: the debug hook advances them tick by tick.
 */
import { useEffect, useRef } from 'react';
import { TICKS_PER_SECOND } from '../../core/constants.ts';

export const STEP_SECONDS = 1 / TICKS_PER_SECOND;
/** At most this many ticks per animation frame. */
export const MAX_STEPS_PER_FRAME = 4;
/** Wall time beyond this per frame is dropped (the game pauses). */
export const MAX_FRAME_SECONDS = 0.1;

/** Pure: how many ticks a frame of `dt` seconds runs, and the time left over. */
export function accumulate(carry: number, dt: number): { readonly steps: number; readonly carry: number } {
  let acc = carry + Math.min(MAX_FRAME_SECONDS, Math.max(0, dt));
  let steps = 0;
  while (acc >= STEP_SECONDS - 1e-9 && steps < MAX_STEPS_PER_FRAME) {
    acc -= STEP_SECONDS;
    steps++;
  }
  return { steps, carry: steps === MAX_STEPS_PER_FRAME ? Math.min(acc, STEP_SECONDS) : Math.max(0, acc) };
}

/** Runs `tick` at the fixed rate while `active`. */
export function useFixedStep(active: boolean, tick: () => void): void {
  const tickRef = useRef(tick);
  tickRef.current = tick;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last: number | null = null;
    let carry = 0;
    const loop = (now: number) => {
      const r = accumulate(carry, last === null ? 0 : (now - last) / 1000);
      last = now;
      carry = r.carry;
      for (let i = 0; i < r.steps; i++) tickRef.current();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
