/**
 * @module ui/feel
 * Hands the engine the screen-wide feel state (docs/08 M8): the disciple's
 * perceived Qi Deviation and Heart Demon (the setback overlay, from QD 2 or
 * HD 3) and a breakthrough's flourish request (`engine/feel/stageFx.ts`).
 * The overlay shows only while a life is being lived in the diorama.
 */
import { requestFlourish, setSetback } from '../engine/feel/stageFx.ts';
import { selectPerceived } from './bridge/selectors.ts';
import { gameStore, useAppStore } from './store.ts';

export function installFeel(): () => void {
  let seen = gameStore.getState().eventSeq;
  const sync = () => {
    const view = selectPerceived(gameStore.getState().run);
    const live = view !== null && !view.ended && useAppStore.getState().scene === 'diorama';
    const a = view?.character.afflictions;
    setSetback(live && a ? a.qiDeviation : 0, live && a ? a.heartDemon : 0);
  };
  const unsubGame = gameStore.subscribe((s) => {
    sync();
    if (s.eventSeq === seen) return;
    const fresh = s.events.filter((e) => e.seq > seen);
    seen = s.eventSeq;
    if (fresh.some((e) => e.event.type === 'breakthrough')) requestFlourish();
  });
  const unsubApp = useAppStore.subscribe(sync);
  sync();
  return () => {
    unsubGame();
    unsubApp();
  };
}
