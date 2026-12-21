import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { devSetSlot, devStartBattle, devStartMinigame, devTeleport } from './core/run/devTools.ts';
import type { EncounterId, ZoneId } from './core/schema/index.ts';
import { App } from './ui/App.tsx';
import { installAudio } from './ui/audio.ts';
import { installDebugHook } from './ui/debugHook.ts';
import { installFeel } from './ui/feel.ts';
import { devCreation } from './ui/devRun.ts';
import { readSceneParams } from './ui/sceneParams.ts';
import { gameContent, gameStore, useAppStore } from './ui/store.ts';

installDebugHook();
installAudio();
installFeel();

// Ironman: resume the autosave if there is one. `?run=new` starts the dev quick-start run instead.
const params = readSceneParams(window.location.search);
const query = new URLSearchParams(window.location.search);
const game = gameStore.getState();
if (query.get('run') === 'new') game.newRun(devCreation(useAppStore.getState().seed));
else game.resume();

// `?scene=diorama` walks straight in (starting the quick-start run if needed);
// in dev builds `?zone=` (`&at=x,y`) and `?slot=` then patch the run for screenshots and probes.
// `?scene=battle-test` (dev) starts a fresh quick-start run and throws it into `?enc=` at once;
// `?scene=minigame:<kind>&tier=<n>` (dev) does the same with a minigame session.
if ((params.scene === 'battle-test' || params.scene === 'minigame') && import.meta.env.DEV) {
  gameStore.getState().newRun(devCreation(useAppStore.getState().seed));
}
if (params.scene === 'diorama' || params.scene === 'battle-test' || params.scene === 'minigame') {
  if (!gameStore.getState().run) gameStore.getState().newRun(devCreation(useAppStore.getState().seed));
  if (import.meta.env.DEV) {
    const store = gameStore.getState();
    if (params.zone !== null) {
      const r = store.devPatch((run) => devTeleport(run, params.zone as ZoneId, params.at, gameContent));
      if (!r.ok) console.warn(`?zone=${params.zone}: ${r.reason}`);
    }
    if (params.slot !== null) {
      const r = gameStore.getState().devPatch((run) => devSetSlot(run, params.slot ?? 0, gameContent));
      if (!r.ok) console.warn(`?slot=${params.slot}: ${r.reason}`);
    }
    if (params.scene === 'battle-test') {
      const enc = (params.encounter ?? 'enc.spar_zhao') as EncounterId;
      const r = gameStore.getState().devPatch((run) => devStartBattle(run, enc, gameContent));
      if (!r.ok) console.warn(`?enc=${enc}: ${r.reason}`);
    }
    if (params.scene === 'minigame' && params.minigame) {
      const kind = params.minigame;
      const r = gameStore.getState().devPatch((run) => devStartMinigame(run, kind, params.tier, gameContent));
      if (!r.ok) console.warn(`?scene=minigame:${kind}: ${r.reason}`);
    }
  }
  useAppStore.getState().setScene('diorama');
}
if (params.scene === 'wheel') useAppStore.getState().setScene('wheel');

const container = document.getElementById('root');
if (!container) throw new Error('#root element missing from index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
