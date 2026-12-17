/**
 * @module ui/audio
 * The app's one audio engine and director (docs/02 §10). The context unlocks
 * on the first gesture anywhere ("Enter the Sect" in practice). New store
 * events are fed to the director; the ambient line plays only while exploring.
 * Mute lives in the app store (`?freeze=1` / `?mute=1` start muted: browser
 * checks run muted) and is mirrored onto the engine.
 */
import { createAudioDirector } from '../audio/director.ts';
import { createAudioEngine, unlockOnFirstGesture, type AudioStatus } from '../audio/engine.ts';
import { selectPerceived } from './bridge/selectors.ts';
import { gameStore, useAppStore } from './store.ts';

export const audioEngine = createAudioEngine();
export const audioDirector = createAudioDirector(audioEngine);

export function audioStatus(): AudioStatus {
  return audioEngine.status();
}

/** Installs gesture unlock and the store subscription. Returns an uninstaller. */
export function installAudio(): () => void {
  const detach = unlockOnFirstGesture(audioEngine, window);
  let seen = gameStore.getState().eventSeq;
  let reseededFor = '';
  const sync = () => {
    const view = selectPerceived(gameStore.getState().run);
    const app = useAppStore.getState();
    if (app.muted !== audioEngine.status().muted) audioEngine.setMuted(app.muted);
    const exploring = app.scene === 'diorama' && view !== null && !view.ended;
    if (view) {
      const key = `${view.seed}:${view.calendar.slot}`;
      if (key !== reseededFor) {
        reseededFor = key;
        audioDirector.reseed(view.seed, view.calendar.slot);
      }
    }
    audioDirector.ambience(exploring, view?.calendar.timeSlot ?? 'dawn');
  };
  const unsubGame = gameStore.subscribe((s) => {
    if (s.eventSeq === seen) return;
    const fresh = s.events.filter((e) => e.seq > seen).map((e) => e.event);
    seen = s.eventSeq;
    sync();
    const view = selectPerceived(s.run);
    audioDirector.handle(fresh, view?.calendar.timeSlot ?? 'dawn');
  });
  const unsubApp = useAppStore.subscribe(sync);
  sync();
  return () => {
    detach();
    unsubGame();
    unsubApp();
    audioDirector.dispose();
  };
}
