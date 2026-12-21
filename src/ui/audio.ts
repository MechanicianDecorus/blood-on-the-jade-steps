/**
 * @module ui/audio
 * The app's one audio engine and director (docs/02 §10, docs/08 M8). The
 * context unlocks on the first gesture anywhere ("Enter the Sect" in
 * practice). On every store change this module works out the sound scene:
 *
 * - the score: `TensionState` from the perceived run (days left, the public
 *   board, setbacks; battle is 3 with the arena's `ArenaDef.music`), arranged
 *   by `audio/score/tension.ts`;
 * - the affliction layers from the disciple's own (perceived) afflictions;
 * - in battle, each dispatch's blows are scored against the battle as it stood
 *   before them, and the Heart Demon's phantom tell is read through its one
 *   firewall channel (`selectUncanny`, pinned to this module by
 *   tests/architecture/boundaries.test.ts);
 * - footsteps by terrain on `moved`, the bamboo click on any button, the
 *   scroll unfurl when a panel or the settings open;
 * - volumes and mute from the settings (`?freeze=1` / `?mute=1` start muted:
 *   browser checks run muted, but the graph still builds).
 */
import { createAudioDirector, type SoundScene } from '../audio/director.ts';
import { createAudioEngine, unlockOnFirstGesture, type AudioGraph, type AudioStatus } from '../audio/engine.ts';
import { afflictionLayers, NO_LAYERS } from '../audio/score/afflictions.ts';
import { battleTension, type BattleSoundContext } from '../audio/score/battle.ts';
import { minigameCues } from '../audio/score/minigame.ts';
import { arrange, tensionInput, tensionOf, type ArenaMusic, type ScoreScene, type TensionState } from '../audio/score/tension.ts';
import type { PerceivedBattle } from '../core/scrutiny/perceiveBattle.ts';
import type { PerceivedRun } from '../core/scrutiny/perceive.ts';
import type { PerceivedSession } from '../core/scrutiny/perceiveMinigame.ts';
import type { ArenaId, DomainEvent, RunSaveState } from '../core/schema/index.ts';
import { tileAt } from '../core/world/zones.ts';
import { MANIFEST } from '../engine/assets/manifest.ts';
import { currentFeelScales } from '../engine/settings.ts';
import { selectPerceived, selectPerceivedSession, selectUncanny } from './bridge/selectors.ts';
import { usePanelStore } from './sect/panelStore.ts';
import { useSettingsStore } from './settings/settingsStore.ts';
import { gameContent, gameStore, minigameDriver, useAppStore } from './store.ts';

export const audioEngine = createAudioEngine();
export const audioDirector = createAudioDirector(audioEngine);

/** What the score is doing, for `__BOJS__.audio.graph()` and the browser checks. */
export interface ScoreDiagnostics {
  readonly scene: ScoreScene;
  readonly tension: TensionState;
  readonly music: ArenaMusic | null;
  readonly mode: string | null;
  readonly bpm: number | null;
  readonly phrases: number;
}

let lastScore: ScoreDiagnostics = { scene: 'title', tension: 0, music: null, mode: null, bpm: null, phrases: 0 };

export function audioStatus(): AudioStatus {
  return audioEngine.status();
}

export function audioGraph(): AudioGraph & { readonly score: ScoreDiagnostics } {
  return { ...audioEngine.graph(), score: { ...lastScore, phrases: audioDirector.phrases() } };
}

/** The cue table's view of a battle: who stands where, who showed a heavy blow, which telegraphs ring wrong. */
function soundContext(battle: PerceivedBattle, run: RunSaveState | null): BattleSoundContext {
  const byId = new Map(battle.combatants.map((c) => [c.id, c]));
  const uncanny = selectUncanny(run);
  return {
    sideOf: (id) => byId.get(id)?.side,
    heavy: (id) => byId.get(id)?.telegraph?.class === 'heavy',
    tell: (actor, shown) => uncanny.some((u) => u.actor === actor && u.shown === shown),
    stopScale: currentFeelScales().hitStop,
  };
}

function arenaMusic(arena: ArenaId): ArenaMusic {
  return MANIFEST.arenas[arena]?.music ?? 'danger';
}

function scoreScene(scene: string, view: PerceivedRun | null, session: PerceivedSession | null): ScoreScene {
  if (scene === 'title') return 'title';
  if (scene === 'creation') return 'creation';
  if (scene === 'wheel') return 'wheel';
  if (view?.battle) return 'battle';
  if (session?.kind === 'inheritance_trial') return 'trial';
  return 'explore';
}

