/**
 * @module core/narrative/assessment
 * The Day 30 Inner Sect Assessment (docs/06 §7) for the disciple AND every
 * rival. Day 30's four slots are its four phases; `advance_assessment` moves
 * from one to the next (the calendar follows, the rivals no longer act).
 *
 *   Dawn       (slot 116, opened by endSlot) eligibility, endorsements and the
 *              ledger audit, one 'world' roll per falsified entry. A catch voids
 *              the falsified merit and fines as much again; caught with ≥ 100
 *              forged merit is disqualification: for the disciple the rest of the
 *              day resolves without them and the run ends `expelled`
 *   Morning    the Jade Steps: every candidate's climb; a competing disciple
 *              plays the final hold (Body Tempering, holds only); then the
 *              Examiner's foundation reading
 *   Afternoon  the top eight by provisional score, seeded 1v8, 4v5, 2v7, 3v6;
 *              one round per advance. The disciple's matches are real
 *              non-lethal duels in `assessment.arena`; rival matches use the spar
 *              resolver on the 'rivals' stream. A missing seed is a bye (no win)
 *   Night      the verdict: top `seats` promoted; the run ends `promoted` or
 *              `missed_cutoff` with the AssessmentResult on its end record
 *
 * An ineligible disciple watches: the same day runs, they hold no seat in it.
 */
