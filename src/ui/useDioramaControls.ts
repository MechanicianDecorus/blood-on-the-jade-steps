/**
 * @module ui/useDioramaControls
 * Keyboard free roam (docs/08 M2): WASD/arrows step (a held key repeats every
 * STEP_REPEAT_MS, the length of the engine's step tween; the most recently
 * pressed held key wins), `E`/`Space` examines the faced or nearest
 * interactable, `M` toggles sound. Every action goes through `dispatch`.
 */
import { useEffect } from 'react';
import type { Facing } from '../core/schema/primitives.ts';
import { selectPerceived } from './bridge/selectors.ts';
import { STEP_REPEAT_MS, examineTarget, isExamineKey, keyDirection } from './controls.ts';
import { gameContent, gameStore, useAppStore } from './store.ts';

/** Examines what the player faces (or stands beside); a toast says when there is nothing. */
export function examineAhead(): void {
  const view = selectPerceived(gameStore.getState().run);
  if (!view) return;
  const { zone: zoneId, tile, facing } = view.world.location;
  const zone = gameContent.zones.find(zoneId);
  const target = zone ? examineTarget(zone, tile, facing) : null;
  if (target === null) {
    useAppStore.getState().showToast('', 'Nothing here to examine.');
    return;
  }
  gameStore.getState().dispatch({ type: 'interact', target });
}

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function useDioramaControls(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const held: Facing[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const tick = () => {
      const dir = held[held.length - 1];
      if (!dir) return stop();
      gameStore.getState().dispatch({ type: 'step', dir });
      timer = setTimeout(tick, STEP_REPEAT_MS);
    };
    const release = (dir: Facing) => {
      const i = held.indexOf(dir);
      if (i >= 0) held.splice(i, 1);
    };

    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const dir = keyDirection(e.key);
      if (dir) {
        e.preventDefault();
        if (e.repeat) return;
        release(dir);
        held.push(dir);
        stop();
        tick();
        return;
      }
      if (isExamineKey(e.key)) {
        e.preventDefault();
        if (!e.repeat) examineAhead();
        return;
      }
      if (e.key.toLowerCase() === 'm' && !e.repeat) {
        const app = useAppStore.getState();
        app.setMuted(!app.muted);
      }
    };
    const up = (e: KeyboardEvent) => {
      const dir = keyDirection(e.key);
      if (!dir) return;
      release(dir);
      if (held.length === 0) stop();
    };
    const blur = () => {
      held.length = 0;
      stop();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      blur();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [active]);
}
