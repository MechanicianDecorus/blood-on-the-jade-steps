/**
 * @module ui/audio
 * The app's one audio engine and director (docs/02 §10). The context unlocks
 * on the first gesture anywhere ("Enter the Sect" in practice). New store
 * events are fed to the director; the ambient line plays only while exploring
 * outside a battle. In battle the director scores each dispatch's blows
 * against the battle as it stood before them, and a war drum follows the
 * perceived tension (docs/08 M3). During a minigame session each perceived
 * frame is diffed against the last into craft cues (docs/08 M4). Mute lives in the app store (`?freeze=1` /
 * `?mute=1` start muted: browser checks run muted) and is mirrored onto the
 * engine.
 */
import { createAudioDirector } from '../audio/director.ts';
import { createAudioEngine, unlockOnFirstGesture, type AudioStatus } from '../audio/engine.ts';
import { battleTension, type BattleSoundContext } from '../audio/score/battle.ts';
import { minigameCues } from '../audio/score/minigame.ts';
import type { PerceivedBattle } from '../core/scrutiny/perceiveBattle.ts';
import type { PerceivedSession } from '../core/scrutiny/perceiveMinigame.ts';
import { selectPerceived, selectPerceivedSession } from './bridge/selectors.ts';
import { gameStore, minigameDriver, useAppStore } from './store.ts';

export const audioEngine = createAudioEngine();
export const audioDirector = createAudioDirector(audioEngine);

export function audioStatus(): AudioStatus {
  return audioEngine.status();
}

/** The cue table's view of a battle: who stands where, who showed a heavy blow. */
function soundContext(battle: PerceivedBattle): BattleSoundContext {
  const byId = new Map(battle.combatants.map((c) => [c.id, c]));
  return {
    sideOf: (id) => byId.get(id)?.side,
    heavy: (id) => byId.get(id)?.telegraph?.class === 'heavy',
  };
}

/** Installs gesture unlock and the store subscription. Returns an uninstaller. */
export function installAudio(): () => void {
  const detach = unlockOnFirstGesture(audioEngine, window);
  let seen = gameStore.getState().eventSeq;
  let reseededFor = '';
  /** The battle as the last dispatch left it: the stage the next batch plays on. */
  let before: PerceivedBattle | null = selectPerceived(gameStore.getState().run)?.battle ?? null;
  const sync = () => {
    const view = selectPerceived(gameStore.getState().run);
    const app = useAppStore.getState();
    if (app.muted !== audioEngine.status().muted) audioEngine.setMuted(app.muted);
    const battle = view?.battle ?? null;
    const exploring = app.scene === 'diorama' && view !== null && !view.ended && battle === null;
    audioDirector.score(app.scene === 'diorama' && battle ? battleTension(battle) : null);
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
    const stage = before ?? view?.battle ?? null;
    audioDirector.handle(fresh, view?.calendar.timeSlot ?? 'dawn', stage ? soundContext(stage) : null);
    before = view?.battle ?? null;
  });
  const unsubApp = useAppStore.subscribe(sync);
  let frame: PerceivedSession | null = null;
  const unsubMinigame = minigameDriver.subscribe((d) => {
    const next = selectPerceivedSession(d.session, gameStore.getState().run);
    if (next && next !== frame) audioDirector.craft(minigameCues(frame, next));
    frame = next;
  });
  sync();
  return () => {
    detach();
    unsubGame();
    unsubMinigame();
    unsubApp();
    audioDirector.dispose();
  };
}
