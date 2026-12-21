/**
 * @module ui/App
 * The shell (docs/01 §3, docs/08 M2–M4). One SceneDirector canvas sits under
 * three overlays: the title card (title, a seeded omen, the calendar readout,
 * the M1 run panel and "Enter the Sect"), the free-roam HUD, and while a fight
 * has the stage, the battle HUD. Over all of them, while a minigame session
 * is open, the session screen (ui/minigames, M4). The title shows the
 * Outer Courtyard with no player; entering the sect starts or resumes the run
 * and drops the player into their zone. Before a run exists the calendar shows
 * the M0 preview slot. Since M5 the diorama carries the sect's folk and the
 * suspicion shimmer (ui/bridge/world.ts), and the HUD the sect's panels.
 * Since M6 "Enter the Sect" opens the creation screens when no run is live
 * (ui/creation); the run panel keeps the dev quick-start. On Day 30 the
 * Assessment screen (ui/assessment) replaces the free-roam HUD over the
 * mountain gate, where the Jade Steps climb, with no one walking it. Since M7
 * the Wheel (ui/meta) opens from the title and from every end of a life; the
 * Drowned Moon's kneel prompt and Inheritance Altar sit over the free roam.
 * Since M8 the settings scroll (ui/settings) opens from the title and the HUD.
 */
import { useCallback, useMemo } from 'react';
import { Rng, dayOf, describeSlot, moonPhaseOf, slotsUntilAssessment, timeSlotOf } from '../core/index.ts';
import type { ArenaId, ZoneId } from '../core/schema/index.ts';
import { MANIFEST } from '../engine/assets/manifest.ts';
import { SceneDirector, type BattleStage } from '../engine/SceneDirector.tsx';
import styles from './App.module.css';
import { usePerceivedRun } from './bridge/selectors.ts';
import { folkSpecs, shimmerSubjects } from './bridge/world.ts';
import { AssessmentOverlay } from './assessment/AssessmentOverlay.tsx';
import { BattleHud } from './combat/BattleHud.tsx';
import { CreationFlow } from './creation/CreationFlow.tsx';
import { useCreationStore } from './creation/creationStore.ts';
import { useBattleStage } from './combat/useBattleStage.ts';
import { DioramaHud, MOON_LABEL } from './DioramaHud.tsx';
import { WheelView } from './meta/WheelView.tsx';
import { MinigameOverlay } from './minigames/MinigameOverlay.tsx';
import { InheritanceAltar } from './qiyu/InheritanceAltar.tsx';
import { RunPanel } from './RunPanel.tsx';
import { usePanelStore } from './sect/panelStore.ts';
import { readSceneParams } from './sceneParams.ts';
import { SettingsModal } from './settings/SettingsModal.tsx';
import { useSettingsStore } from './settings/settingsStore.ts';
import { gameContent, gameStore, useAppStore, useGameStore } from './store.ts';
import { useDioramaControls } from './useDioramaControls.ts';

const OMENS = [
  'A crane circles the Contribution Hall twice and does not land.',
  'The Steward’s abacus is missing a bead.',
  'Someone has swept the Jade Steps before dawn. No one admits to it.',
  'The herb garden smells faintly of cinnabar.',
  'A lantern in the back alley burns green.',
] as const;

/** The title backdrop: the courtyard, empty. */
export const TITLE_ZONE: ZoneId = 'zone.outer_courtyard';
/** Day 30's backdrop between duels: the gate where the Jade Steps climb. */
export const CEREMONY_ZONE: ZoneId = 'zone.mountain_gate';

/** Resumes a live run into the diorama; with none, opens the creation screens (M6). */
export function enterSect(): void {
  const game = gameStore.getState();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (!game.run || game.run.ended) {
    useCreationStore.getState().begin(useAppStore.getState().seed, game.meta);
    useAppStore.getState().setScene('creation');
    return;
  }
  useAppStore.getState().setScene('diorama');
}


