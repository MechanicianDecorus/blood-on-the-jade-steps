/**
 * @module ui/minigames/MinigameOverlay
 * The session screen (docs/04 §3, docs/08 M4): whenever the run has a
 * playable minigame pending it covers the stage with the game's view, its
 * controls, the live score and the two ways out: the Practiced Routine
 * (Auto-Resolve [C], open once the game is practiced at this tier) and
 * Abandon (graded on what was done). When the session resolves, the result
 * screen shows what it came to.
 *
 * Timing games start on "Begin" (or their first key) and then run on the
 * fixed 1/60 s step; frozen pages (`?freeze=1`) only advance through the debug
 * hook, so screenshots and scripted logs are exact. Since M7 the Inheritance
 * Trial plays in the same panel (ui/qiyu/InheritanceTrialView.tsx): Begin is
 * its first look into the water, and it has no Practiced Routine.
 */
import { useEffect, useState } from 'react';
import type { PerceivedSession } from '../../core/scrutiny/perceiveMinigame.ts';
import { usePerceivedRun, usePerceivedSession } from '../bridge/selectors.ts';
import { gameContent, minigameDriver, useMinigameDriver } from '../store.ts';
import { BodyTemperingView } from './BodyTemperingView.tsx';
import { useFixedStep } from './fixedStep.ts';
import { KEY_HINTS, useTimingKeys } from './keys.ts';
import { MeridianCirculationView } from './MeridianCirculationView.tsx';
import styles from './Minigame.module.css';
import { PillRefiningView } from './PillRefiningView.tsx';
import { QiGatheringView } from './QiGatheringView.tsx';
import { ResultScreen } from './ResultScreen.tsx';
import { ScriptureStudyView } from './ScriptureStudyView.tsx';
import { InheritanceTrialView, TRIAL_HEAD } from '../qiyu/InheritanceTrialView.tsx';

function GameView({ view, frozen, live }: { view: PerceivedSession; frozen: boolean; live: boolean }) {
  switch (view.kind) {
    case 'qi_gathering':
      return <QiGatheringView view={view} active={live} />;
    case 'body_tempering':
      return <BodyTemperingView view={view} />;
    case 'pill_refining':
      return <PillRefiningView view={view} />;
    case 'meridian_circulation':
      return <MeridianCirculationView view={view} frozen={frozen} />;
    case 'scripture_study':
      return <ScriptureStudyView view={view} frozen={frozen} />;
    case 'inheritance_trial':
      return <InheritanceTrialView view={view} />;
  }
}

