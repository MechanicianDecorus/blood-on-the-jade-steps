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
 */
import { useCallback, useMemo } from 'react';
import { Rng, dayOf, describeSlot, moonPhaseOf, slotsUntilAssessment, timeSlotOf } from '../core/index.ts';
import type { ZoneId } from '../core/schema/index.ts';
import { MANIFEST } from '../engine/assets/manifest.ts';
import { SceneDirector, type BattleStage } from '../engine/SceneDirector.tsx';
import styles from './App.module.css';
import { usePerceivedRun } from './bridge/selectors.ts';
import { folkSpecs, shimmerSubjects } from './bridge/world.ts';
import { BattleHud } from './combat/BattleHud.tsx';
import { useBattleStage } from './combat/useBattleStage.ts';
import { DioramaHud, MOON_LABEL } from './DioramaHud.tsx';
import { devCreation } from './devRun.ts';
import { MinigameOverlay } from './minigames/MinigameOverlay.tsx';
import { RunPanel } from './RunPanel.tsx';
import { usePanelStore } from './sect/panelStore.ts';
import { readSceneParams } from './sceneParams.ts';
import { gameContent, gameStore, useAppStore } from './store.ts';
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

/** Starts the dev quick-start run if there is none, then walks into the diorama. */
export function enterSect(): void {
  const game = gameStore.getState();
  if (!game.run || game.run.ended) game.newRun(devCreation(useAppStore.getState().seed));
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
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
  const frozen = useMemo(() => readSceneParams(window.location.search).freeze, []);
  const omen = useMemo(() => Rng.fromSeed(seed).fork('title-omen').pick(OMENS), [seed]);
  const exploring = scene === 'diorama' && view !== null;
  const fight = useBattleStage(frozen);
  const fighting = exploring && fight !== null;
  const battleShot = useAppStore((s) => s.battleShot);
  useDioramaControls(exploring && !fighting);
  const arena = fight ? MANIFEST.arenas[fight.battle.arena] : undefined;
  const stage = useMemo<BattleStage | null>(
    () => (fighting && fight && arena ? { battle: fight.battle, arena, batch: fight.batch, shot: battleShot } : null),
    [fighting, fight, arena, battleShot],
  );

  const slot = view?.calendar.slot ?? previewSlot;
  const zone = (exploring ? gameContent.zones.find(view.world.location.zone) : undefined) ?? gameContent.zones.get(TITLE_ZONE);
  const location = exploring ? { tile: view.world.location.tile, facing: view.world.location.facing } : null;
  const weather = weatherOverride ?? view?.calendar.weather ?? 'clear';
  const pose = view?.pending?.kind === 'minigame' && view.pending.activity === 'cultivate' ? 'meditate' : 'auto';
  const examine = useCallback((id: string) => {
    if (id.startsWith('npc.')) usePanelStore.getState().open({ kind: 'npc', npc: id as `npc.${string}` });
    else gameStore.getState().dispatch({ type: 'interact', target: id as `obj.${string}` });
  }, []);
  const folk = exploring ? folkSpecs(view) : undefined;
  const shimmer = exploring ? shimmerSubjects(view) : undefined;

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
        />
      </div>
      {fighting && fight ? (
        <BattleHud stage={fight} />
      ) : exploring ? (
        <DioramaHud frozen={frozen} />
      ) : (
        <>
          <header className={styles.title}>
            <span className={styles.hanzi}>玉阶染血</span>
            <h1 data-testid="title">Blood on the Jade Steps</h1>
            <p className={styles.tagline}>Thirty days. Three seats. Every pill a possible poison.</p>
            <button type="button" className={styles.enter} onClick={enterSect} data-testid="enter-sect">
              Enter the Sect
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
              seed <code>{seed}</code> · Milestone 5
            </div>
          </aside>
        </>
      )}
      <MinigameOverlay frozen={frozen} />
    </div>
  );
}
