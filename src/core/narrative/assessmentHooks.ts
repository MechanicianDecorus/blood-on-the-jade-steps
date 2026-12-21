/**
 * @module core/narrative/assessmentHooks
 * Where the Assessment takes back control from an activity it started
 * (core/narrative/assessment.ts): the Morning's final hold (a Body Tempering
 * minigame) and the Afternoon's real duels. Kept apart from assessment.ts so
 * run/minigames.ts and run/battle.ts can call in without an import cycle.
 */
import { afflictionValue } from '../character/afflictions.ts';
import type { EffectContext } from '../rules/context.ts';
import type { AssessmentCandidateState, ContentDB, Grade, RunSaveState } from '../schema/index.ts';
import { ascentSteps } from './assessmentScore.ts';

/** Heart Demon in stages reached (Whispers = 1, …), as the Jade Steps weigh it. */
export function heartDemonStages(run: RunSaveState, content: ContentDB): number {
  const value = afflictionValue(run.character, 'heart_demon');
  if (value <= 0) return 0;
  return content.setbacks.find('heart_demon')?.stages.filter((s) => value >= s.atLeast).length ?? 0;
}

export function playerCandidate(run: RunSaveState): AssessmentCandidateState | undefined {
  return run.assessment?.candidates.find((c) => c.candidate === 'player');
}

/** Ascent steps the disciple's knowledge holds: a remembered climb (Steps Remembered, M7). */
export function rememberedSteps(run: RunSaveState, content: ContentDB): number {
  return run.world.knowledge.reduce((n, k) => n + (content.knowledge.find(k)?.holdBonus ?? 0), 0);
}

/** The disciple's climb, with the final hold's grade (null: no hold was made). */
export function playerSteps(run: RunSaveState, content: ContentDB, hold: Grade | null): number {
  const ch = run.character;
  return ascentSteps(content.assessment, {
    layer: ch.cultivation.layer,
    willpower: ch.attributes.willpower,
    purity: ch.afflictions.foundationPurity,
    heartDemon: heartDemonStages(run, content),
    injury: ch.afflictions.injury,
    hold,
    remembered: rememberedSteps(run, content),
  });
}

/** The final hold climbed without playing it (bots, tests, the impatient): a plain C. */
export const ASCENT_ROUTINE_GRADE: Grade = 'C';

/** True while the Morning's final hold is the pending activity. */
export function isAscent(run: RunSaveState): boolean {
  const p = run.pending;
  return p?.kind === 'minigame' && p.context.kind === 'body_tempering' && p.context.ascent === true;
}

/** The final hold resolved: the disciple's steps are counted. */
export function recordHold(draft: RunSaveState, ctx: EffectContext, grade: Grade): void {
  const a = draft.assessment;
  const me = playerCandidate(draft);
  if (!a || !me) return;
  a.hold = grade;
  me.steps = playerSteps(draft, ctx.content, grade);
}

/** The disciple's duel ended: its match is decided. */
export function recordDuel(draft: RunSaveState, outcome: 'victory' | 'defeat' | 'fled'): boolean {
  const a = draft.assessment;
  if (!a || a.duel === null) return false;
  const match = a.bracket[a.duel];
  a.duel = null;
  if (!match) return true;
  const opponent = match.a === 'player' ? match.b : match.a;
  const winner = outcome === 'victory' ? 'player' : opponent;
  match.winner = winner;
  const c = a.candidates.find((x) => x.candidate === winner);
  if (c) c.duelWins += 1;
  return true;
}