/** Footsteps for the tiles walked onto in this batch. */
function footsteps(events: readonly DomainEvent[]): void {
  for (const e of events) {
    if (e.type !== 'moved') continue;
    const zone = gameContent.zones.find(e.zone);
    const tile = zone ? tileAt(zone, e.tile.x, e.tile.y) : null;
    if (tile) audioDirector.footstep(tile.terrain);
  }
}

/** Installs gesture unlock and the store subscriptions. Returns an uninstaller. */
export function installAudio(): () => void {
  let seen = gameStore.getState().eventSeq;
  let reseededFor = '';
  /** The battle as the last dispatch left it: the stage the next batch plays on. */
  let before: PerceivedBattle | null = selectPerceived(gameStore.getState().run)?.battle ?? null;
  let frame: PerceivedSession | null = null;

  const sync = () => {
    const run = gameStore.getState().run;
    const view = selectPerceived(run);
    const app = useAppStore.getState();
    const { settings } = useSettingsStore.getState();
    if (app.muted !== audioEngine.status().muted) audioEngine.setMuted(app.muted);
    audioEngine.setVolumes(settings.volume);
    const battle = view?.battle ?? null;
    const scene = scoreScene(app.scene, view, frame);
    const music = battle ? arenaMusic(battle.arena) : null;
    const tension = tensionOf(tensionInput(view, scene, music));
    const slot = view?.calendar.timeSlot ?? 'dawn';
    const live = view !== null && !view.ended;
    const arrangement = scene === 'title' || scene === 'creation' || scene === 'wheel' || live ? arrange(tension, slot, music, scene) : null;
    if (view) {
      const key = `${view.seed}:${view.calendar.slot}`;
      if (key !== reseededFor) {
        reseededFor = key;
        audioDirector.reseed(view.seed, view.calendar.slot);
      }
    }
    const sound: SoundScene = {
      arrangement,
      intensity: battle ? battleTension(battle) : 0.5,
      layers: live && view && app.scene === 'diorama' ? afflictionLayers(view.character.afflictions) : NO_LAYERS,
    };
    audioDirector.setScene(sound);
    lastScore = { scene, tension, music, mode: arrangement?.mode ?? null, bpm: arrangement?.bpm ?? null, phrases: 0 };
  };

  const detach = unlockOnFirstGesture(audioEngine, window, () => {
    sync();
    audioDirector.resume();
  });

  let lastRun = gameStore.getState().run;
  const unsubGame = gameStore.subscribe((s) => {
    // Any new run object (a dispatch, a load, a dev patch) may change the scene.
    if (s.run !== lastRun) {
      lastRun = s.run;
      sync();
    }
    if (s.eventSeq === seen) return;
    const fresh = s.events.filter((e) => e.seq > seen).map((e) => e.event);
    seen = s.eventSeq;
    const view = selectPerceived(s.run);
    const stage = before ?? view?.battle ?? null;
    audioDirector.handle(fresh, view?.calendar.timeSlot ?? 'dawn', stage ? soundContext(stage, s.run) : null);
    footsteps(fresh);
    before = view?.battle ?? null;
  });
  const unsubApp = useAppStore.subscribe(sync);
  const unsubSettings = useSettingsStore.subscribe((s, prev) => {
    sync();
    if (s.open && !prev.open) audioDirector.ui('unfurl');
  });
  const unsubPanel = usePanelStore.subscribe((s, prev) => {
    if (s.panel && s.panel !== prev.panel) audioDirector.ui('unfurl');
  });
  const unsubMinigame = minigameDriver.subscribe((d) => {
    const next = selectPerceivedSession(d.session, gameStore.getState().run);
    if (next && next !== frame) audioDirector.craft(minigameCues(frame, next));
    const changedKind = (next?.kind ?? null) !== (frame?.kind ?? null);
    frame = next;
    if (changedKind) sync();
  });
  // The bamboo click: any enabled button, anywhere in the shell.
  const click = (e: Event) => {
    const el = e.target instanceof Element ? e.target.closest('button, [role="button"]') : null;
    if (el && !(el as HTMLButtonElement).disabled) audioDirector.ui('click');
  };
  window.addEventListener('click', click, true);
  sync();
  return () => {
    detach();
    unsubGame();
    unsubMinigame();
    unsubApp();
    unsubSettings();
    unsubPanel();
    window.removeEventListener('click', click, true);
    audioDirector.dispose();
  };
}
