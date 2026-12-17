/**
 * @module core/run/minigameStub
 * Minigame sessions in M1 (docs/04 §3; the real sims replay input logs in M4).
 * Committing sets `run.pending` with a session seed drawn from the 'minigame'
 * stream; `auto_resolve_minigame` derives a stub score from that seed alone, so
 * the outcome is fixed the moment the slot is committed.
 *
 * Qi Gathering yield: base[grade] × moon × Dawn × weather × Qi-pill; the
 * `cultivation` effect then applies root speed, toxicity and modifiers. An F has
 * a chance to have been a greedy catastrophe: Qi Deviation +1 (+2 at full moon).
 *
 * Breakthrough (Meridian Circulation, docs/04 §7): tier = clamp(1 + ⌊layer/3⌋ +
 * root delta + (purity < 60) − pill delta, 1, 5). Any passing grade breaks
 * through (HP/Qi refilled; S purity +2; C purity −10). F: Qi Deviation +1,
 * progress −20% of the threshold, and below 30 purity a random meridian strains.
 */
import { moonPhaseOf } from '../calendar/time.ts';
import { Rng } from '../rng/prng.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { breakThrough } from '../rules/cultivation.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { restoreVitals } from '../rules/vitals.ts';
import type {
  ContentDB,
  Effect,
  Grade,
  GradeThresholds,
  MinigameContext,
  MinigameKind,
  RngState,
  RunSaveState,
  SlotActivity,
} from '../schema/index.ts';
import { MERIDIANS } from '../schema/index.ts';
import { endSlot } from './pipeline.ts';
import { currentDay, currentTimeSlot, layerDef, todayWeather } from './selectors.ts';
import {
  BREAKTHROUGH_FAIL_PROGRESS_LOSS,
  BREAKTHROUGH_PURITY,
  GRADE_ORDER,
  MOON_CULTIVATION,
  QI_GATHERING_BASE,
  QI_PILL,
  STUB_CATASTROPHE_CHANCE,
  STUB_SCORE,
  slotCultivation,
  weatherCultivation,
} from './yields.ts';

export function qiGatheringTier(layer: number): number {
  return Math.min(5, 1 + Math.floor((layer - 1) / 2));
}

export function breakthroughTier(run: RunSaveState, content: ContentDB): number {
  const ch = run.character;
  const rootDelta = content.roots.find(ch.root.def)?.breakthroughTierDelta ?? 0;
  const impure = ch.afflictions.foundationPurity < 60 ? 1 : 0;
  const pillDelta = 0; // Foundation / Breakthrough Pills in the belt (M4).
  return Math.min(5, Math.max(1, 1 + Math.floor(ch.cultivation.layer / 3) + rootDelta + impure - pillDelta));
}

export function gradeFor(score: number, grades: GradeThresholds): Grade {
  if (score >= grades.S) return 'S';
  if (score >= grades.A) return 'A';
  if (score >= grades.B) return 'B';
  if (score >= grades.C) return 'C';
  return 'F';
}

export function stubScore(rng: Rng, tier: number): number {
  const s = STUB_SCORE.floor + STUB_SCORE.spread * rng.float() - STUB_SCORE.perTier * (tier - 1);
  return Math.min(1, Math.max(0, s));
}

export function startMinigame(
  draft: RunSaveState,
  ctx: EffectContext,
  activity: SlotActivity,
  minigame: MinigameKind,
  tier: number,
  context: MinigameContext,
): void {
  const seed = roll(draft, 'minigame', (rng): RngState => {
    const words: [number, number, number, number] = [rng.nextU32(), rng.nextU32(), rng.nextU32(), rng.nextU32()];
    if (words.every((w) => w === 0)) words[0] = 1;
    return words;
  });
  draft.pending = { kind: 'minigame', activity, minigame, tier, seed, context };
  emit(ctx, { type: 'minigame_started', minigame, tier });
}

