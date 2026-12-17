/**
 * @module ui/App
 * The shell: title card over the diorama preview, a live readout computed by
 * the headless core (calendar + a seeded omen), and the M1 run panel. Before a
 * run exists the calendar shows the M0 preview slot; once one exists, it shows
 * the run's slot.
 */
import { useMemo } from 'react';
import { Rng, describeSlot, dayOf, moonPhaseOf, slotsUntilAssessment } from '../core/index.ts';
import { DioramaPreview } from '../engine/DioramaPreview.tsx';
import styles from './App.module.css';
import { RunPanel } from './RunPanel.tsx';
import { useAppStore, useGameStore } from './store.ts';

const OMENS = [
  'A crane circles the Contribution Hall twice and does not land.',
  'The Steward’s abacus is missing a bead.',
  'Someone has swept the Jade Steps before dawn. No one admits to it.',
  'The herb garden smells faintly of cinnabar.',
  'A lantern in the back alley burns green.',
] as const;

const MOON_LABEL: Record<string, string> = {
  new: 'New Moon',
  waxing_crescent: 'Waxing Crescent',
  first_quarter: 'First Quarter',
  waxing_gibbous: 'Waxing Gibbous',
  full: 'Full Moon',
  waning_gibbous: 'Waning Gibbous',
  last_quarter: 'Last Quarter',
  waning_crescent: 'Waning Crescent',
};

function isFrozen(): boolean {
  return new URLSearchParams(window.location.search).get('freeze') === '1';
}

export function App() {
  const seed = useAppStore((s) => s.seed);
  const previewSlot = useAppStore((s) => s.previewSlot);
  const runSlot = useGameStore((s) => s.run?.calendar.slot ?? null);
  const slot = runSlot ?? previewSlot;
  const advance = useAppStore((s) => s.advancePreviewSlot);
  const markReady = useAppStore((s) => s.markSceneReady);
  const freeze = useMemo(isFrozen, []);
  const omen = useMemo(() => Rng.fromSeed(seed).fork('title-omen').pick(OMENS), [seed]);
  const moon = MOON_LABEL[moonPhaseOf(dayOf(slot))] ?? '';

  return (
    <div className={styles.root}>
      <div className={styles.stage}>
        <DioramaPreview freeze={freeze} onReady={markReady} />
      </div>
      <header className={styles.title}>
        <span className={styles.hanzi}>玉阶染血</span>
        <h1 data-testid="title">Blood on the Jade Steps</h1>
        <p className={styles.tagline}>Thirty days. Three seats. Every pill a possible poison.</p>
      </header>
      <aside className={styles.hud} data-testid="hud">
        <div data-testid="slot-label">{describeSlot(slot)}</div>
        <div>{moon}</div>
        <div>{slotsUntilAssessment(slot)} slots until the Assessment</div>
        <div className={styles.omen} data-testid="omen">
          {omen}
        </div>
        {runSlot === null && (
          <button type="button" className={styles.button} onClick={advance}>
            Advance slot
          </button>
        )}
        <RunPanel />
        <div className={styles.meta}>
          seed <code>{seed}</code> · Milestone 1
        </div>
      </aside>
    </div>
  );
}
