/**
 * @module core/run/minigames
 * Minigame sessions in a run (docs/04 §3). Committing an activity sets
 * `run.pending` with a session seed drawn from the 'minigame' stream; while it
 * is pending only resolution commands are accepted, so the inventory and the
 * afflictions a session froze when it opened cannot change underneath it.
 *
 *   resolve_minigame       replays the player's input log from that seed
 *                          (core/minigames/session.ts): the grade the UI showed
 *                          is the grade the run gets (risk R3, docs/08)
 *   auto_resolve_minigame  the Practiced Routine (docs/04 §3.4): once a grade of
 *                          `autoResolve.requiresBest` was played at this tier or
 *                          higher (`stats.practiced`), take `autoResolve.yields`
 *                          without playing: never a catastrophe, never an S-perk
 *
 * Tiers (docs/04 §3.3, §7):
 *   Qi Gathering          1 + ⌊(layer − 1) / 2⌋
 *   Body Tempering        1 + temperingStage
 *   Pill Refining         RecipeDef.tier
 *   Meridian (clear)      targeted meridians, +1 if any is blocked
 *   Meridian (breakthrough) 1 + ⌊layer / 3⌋ + root delta + (purity < 60) − breakthrough aid
 *   Scripture Study       manual tier: cracked/mortal 1, low 2, mid 3, peak 4
 * All clamped to 1–5. The Inheritance Trial (since M7) is a session too: its
 * verdict goes to core/qiyu/inheritance.ts, and it can never be auto-resolved.
 */
import { ASCENT_ROUTINE_GRADE, isAscent, recordHold } from '../narrative/assessmentHooks.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { GRADE_ORDER, gradeAtLeast } from '../minigames/framework.ts';
import { replaySession, routineResult } from '../minigames/session.ts';
import { finishTrial } from '../qiyu/inheritance.ts';
import { noteStudied } from '../samsara/deeds.ts';
import type {
  ContentDB,
  Grade,
  ItemInstance,
  Meridian,
  MinigameContext,
  MinigameInput,
  MinigameKind,
  MinigameResult,
  PendingActivity,
  QualityTier,
  RngState,
  RunSaveState,
  SlotActivity,
} from '../schema/index.ts';
import { endSlot } from './pipeline.ts';

/** The belt tag that makes a breakthrough one tier easier (Foundation Pill, docs/04 §7). */
export const BREAKTHROUGH_AID_TAG = 'breakthrough_aid';

const clampTier = (t: number): number => Math.min(5, Math.max(1, t));

export function qiGatheringTier(layer: number): number {
  return clampTier(1 + Math.floor((layer - 1) / 2));
}

export function temperingTier(stage: number): number {
  return clampTier(1 + stage);
}

/** The first belt item tagged as a breakthrough aid, or null. */
export function breakthroughAid(run: RunSaveState, content: ContentDB): ItemInstance | null {
  for (const id of run.character.loadout.belt) {
    if (id === null) continue;
    const inst = run.inventory.items.find((i) => i.id === id);
    if (inst && content.items.find(inst.def)?.tags.includes(BREAKTHROUGH_AID_TAG)) return inst;
  }
  return null;
}

export function breakthroughTier(run: RunSaveState, content: ContentDB): number {
  const ch = run.character;
  const rootDelta = content.roots.find(ch.root.def)?.breakthroughTierDelta ?? 0;
  const impure = ch.afflictions.foundationPurity < 60 ? 1 : 0;
  const aid = breakthroughAid(run, content) ? 1 : 0;
  return clampTier(1 + Math.floor(ch.cultivation.layer / 3) + rootDelta + impure - aid);
}

export function clearTier(run: RunSaveState, targets: readonly Meridian[]): number {
  const blocked = targets.some((m) => run.character.meridians[m] === 'blocked') ? 1 : 0;
  return clampTier(targets.length + blocked);
}

const MANUAL_TIER: Readonly<Record<QualityTier, number>> = { cracked: 1, mortal: 1, low_spirit: 2, mid_spirit: 3, peak_spirit: 4 };

export function scriptureTier(manualTier: QualityTier): number {
  return MANUAL_TIER[manualTier];
}

export function startMinigame(
  draft: RunSaveState,
  ctx: EffectContext,
  activity: SlotActivity,
  minigame: MinigameKind | 'inheritance_trial',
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

/** Whether the Practiced Routine is open for the pending session. */
export function canAutoResolve(run: RunSaveState): boolean {
  const p = run.pending;
  if (!p || p.kind !== 'minigame' || p.minigame === 'inheritance_trial') return false;
  // The Jade Steps' final hold can always be climbed on legs alone (a plain grade).
  if (isAscent(run)) return true;
  return run.stats.practiced[p.minigame] >= p.tier;
}

function recordGrade(draft: RunSaveState, content: ContentDB, kind: MinigameKind, tier: number, grade: Grade): void {
  const best = draft.stats.bestGrades[kind];
  if (best === null || GRADE_ORDER.indexOf(grade) > GRADE_ORDER.indexOf(best)) draft.stats.bestGrades[kind] = grade;
  const needs = content.minigames.get(kind).autoResolve.requiresBest;
  if (gradeAtLeast(grade, needs) && tier > draft.stats.practiced[kind]) draft.stats.practiced[kind] = tier;
}

function applyResult(
  draft: RunSaveState,
  ctx: EffectContext,
  p: Extract<PendingActivity, { kind: 'minigame' }>,
  result: MinigameResult,
  auto: boolean,
): void {
  draft.pending = null;
  if (!auto && p.minigame !== 'inheritance_trial') recordGrade(draft, ctx.content, p.minigame, p.tier, result.grade);
  emit(ctx, {
    type: 'minigame_resolved',
    minigame: p.minigame,
    grade: result.grade,
    score: result.score,
    catastrophic: result.catastrophic,
    auto,
    summary: result.summary,
  });
  if (p.context.kind === 'body_tempering' && p.context.ascent === true) {
    recordHold(draft, ctx, result.grade);
    return;
  }
  if (p.context.kind === 'inheritance_trial') {
    finishTrial(draft, ctx, p, result);
    return;
  }
  noteStudied(draft, p.context);
  applyEffectsTo(draft, result.effects, ctx);
  endSlot(draft, ctx, p.activity);
}

/** `resolve_minigame`: replay the input log from the pending seed and apply the result. */
export function resolveMinigame(draft: RunSaveState, ctx: EffectContext, inputs: readonly MinigameInput[], endTick: number): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'minigame') return 'no minigame in progress';
  const replay = replaySession(draft, ctx.content, inputs, endTick);
  if (typeof replay === 'string') return replay;
  applyResult(draft, ctx, p, replay.result, false);
  return null;
}

/** `auto_resolve_minigame`: the Practiced Routine. */
export function autoResolveMinigame(draft: RunSaveState, ctx: EffectContext): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'minigame') return 'no minigame in progress';
  if (p.minigame === 'inheritance_trial') return 'the Inheritance Trial cannot be skipped';
  if (!canAutoResolve(draft)) {
    const def = ctx.content.minigames.get(p.minigame);
    return `${def.name} is not yet a practiced routine: earn grade ${def.autoResolve.requiresBest} at tier ${p.tier} or higher first`;
  }
  const result = routineResult(draft, ctx.content, isAscent(draft) ? ASCENT_ROUTINE_GRADE : undefined);
  if (typeof result === 'string') return result;
  applyResult(draft, ctx, p, result, true);
  return null;
}
