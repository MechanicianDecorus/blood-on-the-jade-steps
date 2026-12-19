/**
 * @module ui/assessment/Verdict
 * The Night verdict scroll (docs/06 §7.5): every candidate ranked, each score
 * broken into its parts (merit, steps, duel wins, layer, endorsements and the
 * foundation reading), the three promoted under the Inner Sect seal, and the
 * run's end as the scroll records it.
 */
import type { PerceivedAssessment } from '../../core/scrutiny/perceiveNarrative.ts';
import type { RunEndRecord } from '../../core/schema/index.ts';
import { gameContent } from '../store.ts';
import styles from './Assessment.module.css';

const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export function Verdict({ a, ended }: { a: PerceivedAssessment; ended: RunEndRecord | null }) {
  const result = a.result;
  if (!result) return null;
  const w = gameContent.assessment.weights;
  const names = new Map(a.candidates.map((c) => [c.candidate as string, c.name]));
  const promoted = result.promoted.includes('player');
  return (
    <>
      <p className={promoted ? `${styles.outcome} ${styles.good}` : `${styles.outcome} ${styles.bad}`} data-testid="verdict-outcome" data-rank={result.playerRank}>
        {ended?.cause ?? `You ranked ${ordinal(result.playerRank)} of ${result.entries.length}.`}
      </p>
      <table className={`${styles.table} ${styles.verdict}`} data-testid="verdict">
        <thead>
          <tr>
            <th />
            <th>Candidate</th>
            <th className={styles.numCol}>Merit</th>
            <th className={styles.numCol}>Steps ×{w.step}</th>
            <th className={styles.numCol}>Wins ×{w.duelWin}</th>
            <th className={styles.numCol}>Layer ×{w.layer}</th>
            <th className={styles.numCol}>Seals ×{w.endorsement}</th>
            <th className={styles.numCol}>Foundation</th>
            <th className={styles.numCol}>Score</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {result.entries.map((e, i) => {
            const seat = result.promoted.includes(e.candidate);
            const out = !e.eligible || e.disqualified;
            const cls = [e.candidate === 'player' ? styles.me : '', out ? styles.out : '', seat ? styles.seated : ''].filter(Boolean).join(' ');
            return (
              <tr key={e.candidate} className={cls || undefined} data-candidate={e.candidate} data-score={e.score}>
                <td className={styles.rankCell}>{out ? '' : i + 1}</td>
                <td className={styles.who}>
                  {names.get(e.candidate) ?? e.candidate}
                  {e.candidate === 'player' && <span className={styles.you}>you</span>}
                </td>
                <td className={styles.numCol}>{e.merit}</td>
                <td className={styles.numCol}>{e.steps}</td>
                <td className={styles.numCol}>{e.duelWins}</td>
                <td className={styles.numCol}>{e.layer}</td>
                <td className={styles.numCol}>{e.endorsements}</td>
                <td className={styles.numCol}>{signed(e.foundationAdjust)}</td>
                <td className={`${styles.numCol} ${styles.score}`}>{out ? '—' : e.score}</td>
                <td>
                  {seat ? (
                    <span className={styles.seal} title="A seat in the Inner Sect">
                      内门
                    </span>
                  ) : e.disqualified ? (
                    <span className={styles.struck}>Expelled</span>
                  ) : !e.eligible ? (
                    <span className={styles.dim}>Watched</span>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