import { advanceCalendar, nextSlot } from '../calendar/advance.ts';
import { RIVAL_RULES } from '../rivals/simulate.ts';
import { RIVAL_PURITY, RIVAL_WILLPOWER } from '../rivals/standings.ts';
import { emit, endRun, roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { restoreVitals } from '../rules/vitals.ts';
import { startBattle } from '../run/battle.ts';
import { startMinigame } from '../run/minigames.ts';
import { netMerit } from '../run/selectors.ts';
import type { AssessmentCandidateState, AssessmentState, Candidate, EncounterId, RunSaveState } from '../schema/index.ts';
import { resolveSchedules } from '../world/schedules.ts';
import { playerCandidate, playerSteps } from './assessmentHooks.ts';
import {
  BRACKET_ROUNDS,
  ascentSteps,
  auditChance,
  competing,
  foundationReading,
  nextRound,
  rankEntries,
  rivalAuditEntries,
  seedBracket,
  toEntry,
} from './assessmentScore.ts';
import { playerEndorsements, rivalEndorsements } from './endorsements.ts';

/** Set when the Stewardry's books were exposed (quest `ledger_of_lies`): the audit looks harder. */
export const STEWARDRY_EXPOSED = 'flag.stewardry_exposed' as const;
export const LEDGER_BUYER = 'fate.ledger_buyer' as const;
export const STEWARD = 'npc.steward_pang' as const;
/** The final hold is played at the top tier of the Body Tempering ladder (docs/06 §7.3). */
export const ASCENT_TIER = 3;

/** Dawn of Day 30 (endSlot): the Assessment opens. */
export function beginAssessment(draft: RunSaveState, ctx: EffectContext): void {
  if (draft.ended || draft.assessment) return;
  const cfg = ctx.content.assessment;
  const whistleblown = draft.world.flags.includes(STEWARDRY_EXPOSED);
  const layer = draft.character.cultivation.layer;
  const candidates: AssessmentCandidateState[] = [
    {
      candidate: 'player',
      eligible: layer >= cfg.minLayer,
      layer,
      merit: netMerit(draft.merit),
      falsified: draft.merit.falsified,
      entries: draft.merit.ledger.filter((e) => e.falsified && e.delta > 0).length,
      caught: 0,
      penalty: 0,
      disqualified: false,
      steps: null,
      foundationAdjust: 0,
      endorsements: playerEndorsements(draft, ctx.content),
      duelWins: 0,
    },
  ];
  for (const def of ctx.content.rivals.all) {
    const r = draft.rivals[def.id];
    if (!r) continue;
    candidates.push({
      candidate: def.id,
      eligible: r.layer >= cfg.minLayer && !r.expelled,
      layer: r.layer,
      merit: r.merit + r.falsifiedMerit,
      falsified: r.falsifiedMerit,
      entries: rivalAuditEntries(cfg, r.falsifiedMerit),
      caught: 0,
      penalty: 0,
      disqualified: false,
      steps: null,
      foundationAdjust: 0,
      endorsements: rivalEndorsements(draft, ctx.content, def.id),
      duelWins: 0,
    });
  }
  draft.assessment = { phase: 'dawn', candidates, hold: null, bracket: [], round: 0, duel: null, result: null };

  // The ledger audit (docs/06 §7.2).
  for (const c of candidates) {
    if (!c.eligible || c.entries === 0) continue;
    const mine = c.candidate === 'player';
    const p = auditChance(cfg, {
      ledgerBuyer: mine && draft.character.fateTags.includes(LEDGER_BUYER),
      whistleblown,
      favorsOwed: mine ? (draft.social.favors[STEWARD] ?? 0) : 0,
    });
    c.caught = roll(draft, 'world', (rng) => {
      let n = 0;
      for (let i = 0; i < c.entries; i++) if (rng.chance(p)) n += 1;
      return n;
    });
    if (c.caught === 0) continue;
    c.penalty = 2 * c.falsified;
    c.merit -= c.penalty;
    c.disqualified = c.falsified >= cfg.audit.expelAt;
  }
  emit(ctx, { type: 'assessment', phase: 'dawn', round: 0 });
  // Caught with a forged book: the day goes on without the disciple.
  if (playerCandidate(draft)?.disqualified) while (!draft.ended && advanceAssessment(draft, ctx) === null);
}

function moveTo(draft: RunSaveState, ctx: EffectContext, a: AssessmentState, phase: AssessmentState['phase']): void {
  const step = nextSlot(draft.calendar.slot);
  advanceCalendar(draft, step);
  resolveSchedules(draft, ctx.content);
  emit(ctx, { type: 'slot_advanced', from: step.from, to: step.to, day: step.day, timeSlot: step.timeSlot });
  a.phase = phase;
}

/** `advance_assessment`: on to the next phase (or the next round of the bracket). */
export function advanceAssessment(draft: RunSaveState, ctx: EffectContext): string | null {
  const a = draft.assessment;
  if (!a) return 'the Assessment has not begun';
  if (a.result) return 'the verdict is already read';
  if (a.duel !== null) return 'finish your duel first';
  switch (a.phase) {
    case 'dawn':
      morning(draft, ctx, a);
      return null;
    case 'morning': {
      const me = playerCandidate(draft);
      if (me && competing(me) && me.steps === null) return 'climb the steps first';
      moveTo(draft, ctx, a, 'afternoon');
      seed(draft, ctx, a);
      return null;
    }
    case 'afternoon':
      if (a.round + 1 < BRACKET_ROUNDS) {
        const prev = a.bracket.filter((m) => m.round === a.round);
        a.round += 1;
        a.bracket.push(...nextRound(prev, a.round));
        playRound(draft, ctx, a);
      } else night(draft, ctx, a);
      return null;
    default:
      return 'the verdict is already read';
  }
}

function morning(draft: RunSaveState, ctx: EffectContext, a: AssessmentState): void {
  const cfg = ctx.content.assessment;
  moveTo(draft, ctx, a, 'morning');
  for (const c of a.candidates) {
    if (c.candidate === 'player') {
      c.foundationAdjust = foundationReading(draft.character.afflictions.foundationPurity, cfg.foundation);
      continue;
    }
    const r = draft.rivals[c.candidate];
    c.steps = ascentSteps(cfg, { layer: c.layer, willpower: RIVAL_WILLPOWER, purity: RIVAL_PURITY, heartDemon: 0, injury: r?.injury ?? 0, hold: null });
  }
  emit(ctx, { type: 'assessment', phase: 'morning', round: 0 });
  const me = playerCandidate(draft);
  if (!me) return;
  if (!competing(me)) {
    me.steps = playerSteps(draft, ctx.content, null);
    return;
  }
  startMinigame(draft, ctx, 'cultivate', 'body_tempering', ASCENT_TIER, {
    kind: 'body_tempering',
    chore: null,
    ascent: true,
  });
}

function seed(draft: RunSaveState, ctx: EffectContext, a: AssessmentState): void {
  const cfg = ctx.content.assessment;
  const provisional = rankEntries(a.candidates.filter(competing).map((c) => toEntry(cfg, c, false)));
  const seeds = provisional.slice(0, cfg.bracketSize).map((e) => e.candidate);
  a.round = 0;
  a.bracket = seedBracket(seeds);
  emit(ctx, { type: 'assessment', phase: 'afternoon', round: 0 });
  playRound(draft, ctx, a);
}

/** Every match of the current round: byes pass, rivals spar, the disciple duels for real. */
function playRound(draft: RunSaveState, ctx: EffectContext, a: AssessmentState): void {
  if (a.round > 0) emit(ctx, { type: 'assessment', phase: 'afternoon', round: a.round });
  a.bracket.forEach((m, i) => {
    if (m.round !== a.round || m.winner !== null) return;
    if (m.a === null || m.b === null) {
      m.winner = m.a ?? m.b;
      return;
    }
    if (m.a === 'player' || m.b === 'player') {
      const rival = m.a === 'player' ? m.b : m.a;
      const enc = duelEncounter(ctx, rival);
      if (enc) {
        a.duel = i;
        restoreVitals(draft, ctx.content);
        startBattle(draft, ctx, enc, (effects) => applyEffectsTo(draft, effects, ctx));
        return;
      }
    }
    win(a, m, sparWinner(draft, a, m.a, m.b));
  });
}

function win(a: AssessmentState, m: AssessmentState['bracket'][number], winner: Candidate): void {
  m.winner = winner;
  const c = a.candidates.find((x) => x.candidate === winner);
  if (c) c.duelWins += 1;
}

/** The disciple's sanctioned duel with `rival` on the summit. */
function duelEncounter(ctx: EffectContext, rival: Candidate): EncounterId | null {
  const def = ctx.content.rivals.find(rival);
  if (!def) return null;
  const enc = ctx.content.encounters.all.find((e) => e.context === 'assessment' && e.enemies.some((s) => s.enemy === def.combatant));
  return enc ? enc.id : null;
}

/** docs/03 §5.2: p(a) = clamp(0.5 + 0.08·(layer a − layer b), 0.1, 0.9). */
function sparWinner(draft: RunSaveState, a: AssessmentState, x: Candidate, y: Candidate): Candidate {
  const lx = a.candidates.find((c) => c.candidate === x)?.layer ?? 1;
  const ly = a.candidates.find((c) => c.candidate === y)?.layer ?? 1;
  const p = Math.min(0.9, Math.max(0.1, 0.5 + RIVAL_RULES.sparLayerEdge * (lx - ly)));
  return roll(draft, 'rivals', (rng) => rng.chance(p)) ? x : y;
}

function night(draft: RunSaveState, ctx: EffectContext, a: AssessmentState): void {
  const cfg = ctx.content.assessment;
  moveTo(draft, ctx, a, 'night');
  const entries = rankEntries(a.candidates.map((c) => toEntry(cfg, c)));
  const promoted = entries.filter((e) => e.eligible && !e.disqualified).slice(0, cfg.seats).map((e) => e.candidate);
  const playerRank = entries.findIndex((e) => e.candidate === 'player') + 1;
  a.result = { entries, promoted, playerRank };
  emit(ctx, { type: 'assessment', phase: 'night', round: a.round });
  const me = playerCandidate(draft);
  const rank = `${ordinal(playerRank)} of ${entries.length}`;
  if (me?.disqualified) endRun(draft, ctx, 'expelled', `Caught by the Dawn audit with ${me.falsified} forged merit: struck from the rolls`, a.result);
  else if (promoted.includes('player')) endRun(draft, ctx, 'promoted', `Ranked ${rank} on the Jade Steps: a seat in the Inner Sect`, a.result);
  else if (me && !me.eligible) endRun(draft, ctx, 'missed_cutoff', `Watched from below the dais: Layer ${me.layer} is not Layer ${cfg.minLayer}`, a.result);
  else endRun(draft, ctx, 'missed_cutoff', `Ranked ${rank} on the Jade Steps: three seats, and none of them yours`, a.result);
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}
