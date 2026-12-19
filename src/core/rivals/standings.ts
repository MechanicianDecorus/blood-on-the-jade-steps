/**
 * @module core/rivals/standings
 * Projected Assessment standings (docs/06 §7) that the rival simulation reads
 * every slot (docs/03 §5.1) and the balance harness reports. The provisional
 * score is the Day 30 score without duels and endorsements:
 *
 *   score = merit·(net merit, falsified included) + step·steps + layer·layer + foundation
 *   steps = clamp(30 + 6·layer + willpower + ⌊purity/10⌋ − 8·heartDemon − 5·injury, 0, 99)
 *
 * Rivals carry no foundation reading (docs/06 §7.3: no purity value) and a
 * Willpower of 10. Expelled rivals drop out. Ties go to the higher layer,
 * then the higher merit, then the candidate id.
 */
import { afflictionValue } from '../character/afflictions.ts';
import { foundationReading } from '../narrative/assessmentScore.ts';
import { netMerit } from '../run/selectors.ts';
import type { Candidate, ContentDB, RivalState, RunSaveState } from '../schema/index.ts';

export const RIVAL_WILLPOWER = 10;
/** Rivals ascend with no purity bonus or penalty beyond the base +9 a sound foundation gives. */
export const RIVAL_PURITY = 90;

export function projectedSteps(layer: number, willpower: number, purity: number, heartDemon: number, injury: number, max: number): number {
  const raw = 30 + 6 * layer + willpower + Math.floor(purity / 10) - 8 * heartDemon - 5 * injury;
  return Math.min(max, Math.max(0, raw));
}

export function rivalScore(content: ContentDB, r: RivalState): number {
  const cfg = content.assessment;
  const steps = projectedSteps(r.layer, RIVAL_WILLPOWER, RIVAL_PURITY, 0, r.injury, cfg.steps);
  return cfg.weights.merit * (r.merit + r.falsifiedMerit) + cfg.weights.step * steps + cfg.weights.layer * r.layer;
}

export function playerScore(run: RunSaveState, content: ContentDB): number {
  const cfg = content.assessment;
  const ch = run.character;
  // Heart Demon counts in stages reached (Whispers = 1, …).
  const demonValue = afflictionValue(ch, 'heart_demon');
  const demon = demonValue > 0 ? (content.setbacks.find('heart_demon')?.stages.filter((s) => demonValue >= s.atLeast).length ?? 0) : 0;
  const steps = projectedSteps(
    ch.cultivation.layer,
    ch.attributes.willpower,
    ch.afflictions.foundationPurity,
    demon,
    ch.afflictions.injury,
    cfg.steps,
  );
  return (
    cfg.weights.merit * netMerit(run.merit) +
    cfg.weights.step * steps +
    cfg.weights.layer * ch.cultivation.layer +
    foundationReading(ch.afflictions.foundationPurity, cfg.foundation)
  );
}

export interface Standing {
  readonly candidate: Candidate;
  readonly score: number;
  readonly layer: number;
  readonly merit: number;
}

export function projectedStandings(run: RunSaveState, content: ContentDB): Standing[] {
  const rows: Standing[] = [
    {
      candidate: 'player',
      score: playerScore(run, content),
      layer: run.character.cultivation.layer,
      merit: netMerit(run.merit),
    },
  ];
  for (const r of Object.values(run.rivals)) {
    if (r.expelled) continue;
    rows.push({ candidate: r.id, score: rivalScore(content, r), layer: r.layer, merit: r.merit + r.falsifiedMerit });
  }
  return rows.sort(
    (a, b) => b.score - a.score || b.layer - a.layer || b.merit - a.merit || (a.candidate < b.candidate ? -1 : 1),
  );
}

/** 1-based projected rank, or 0 when the candidate is out of the running. */
export function rankOf(standings: readonly Standing[], candidate: Candidate): number {
  return standings.findIndex((s) => s.candidate === candidate) + 1;
}
