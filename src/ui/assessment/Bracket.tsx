/**
 * @module ui/assessment/Bracket
 * The Afternoon bracket (docs/06 §7.4): the top eight by provisional score,
 * seeded 1v8, 4v5, 2v7, 3v6, then semi-finals and the final, one round per
 * advance. A missing seed is a bye. Rounds not yet drawn show empty frames,
 * so the whole tree is visible from the first round.
 */
import type { PerceivedAssessment } from '../../core/scrutiny/perceiveNarrative.ts';
import type { BracketMatch, Candidate } from '../../core/schema/index.ts';
import { gameContent } from '../store.ts';
import styles from './Assessment.module.css';
import local from './Bracket.module.css';

export const ROUND_NAME: readonly string[] = ['Quarter-finals', 'Semi-finals', 'Final'];
const ROUND_SIZE = [4, 2, 1] as const;

function Seat({ who, match, names }: { who: Candidate | null; match: BracketMatch | null; names: ReadonlyMap<string, string> }) {
  if (!match) return <span className={`${local.seat} ${local.tbd}`}>—</span>;
  if (who === null) return <span className={`${local.seat} ${local.tbd}`}>bye</span>;
  const won = match.winner === who;
  const lost = match.winner !== null && !won;
  const cls = [local.seat, won ? local.won : '', lost ? local.lost : '', who === 'player' ? local.meSeat : ''].filter(Boolean).join(' ');
  return (
    <span className={cls} data-seat={who}>
      {names.get(who) ?? who}
      {won && <span className={local.tick}>✓</span>}
    </span>
  );
}

export function Bracket({ a }: { a: PerceivedAssessment }) {
  const names = new Map(a.candidates.map((c) => [c.candidate as string, c.candidate === 'player' ? `${c.name} (you)` : c.name]));
  const champion = a.bracket.find((m) => m.round === ROUND_NAME.length - 1)?.winner ?? null;
  return (
    <>
      <div className={local.bracket} data-testid="bracket">
        {ROUND_NAME.map((name, r) => {
          const drawn = a.bracket.filter((m) => m.round === r);
          const slots = Array.from({ length: ROUND_SIZE[r] ?? 1 }, (_, i) => drawn[i] ?? null);
          return (
            <div key={name} className={local.roundCol} data-round={r}>
              <h3 className={r === a.round ? `${local.roundName} ${local.roundNow}` : local.roundName}>{name}</h3>
              <div className={local.matches}>
                {slots.map((m, i) => (
                  <div key={i} className={m && (m.a === 'player' || m.b === 'player') ? `${local.match} ${local.myMatch}` : local.match} data-testid="bracket-match">
                    <Seat who={m ? m.a : null} match={m} names={names} />
                    <span className={local.vs}>vs</span>
                    <Seat who={m ? m.b : null} match={m} names={names} />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {champion && (
        <p className={styles.lede} data-testid="champion">
          {names.get(champion) ?? champion} takes the summit. Each win is worth {gameContent.assessment.weights.duelWin} on the score.
        </p>
      )}
    </>
  );
}
