/**
 * @module engine/feel/stageFx
 * The screen-wide feel state the UI hands the engine (docs/08 M8): the
 * perceived setback levels (for the overlay) and breakthrough requests (for
 * the flourish), plus the engine time scale the flourish writes and the
 * diorama's animated parts read (`scaled(delta)`). A tiny external store, so
 * the post stack reads it in its frame loop and the SceneDirector re-renders a
 * frozen frame when it changes.
 */
import { useSyncExternalStore } from 'react';

export interface StageFxState {
  /** The disciple's (perceived) Qi Deviation and Heart Demon. */
  readonly qiDeviation: number;
  readonly heartDemon: number;
  /** Bumped by each breakthrough: the flourish starts when it changes. */
  readonly flourishes: number;
}

let state: StageFxState = { qiDeviation: 0, heartDemon: 0, flourishes: 0 };
let scale = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setSetback(qiDeviation: number, heartDemon: number): void {
  if (qiDeviation === state.qiDeviation && heartDemon === state.heartDemon) return;
  state = { ...state, qiDeviation, heartDemon };
  emit();
}

export function requestFlourish(): void {
  state = { ...state, flourishes: state.flourishes + 1 };
  emit();
}

export function stageFx(): StageFxState {
  return state;
}

export function useStageFx(): StageFxState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    stageFx,
    stageFx,
  );
}

/** The engine time scale (the breakthrough's slow second); written by the post stack. */
export function setTimeScale(s: number): void {
  scale = Math.min(1, Math.max(0, s));
}

export function timeScale(): number {
  return scale;
}

/** A frame's delta on the dilated engine clock. */
export function scaled(delta: number): number {
  return delta * scale;
}
