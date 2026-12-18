/**
 * @module ui/minigames/keys
 * Keyboard bindings of the timing minigames (docs/04 §4). Each physical key
 * maps to one sim key; the driver stamps presses and releases with the tick
 * that consumes them and ignores key repeat. Puzzle games bind their own keys
 * (they send moves, not key states).
 */
import { useEffect } from 'react';
import type { MinigameKey, MinigameKind } from '../../core/schema/index.ts';
import { minigameDriver } from '../store.ts';

export const KEYMAPS: Readonly<Partial<Record<MinigameKind, Readonly<Record<string, MinigameKey>>>>> = {
  qi_gathering: { Space: 'breath', ArrowUp: 'breath', KeyW: 'breath' },
  body_tempering: { Space: 'confirm', KeyJ: 'confirm', Enter: 'confirm', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' },
  pill_refining: { Space: 'bellows', KeyB: 'bellows', ArrowUp: 'bellows', Enter: 'drop', KeyF: 'drop', ArrowDown: 'drop' },
};

/** What each game's controls say, for the side panel. */
export const KEY_HINTS: Readonly<Partial<Record<MinigameKind, readonly (readonly [string, string])[]>>> = {
  qi_gathering: [
    ['Space / hold', 'inhale on the trough, let go on the crest'],
    ['Pointer', 'press and hold the vein'],
  ],
  body_tempering: [
    ['Space / J', 'strike on the beat; hold through long forms'],
    ['← →  /  A D', 'counter the tension needle while holding'],
  ],
  pill_refining: [
    ['Space / B', 'work the bellows (heat)'],
    ['Enter / F', 'drop the herb while in the band'],
  ],
  meridian_circulation: [
    ['Click a point', 'extend the circuit along a channel'],
    ['Backspace', 'take the last move back'],
    ['Enter', 'close the circuit'],
  ],
  scripture_study: [
    ['Click a cell', 'then a glyph (or its number key)'],
    ['Arrows', 'move between cells · Delete clears'],
    ['印', 'mark a doctored verse row'],
  ],
};

/** Binds the timing keys of `kind` while `active`. */
export function useTimingKeys(kind: MinigameKind | null, active: boolean): void {
  useEffect(() => {
    const map = kind ? KEYMAPS[kind] : undefined;
    if (!map || !active) return;
    const down = (e: KeyboardEvent) => {
      const key = map[e.code];
      if (!key) return;
      e.preventDefault();
      if (!e.repeat) minigameDriver.getState().press(key);
    };
    const up = (e: KeyboardEvent) => {
      const key = map[e.code];
      if (!key) return;
      e.preventDefault();
      minigameDriver.getState().release(key);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [kind, active]);
}