function recordBestGrade(draft: RunSaveState, kind: MinigameKind, grade: Grade): void {
  const best = draft.stats.bestGrades[kind];
  if (best === null || GRADE_ORDER.indexOf(grade) > GRADE_ORDER.indexOf(best)) draft.stats.bestGrades[kind] = grade;
}

function resolveQiGathering(draft: RunSaveState, ctx: EffectContext, grade: Grade, rng: Rng): void {
  const catastrophic = grade === 'F' && rng.chance(STUB_CATASTROPHE_CHANCE);
  emit(ctx, { type: 'minigame_resolved', minigame: 'qi_gathering', grade, catastrophic });
  const moon = moonPhaseOf(currentDay(draft));
  const pill = draft.world.flags.includes(QI_PILL.flag);
  const amount =
    QI_GATHERING_BASE[grade] *
    MOON_CULTIVATION[moon] *
    slotCultivation(currentTimeSlot(draft)) *
    weatherCultivation(todayWeather(draft), draft.character.root) *
    (pill ? QI_PILL.mult : 1);
  const effects: Effect[] = [{ kind: 'cultivation', amount }];
  if (pill) effects.push({ kind: 'clear_flag', flag: QI_PILL.flag });
  if (catastrophic)
    effects.push({ kind: 'setback', setback: 'qi_deviation', amount: moon === 'full' ? 2 : 1, cause: 'Deep Draw backlash' });
  applyEffectsTo(draft, effects, ctx);
}

function resolveBreakthrough(draft: RunSaveState, ctx: EffectContext, grade: Grade, rng: Rng): void {
  const failed = grade === 'F';
  emit(ctx, { type: 'minigame_resolved', minigame: 'meridian_circulation', grade, catastrophic: failed });
  if (!failed) {
    breakThrough(draft, ctx);
    if (grade === 'S')
      applyEffectsTo(draft, [{ kind: 'cure', setback: 'impure_foundation', amount: BREAKTHROUGH_PURITY.perfect }], ctx);
    if (grade === 'C')
      applyEffectsTo(
        draft,
        [{ kind: 'setback', setback: 'impure_foundation', amount: BREAKTHROUGH_PURITY.rushed, cause: 'a rushed foundation' }],
        ctx,
      );
    restoreVitals(draft, ctx.content);
    return;
  }
  const threshold = layerDef(ctx.content, draft.character.cultivation.layer).progressToNext;
  const effects: Effect[] = [
    { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'failed breakthrough' },
    { kind: 'cultivation', amount: -Math.round(threshold * BREAKTHROUGH_FAIL_PROGRESS_LOSS) },
  ];
  if (draft.character.afflictions.foundationPurity < BREAKTHROUGH_PURITY.crumblingBelow)
    effects.push({ kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: rng.pick(MERIDIANS), cause: 'failed breakthrough' });
  applyEffectsTo(draft, effects, ctx);
}

/** `auto_resolve_minigame`: resolve the pending session from its seed, then end the slot. */
export function autoResolveMinigame(draft: RunSaveState, ctx: EffectContext): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'minigame') return 'no minigame in progress';
  if (p.minigame === 'inheritance_trial') return 'the Inheritance Trial arrives in M7';
  const def = ctx.content.minigames.get(p.minigame);
  const rng = Rng.fromState(p.seed);
  const grade = gradeFor(stubScore(rng, p.tier), def.grades);
  draft.pending = null;
  recordBestGrade(draft, p.minigame, grade);
  if (p.context.kind === 'qi_gathering') resolveQiGathering(draft, ctx, grade, rng);
  else if (p.context.kind === 'meridian_circulation' && p.context.purpose === 'breakthrough')
    resolveBreakthrough(draft, ctx, grade, rng);
  else emit(ctx, { type: 'minigame_resolved', minigame: p.minigame, grade, catastrophic: false });
  endSlot(draft, ctx, p.activity);
  return null;
}
