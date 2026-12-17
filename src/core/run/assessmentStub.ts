/**
 * @module core/run/assessmentStub
 * M1 stand-in for the Day 30 Inner Sect Assessment (docs/06 §7; the real one is
 * M6). At slot ASSESSMENT_FIRST_SLOT the player alone is judged:
 *
 *   promoted       layer ≥ assessment.minLayer AND net merit ≥ M1_STUB_MERIT_CUTOFF
 *   missed_cutoff  otherwise
 *
 * The recorded AssessmentResult scores the player with the real weights for the
 * parts M1 simulates (merit, layer, foundation reading); steps, duels and
 * endorsements are 0 until M6.
 */
import { endRun, type EffectContext } from '../rules/context.ts';
import type { AssessmentConfig, AssessmentEntry, AssessmentResult, RunSaveState } from '../schema/index.ts';
import { netMerit } from './selectors.ts';

/** Net merit a stubbed candidate needs. M6 replaces it with the ranked verdict. */
export const M1_STUB_MERIT_CUTOFF = 400;

/** The Examiner's foundation reading (docs/06 §7.3). */
export function foundationAdjust(purity: number, cfg: AssessmentConfig['foundation']): number {
  if (purity < cfg.penaltyBelow) return cfg.penalty;
  if (purity >= cfg.bonusAtLeast) return cfg.bonus;
  return 0;
}

export function runStubAssessment(draft: RunSaveState, ctx: EffectContext): void {
  if (draft.ended) return;
  const cfg = ctx.content.assessment;
  const layer = draft.character.cultivation.layer;
  const merit = netMerit(draft.merit);
  const adjust = foundationAdjust(draft.character.afflictions.foundationPurity, cfg.foundation);
  const eligible = layer >= cfg.minLayer;
  const promoted = eligible && merit >= M1_STUB_MERIT_CUTOFF;
  const entry: AssessmentEntry = {
    candidate: 'player',
    merit,
    steps: 0,
    duelWins: 0,
    layer,
    endorsements: 0,
    foundationAdjust: adjust,
    disqualified: !eligible,
    score: cfg.weights.merit * merit + cfg.weights.layer * layer + adjust,
  };
  const result: AssessmentResult = { entries: [entry], promoted: promoted ? ['player'] : [], playerRank: 1 };
  endRun(
    draft,
    ctx,
    promoted ? 'promoted' : 'missed_cutoff',
    promoted
      ? `M1 stub Assessment: Layer ${layer}, ${merit} net merit`
      : eligible
        ? `M1 stub Assessment: ${merit} net merit is below ${M1_STUB_MERIT_CUTOFF}`
        : `M1 stub Assessment: Layer ${layer} is below Layer ${cfg.minLayer}`,
    result,
  );
}
