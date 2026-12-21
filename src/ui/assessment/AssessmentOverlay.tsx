/**
 * @module ui/assessment/AssessmentOverlay
 * The Day 30 ceremony screen (docs/06 §7, docs/08 M6). Day 30's four slots
 * are the Assessment's four phases, and each one has a panel:
 *   Dawn       the ledger audit: who stands, whose books were caught, the
 *              endorsements each candidate carries
 *   Morning    the climb of the ninety-nine steps and the Examiner's
 *              foundation reading
 *   Afternoon  the eight-seed bracket, round by round (the disciple's own
 *              matches are real duels on the Jade Summit; the battle HUD
 *              takes over while one is fought)
 *   Night      the verdict scroll: every score, broken down, and the three seats
 * A phase rail runs across the top, Examiner Yan speaks for each phase, and
 * one button sends `advance_assessment`. The final hold is a minigame session,
 * and its screen covers this one while it is open. Reads the perceived run
 * only (view.assessment); writes only through `dispatch`.
 */
import { useEffect } from 'react';
import { BRACKET_ROUNDS } from '../../core/index.ts';
import type { PerceivedAssessment } from '../../core/scrutiny/perceiveNarrative.ts';
import type { AssessmentPhase } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { Portrait } from '../narrative/Portrait.tsx';
import { gameContent, gameStore, useAppStore } from '../store.ts';
import styles from './Assessment.module.css';
import { Bracket, ROUND_NAME } from './Bracket.tsx';
import { DawnAudit, MorningClimb } from './Standings.tsx';
import { Verdict } from './Verdict.tsx';

const PHASES: readonly { readonly id: AssessmentPhase; readonly hanzi: string; readonly label: string; readonly title: string }[] = [
  { id: 'dawn', hanzi: '晨', label: 'Dawn', title: 'The Ledger Audit' },
  { id: 'morning', hanzi: '阶', label: 'Morning', title: 'The Ninety-Nine Steps' },
  { id: 'afternoon', hanzi: '斗', label: 'Afternoon', title: 'The Bracket' },
  { id: 'night', hanzi: '判', label: 'Night', title: 'The Verdict' },
];

/** What Examiner Yan says over each phase. */
export function examinerLine(a: PerceivedAssessment, promoted: boolean): string {
  switch (a.phase) {
    case 'dawn':
      return 'The ledgers first. Every credit was written by someone. Let us see who wrote yours.';
    case 'morning':
      return 'Ninety-nine steps. The mountain weighs you; I only count. Then I read what you are built on.';
    case 'afternoon':
      return 'Eight stand on the summit. Blades are blunted; pride is not. Yield when you are beaten.';
    default:
      return promoted ? 'Three seats. You are in one of them. Do not make me regret the ink.' : 'Three seats, and the scroll is sealed. The mountain will be here next year.';
  }
}

/** The advance button's words, or null while nothing is left to advance. */
export function advanceLabel(a: PerceivedAssessment): string | null {
  if (a.result || a.duel !== null) return null;
  switch (a.phase) {
    case 'dawn':
      return 'Climb the Jade Steps';
    case 'morning':
      return 'To the summit bracket';
    case 'afternoon': {
      if (a.round + 1 >= BRACKET_ROUNDS) return 'Hear the verdict';
      const next = ROUND_NAME[a.round + 1] ?? 'next round';
      const alive = a.bracket.some((m) => m.round === a.round && m.winner === 'player');
      return alive ? `Fight the ${next}` : `Watch the ${next}`;
    }
    default:
      return null;
  }
}

export function AssessmentOverlay() {
  const view = usePerceivedRun();
  const setScene = useAppStore((s) => s.setScene);
  const a = view?.assessment ?? null;
  const label = a ? advanceLabel(a) : null;
  const advance = () => void gameStore.getState().dispatch({ type: 'advance_assessment' });
  useEffect(() => {
    if (!label) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat) advance();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [label]);
  if (!view || !a) return null;
  const at = PHASES.findIndex((p) => p.id === a.phase);
  const phase = PHASES[at] ?? PHASES[0]!;
  const promoted = a.result?.promoted.includes('player') ?? false;
  return (
    <section className={styles.overlay} data-testid="assessment" data-phase={a.phase} data-round={a.round}>
      <header className={styles.top}>
        <div className={styles.day}>
          <span className={styles.dayHanzi}>玉阶</span>
          <span>
            <strong>Day 30 · The Inner Sect Assessment</strong>
            <span className={styles.sub}>
              Three seats. Layer {gameContent.assessment.minLayer} to stand.
            </span>
          </span>
        </div>
        <ol className={styles.rail}>
          {PHASES.map((p, i) => (
            <li key={p.id} className={i < at ? styles.done : i === at ? styles.now : undefined} data-testid={`phase-${p.id}`}>
              <span className={styles.railHanzi}>{p.hanzi}</span>
              {p.label}
            </li>
          ))}
        </ol>
      </header>

      <div className={a.phase === 'night' ? `${styles.panel} ${styles.scroll}` : styles.panel}>
        <div className={styles.examiner}>
          <Portrait sprite="sprite.examiner_yan" scale={4} className={styles.portrait} />
          <div>
            <h2 className={styles.phaseTitle}>
              {phase.label}: {phase.title}
              {a.phase === 'afternoon' && <span className={styles.round}> · {ROUND_NAME[a.round] ?? ''}</span>}
            </h2>
            <p className={styles.said} data-testid="examiner-line">
              <span className={styles.speaker}>Examiner Yan:</span> “{examinerLine(a, promoted)}”
            </p>
          </div>
        </div>

        <div className={styles.body}>
          {a.phase === 'dawn' && <DawnAudit a={a} />}
          {a.phase === 'morning' && <MorningClimb a={a} />}
          {a.phase === 'afternoon' && <Bracket a={a} />}
          {a.phase === 'night' && <Verdict a={a} ended={view.ended} />}
        </div>

        <footer className={styles.foot}>
          {label ? (
            <button type="button" className={styles.advance} onClick={advance} data-testid="advance-assessment">
              {label} <span className={styles.key}>Enter</span>
            </button>
          ) : view.ended ? (
            <>
              <button type="button" className={styles.advance} onClick={() => setScene('wheel')} data-testid="assessment-wheel">
                Turn the Wheel
              </button>
              <button type="button" className={styles.advance} onClick={() => setScene('title')} data-testid="assessment-title">
                Return to the title
              </button>
            </>
          ) : null}
        </footer>
      </div>
    </section>
  );
}