export function App() {
  const seed = useAppStore((s) => s.seed);
  const previewSlot = useAppStore((s) => s.previewSlot);
  const scene = useAppStore((s) => s.scene);
  const weatherOverride = useAppStore((s) => s.weatherOverride);
  const advance = useAppStore((s) => s.advancePreviewSlot);
  const markReady = useAppStore((s) => s.markSceneReady);
  const view = usePerceivedRun();
  const lives = useGameStore((s) => s.meta.totalRuns);
  const frozen = useMemo(() => readSceneParams(window.location.search).freeze, []);
  const omen = useMemo(() => Rng.fromSeed(seed).fork('title-omen').pick(OMENS), [seed]);
  const exploring = scene === 'diorama' && view !== null;
  const fight = useBattleStage(frozen);
  const fighting = exploring && fight !== null;
  const ceremony = exploring && !fighting && view.assessment !== null;
  const roaming = exploring && !fighting && !ceremony;
  const battleShot = useAppStore((s) => s.battleShot);
  const settingsOpen = useSettingsStore((s) => s.open);
  // Walking keys rest while a conversation, a session or the settings hold the screen (the trial answers on the arrows).
  useDioramaControls(roaming && view.dialogue === null && view.pending === null && !settingsOpen);
  const arenaOverride = useAppStore((s) => (import.meta.env.DEV ? s.arenaOverride : null));
  const arena = fight ? (MANIFEST.arenas[(arenaOverride ?? fight.battle.arena) as ArenaId] ?? MANIFEST.arenas[fight.battle.arena]) : undefined;
  const stage = useMemo<BattleStage | null>(
    () => (fighting && fight && arena ? { battle: fight.battle, arena, batch: fight.batch, shot: battleShot } : null),
    [fighting, fight, arena, battleShot],
  );

  const slot = view?.calendar.slot ?? previewSlot;
  const zone =
    (ceremony ? gameContent.zones.find(CEREMONY_ZONE) : exploring ? gameContent.zones.find(view.world.location.zone) : undefined) ?? gameContent.zones.get(TITLE_ZONE);
  const location = roaming ? { tile: view.world.location.tile, facing: view.world.location.facing } : null;
  const weather = weatherOverride ?? view?.calendar.weather ?? 'clear';
  const pose = view?.pending?.kind === 'minigame' && view.pending.activity === 'cultivate' ? 'meditate' : 'auto';
  const examine = useCallback((id: string) => {
    if (id.startsWith('npc.')) usePanelStore.getState().open({ kind: 'npc', npc: id as `npc.${string}` });
    else gameStore.getState().dispatch({ type: 'interact', target: id as `obj.${string}` });
  }, []);
  const folk = roaming ? folkSpecs(view) : undefined;
  const shimmer = roaming ? shimmerSubjects(view) : undefined;
  // An open Qiyu pool (its window, its clues) shows the drowned moon on its water.
  const moonPool = useMemo(() => (roaming ? view.world.spots.flatMap((s) => s.spot) : null), [roaming, view]);

  return (
    <div className={styles.root}>
      <div className={styles.stage}>
        <SceneDirector
          zone={zone}
          location={location}
          slot={timeSlotOf(slot)}
          weather={weather}
          moon={moonPhaseOf(dayOf(slot))}
          pose={pose}
          frozen={frozen}
          battle={stage}
          onExamine={examine}
          onReady={markReady}
          folk={folk}
          shimmer={shimmer}
          moonPool={moonPool}
        />
      </div>
      {fighting && fight ? (
        <BattleHud stage={fight} />
      ) : ceremony ? (
        view.pending?.kind !== 'minigame' && <AssessmentOverlay />
      ) : exploring ? (
        <DioramaHud frozen={frozen} />
      ) : scene === 'creation' ? (
        <CreationFlow />
      ) : scene === 'wheel' ? (
        <WheelView />
      ) : (
        <>
          <header className={styles.title}>
            <span className={styles.hanzi}>玉阶染血</span>
            <h1 data-testid="title">Blood on the Jade Steps</h1>
            <p className={styles.tagline}>Thirty days. Three seats. Every pill a possible poison.</p>
            <button type="button" className={styles.enter} onClick={enterSect} data-testid="enter-sect">
              {view && !view.ended ? 'Return to the Sect' : 'Enter the Sect'}
            </button>
            <button type="button" className={styles.wheelLink} onClick={() => useAppStore.getState().setScene('wheel')} data-testid="open-wheel">
              轮回 The Wheel{lives > 0 && ` · ${lives} ${lives === 1 ? 'life' : 'lives'}`}
            </button>
            <button type="button" className={styles.wheelLink} onClick={() => useSettingsStore.getState().setOpen(true)} data-testid="open-settings">
              设置 Settings
            </button>
          </header>
          <aside className={styles.hud} data-testid="hud">
            <div data-testid="slot-label">{describeSlot(slot)}</div>
            <div>{MOON_LABEL[moonPhaseOf(dayOf(slot))]}</div>
            <div>{slotsUntilAssessment(slot)} slots until the Assessment</div>
            <div className={styles.omen} data-testid="omen">
              {omen}
            </div>
            {view === null && (
              <button type="button" className={styles.button} onClick={advance}>
                Advance slot
              </button>
            )}
            <RunPanel />
            <div className={styles.meta}>
              seed <code>{seed}</code> · Milestone 8
            </div>
          </aside>
        </>
      )}
      {roaming && <InheritanceAltar />}
      <MinigameOverlay frozen={frozen} />
      <SettingsModal />
    </div>
  );
}
