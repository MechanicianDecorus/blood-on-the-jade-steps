/**
 * @module core/narrative/assessmentScore
 * The Day 30 arithmetic (docs/06 §7), free of run mutation so tests can pin it:
 *
 *   audit chance  max(minChance, base + ledgerBuyer·0.1 + whistleblown·0.2 − 0.15·max(0, favorsOwed))
 *   steps         clamp(30 + 6·layer + willpower + ⌊purity/10⌋ − 8·heartDemon − 5·injury + holdBonus
 *                       + remembered, 0, 99)   (remembered: carried `KnowledgeDef.holdBonus`, M7)
 *   foundation    purity < 50 → −100; purity ≥ 90 → +50; else 0
 *   score         merit·net + step·steps + duelWin·wins + layer·layer + endorsement·n + foundation
 *   ranking       eligible, undisqualified candidates by score, then layer, then net
 *                 merit, then id; the ineligible and disqualified follow, unranked
 *   bracket       the top `bracketSize` by provisional score seeded 1v8, 4v5, 2v7, 3v6
 */
import type { AssessmentCandidateState, AssessmentConfig, AssessmentEntry, BracketMatch, Candidate, Grade } from '../schema/index.ts';

export interface AuditFactors {
  readonly ledgerBuyer: boolean;
  readonly whistleblown: boolean;
  readonly favorsOwed: number;
}

export function auditChance(cfg: AssessmentConfig, f: AuditFactors): number {
  const a = cfg.audit;
  const p =
    cfg.auditBaseChance +
    (f.ledgerBuyer ? a.ledgerBuyerBonus : 0) +
    (f.whistleblown ? a.whistleblowerBonus : 0) -
    a.perFavorOwed * Math.max(0, f.favorsOwed);
  return Math.max(a.minChance, Math.min(1, p));
}

/** Rivals' falsified merit is audited in `rivalEntry`-sized entries, rounded up. */
export function rivalAuditEntries(cfg: AssessmentConfig, falsified: number): number {
  return falsified > 0 ? Math.ceil(falsified / cfg.audit.rivalEntry) : 0;
}

export interface StepFactors {
  readonly layer: number;
  readonly willpower: number;
  readonly purity: number;
  /** Heart Demon stages reached (Whispers = 1, …). */
  readonly heartDemon: number;
  readonly injury: number;
  readonly hold: Grade | null;
  /** Steps a carried memory of the climb holds (Steps Remembered, docs/06 §8.4); 0 by default. */
  readonly remembered?: number;
}

export function ascentSteps(cfg: AssessmentConfig, f: StepFactors): number {
  const hold = f.hold === null ? 0 : cfg.holdBonus[f.hold];
  const raw = 30 + 6 * f.layer + f.willpower + Math.floor(f.purity / 10) - 8 * f.heartDemon - 5 * f.injury + hold + (f.remembered ?? 0);
  return Math.min(cfg.steps, Math.max(0, raw));
}

export function foundationReading(purity: number, cfg: AssessmentConfig['foundation']): number {
  if (purity < cfg.penaltyBelow) return cfg.penalty;
  if (purity >= cfg.bonusAtLeast) return cfg.bonus;
  return 0;
}

export interface ScoreParts {
  readonly merit: number;
  readonly steps: number;
  readonly duelWins: number;
  readonly layer: number;
  readonly endorsements: number;
  readonly foundationAdjust: number;
}

export function assessmentScore(cfg: AssessmentConfig, p: ScoreParts): number {
  const w = cfg.weights;
  return w.merit * p.merit + w.step * p.steps + w.duelWin * p.duelWins + w.layer * p.layer + w.endorsement * p.endorsements + p.foundationAdjust;
}

export const competing = (c: AssessmentCandidateState): boolean => c.eligible && !c.disqualified;

export function toEntry(cfg: AssessmentConfig, c: AssessmentCandidateState, duels = true): AssessmentEntry {
  const parts: ScoreParts = {
    merit: c.merit,
    steps: c.steps ?? 0,
    duelWins: duels ? c.duelWins : 0,
    layer: c.layer,
    endorsements: c.endorsements,
    foundationAdjust: c.foundationAdjust,
  };
  return { candidate: c.candidate, ...parts, eligible: c.eligible, disqualified: c.disqualified, score: assessmentScore(cfg, parts) };
}

/** Competing candidates first (score, layer, merit, id), then everyone else in the same order. */
export function rankEntries(entries: readonly AssessmentEntry[]): AssessmentEntry[] {
  const order = (a: AssessmentEntry, b: AssessmentEntry): number =>
    b.score - a.score || b.layer - a.layer || b.merit - a.merit || (a.candidate < b.candidate ? -1 : a.candidate > b.candidate ? 1 : 0);
  const live = (e: AssessmentEntry): boolean => e.eligible && !e.disqualified;
  return [...entries.filter(live).sort(order), ...entries.filter((e) => !live(e)).sort(order)];
}

/** Seed order of an 8-bracket, so the halves meet only in the final. */
const SEED_PAIRS: readonly (readonly [number, number])[] = [
  [0, 7],
  [3, 4],
  [1, 6],
  [2, 5],
];

/** Round-0 matches for `seeds` (best first); a missing seed is a bye. */
export function seedBracket(seeds: readonly Candidate[]): BracketMatch[] {
  return SEED_PAIRS.map(([i, j]) => ({ round: 0, a: seeds[i] ?? null, b: seeds[j] ?? null, winner: null }));
}

/** The next round's matches from the previous round's winners (pairs in order). */
export function nextRound(prev: readonly BracketMatch[], round: number): BracketMatch[] {
  const out: BracketMatch[] = [];
  for (let i = 0; i + 1 < prev.length; i += 2)
    out.push({ round, a: prev[i]?.winner ?? null, b: prev[i + 1]?.winner ?? null, winner: null });
  return out;
}

export const BRACKET_ROUNDS = 3;
