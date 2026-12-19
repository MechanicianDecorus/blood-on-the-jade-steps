/**
 * @module ui/assessment/Standings
 * The morning half of the Assessment screen (docs/06 §7.2–§7.3):
 *   DawnAudit     who stands (Layer IV), the merit the ledgers hold, what the
 *                 audit caught, the endorsements each candidate carries
 *   MorningClimb  the ninety-nine steps, candidate by candidate, the
 *                 disciple's final hold and the Examiner's foundation reading
 */
import type { PerceivedAssessment, PerceivedCandidate } from '../../core/scrutiny/perceiveNarrative.ts';
import { gameContent } from '../store.ts';
import styles from './Assessment.module.css';
import local from './Standings.module.css';

const rowClass = (c: PerceivedCandidate): string | undefined =>
  [c.candidate === 'player' ? styles.me : '', !c.eligible || c.disqualified ? styles.out : ''].filter(Boolean).join(' ') || undefined;

/** "Clean", "Caught ×2 · −120 merit", "Struck from the rolls", "Watches (Layer 3)". */
export function auditText(c: PerceivedCandidate): string {
  const min = gameContent.assessment.minLayer;
  if (!c.eligible) return c.layer >= min ? 'Watches · expelled from the sect' : `Watches · Layer ${c.layer} is not Layer ${min}`;
  if (c.disqualified) return `Struck from the rolls · −${c.penalty} merit`;
  if (c.caught > 0) return `Caught ×${c.caught} · −${c.penalty} merit`;
  return 'Clean';
}

function Name({ c }: { c: PerceivedCandidate }) {
  return (
    <td className={styles.who}>
      {c.name}
      {c.candidate === 'player' && <span className={styles.you}>you</span>}
    </td>
  );
}

export function DawnAudit({ a }: { a: PerceivedAssessment }) {
  const rows = [...a.candidates].sort((x, y) => Number(y.eligible && !y.disqualified) - Number(x.eligible && !x.disqualified) || y.merit - x.merit);
  const standing = rows.filter((c) => c.eligible && !c.disqualified).length;
  return (
    <>
      <p className={styles.lede}>
        {standing} of {rows.length} stand for the Assessment. Forged credits caught by the audit are voided and fined as much again.
      </p>
      <table className={styles.table} data-testid="audit-table">
        <thead>
          <tr>
            <th>Candidate</th>
            <th>Layer</th>
            <th className={styles.numCol}>Merit</th>
            <th>Ledger audit</th>
            <th className={styles.numCol}>Endorsements</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.candidate} className={rowClass(c)} data-candidate={c.candidate}>
              <Name c={c} />
              <td>{c.layer}</td>
              <td className={styles.numCol}>{c.merit}</td>
              <td className={c.caught > 0 ? styles.bad : c.eligible ? styles.good : styles.dim}>{auditText(c)}</td>
              <td className={`${styles.numCol} ${local.seals}`} title={`${c.endorsements} endorsement${c.endorsements === 1 ? '' : 's'}`}>
                {c.endorsements > 0 ? '印'.repeat(Math.min(5, c.endorsements)) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** The Examiner's reading of the disciple's foundation, in words. */
export function foundationText(adjust: number): string {
  if (adjust > 0) return `Pure foundation: +${adjust} to the score`;
  if (adjust < 0) return `Flawed foundation: ${adjust} to the score`;
  return 'Sound foundation: no adjustment';
}

export function MorningClimb({ a }: { a: PerceivedAssessment }) {
  const cfg = gameContent.assessment;
  const climbed = (c: PerceivedCandidate): number => (c.eligible && !c.disqualified ? (c.steps ?? 0) : -1);
  const rows = [...a.candidates].sort((x, y) => climbed(y) - climbed(x) || y.layer - x.layer);
  const me = a.candidates.find((c) => c.candidate === 'player');
  return (
    <>
      <p className={styles.lede}>
        Each step is worth {cfg.weights.step} to the score. Layer, will and a clean foundation carry a disciple up; heart demons and injuries drag one back.
      </p>
      <div className={local.climb} data-testid="climb">
        {rows.map((c) => {
          const climbs = c.eligible && !c.disqualified;
          return (
            <div key={c.candidate} className={`${local.climbRow} ${rowClass(c) ?? ''}`} data-candidate={c.candidate} data-steps={climbs ? (c.steps ?? '') : ''}>
              <span className={local.climbName}>
                {c.name}
                {c.candidate === 'player' && <span className={styles.you}>you</span>}
              </span>
              <span className={local.track}>
                {climbs && <span className={local.stepsFill} style={{ width: `${((c.steps ?? 0) / cfg.steps) * 100}%` }} />}
              </span>
              <span className={styles.numCol}>{climbs ? `${c.steps ?? '—'} / ${cfg.steps}` : 'watches'}</span>
            </div>
          );
        })}
      </div>
      {me && me.eligible && !me.disqualified && (
        <div className={local.reading} data-testid="reading">
          {a.hold && (
            <span>
              Final hold <strong className={local.grade}>{a.hold}</strong> ({cfg.holdBonus[a.hold] >= 0 ? '+' : ''}
              {cfg.holdBonus[a.hold]} steps)
            </span>
          )}
          <span className={me.foundationAdjust < 0 ? styles.bad : me.foundationAdjust > 0 ? styles.good : undefined}>{foundationText(me.foundationAdjust)}</span>
        </div>
      )}
    </>
  );
}