export function MinigameOverlay({ frozen }: { frozen: boolean }) {
  const session = useMinigameDriver((s) => s.session);
  const outcome = useMinigameDriver((s) => s.outcome);
  const error = useMinigameDriver((s) => s.error);
  const notice = useMinigameDriver((s) => s.notice);
  const sessionKey = useMinigameDriver((s) => s.key);
  const view = usePerceivedSession();
  const run = usePerceivedRun();
  const [startedFor, setStartedFor] = useState<string | null>(null);
  const kind = session?.kind ?? null;
  const timing = session?.family === 'timing';
  const started = !timing || (sessionKey !== null && startedFor === sessionKey) || (view?.clock ?? 0) > 0;
  const live = session !== null && outcome === null && error === null && view !== null && !view.done;
  const trial = (kind ?? outcome?.minigame) === 'inheritance_trial';
  const start = () => {
    setStartedFor(sessionKey);
    // The trial's pool wakes on `confirm`: Begin is that first look into the water.
    if (trial) {
      minigameDriver.getState().press('confirm');
      minigameDriver.getState().release('confirm');
    }
  };

  useTimingKeys(kind, live && started);
  useTimingStart(live && timing && !started, start);
  useFixedStep(live && timing && started && !frozen, () => minigameDriver.getState().tick());

  if (!session && !outcome && !error) return null;
  const shown = kind ?? outcome?.minigame ?? null;
  const def = shown && shown !== 'inheritance_trial' ? gameContent.minigames.get(shown) : null;
  const head = trial ? TRIAL_HEAD : def;
  const pending = run?.pending?.kind === 'minigame' ? run.pending : null;
  const practiced = pending?.practiced === true;
  const tier = session?.tier ?? pending?.tier ?? 1;
  // Day 30's Body Tempering session is the Jade Steps' final hold (M6).
  const ascent = run?.assessment !== null && run?.assessment !== undefined && (kind ?? outcome?.minigame) === 'body_tempering';
  const dismiss = () => minigameDriver.getState().dismiss();

  return (
    <div
      className={styles.overlay}
      data-testid="minigame"
      data-kind={kind ?? outcome?.minigame}
      data-phase={outcome || error ? 'result' : started ? 'play' : 'ready'}
    >
      <section className={styles.panel} aria-label={head?.name ?? 'Minigame'}>
        <header className={styles.head}>
          <span className={styles.hanzi} aria-hidden>
            {[...(head?.hanzi ?? '')].map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </span>
          <div className={styles.title}>
            <h2>{ascent ? 'The Jade Steps: the Final Hold' : head?.name}</h2>
            <span>
              {ascent
                ? 'Holds only. The grade adds steps to your climb'
                : trial
                  ? 'One night, one chance'
                  : `Tier ${tier}`}{' '}
              · {head?.description}
            </span>
          </div>
          {view && !outcome && timing && started && (
            <div className={styles.score} data-testid="minigame-score" title="What the session has earned so far; the grade is given at the end">
              <span>Earned</span>
              <strong>{Math.round(view.score * 100)}%</strong>
            </div>
          )}
        </header>

        {outcome ? (
          <ResultScreen outcome={outcome} onContinue={dismiss} />
        ) : error ? (
          <div className={styles.result} data-testid="minigame-result">
            <p className={styles.harm}>The session could not be resolved: {error}</p>
            <button type="button" className={styles.primary} onClick={dismiss}>
              Close
            </button>
          </div>
        ) : view ? (
          <div className={styles.body}>
            <div className={styles.stage}>
              <GameView view={view} frozen={frozen} live={live && started} />
              {!started && (
                <div className={styles.ready}>
                  <p>
                    {trial
                      ? 'Kneel at the water’s edge. The saint’s reflection will write seven strokes; answer each as the water would.'
                      : def?.description}
                  </p>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={start}
                    data-testid="minigame-begin"
                    autoFocus
                  >
                    Begin
                  </button>
                  <small>or press Space</small>
                </div>
              )}
            </div>
            <aside className={styles.side}>
              <h3>Controls</h3>
              <dl className={styles.keys}>
                {(kind ? (KEY_HINTS[kind] ?? []) : []).map(([k, what]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
              <div className={styles.grow} />
              {trial ? (
                <small className={styles.muted}>
                  The Inheritance cannot be practiced or skipped. Failing it leaves its mark.
                </small>
              ) : (
                <button
                  type="button"
                  className={styles.routine}
                  onClick={() => minigameDriver.getState().autoResolve()}
                  disabled={!practiced || !live}
                  title={
                    practiced
                      ? 'Take the Practiced Routine: grade C, no catastrophe, no S reward'
                      : `Earn grade ${def?.autoResolve.requiresBest ?? 'B'} at tier ${tier} first`
                  }
                  data-testid="minigame-auto"
                >
                  Auto-Resolve [C]
                </button>
              )}
              {!practiced && !trial && (
                <small className={styles.muted}>
                  Practiced Routine: earn {def?.autoResolve.requiresBest ?? 'B'} at this tier first.
                </small>
              )}
              {notice && <small className={styles.harm}>{notice}</small>}
              <button type="button" className={styles.ghost} onClick={() => minigameDriver.getState().abandon()} disabled={!live} data-testid="minigame-abandon">
                Abandon
              </button>
            </aside>
          </div>
        ) : null}
      </section>
    </div>
  );
}

/** Space or Enter begins a timing game that is waiting on its ready card. */
function useTimingStart(waiting: boolean, start: () => void): void {
  useEffect(() => {
    if (!waiting) return;
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        start();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [waiting, start]);
}
