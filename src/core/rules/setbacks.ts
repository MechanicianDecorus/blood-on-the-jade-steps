/**
 * @module core/rules/setbacks
 * The `setback` and `cure` effects (docs/04 §6), M1 scope. Gains are scaled by
 * `setback_gain` modifiers (e.g. Iron Stomach ×0.7 toxicity) and rounded; every
 * counter is clamped to its SetbackDef.max. Reaching `SetbackDef.fatalAt` ends
 * the run as `crippled`. Toxicity reaching 100 triggers Toxic Collapse:
 * injury +2, Qi Deviation +1, toxicity reset to 80 (docs/04 §6.3).
 * M4 (`core/setbacks/*`) adds limb rules, Heart-Demon Tribulation and wards.
 */
import { assertNever } from '../assert.ts';
import { TOXICITY_MAX } from '../constants.ts';
import {
  afflictionValue,
  conditionRank,
  firstDamageableMeridian,
  improve,
  worsen,
  worstMeridian,
} from '../character/afflictions.ts';
import type { Meridian, RunSaveState, SetbackKind } from '../schema/index.ts';
import { emit, endRun, type EffectContext } from './context.ts';
import { recordDeed } from '../samsara/deeds.ts';
import { applyModifiers, collectModifiers } from './modifiers.ts';

/** Toxic Collapse (docs/04 §6.3). */
export const TOXIC_COLLAPSE = { resetTo: 80, injury: 2, qiDeviation: 1 } as const;
/** The Pill-Poisoned Orphan's body has survived one collapse already: the first is shrugged off (docs/06 §2.4). */
export const TOXIC_WARD = 'flag.toxic_ward' as const;

export function applySetback(
  draft: RunSaveState,
  ctx: EffectContext,
  kind: SetbackKind,
  amount: number,
  cause: string,
  meridian?: Meridian,
): void {
  if (draft.ended || !(amount > 0)) return;
  const scaled = applyModifiers(amount, collectModifiers(draft, ctx.content), { kind: 'setback_gain', setback: kind });
  const n = Math.max(0, Math.round(scaled));
  if (n === 0) return;
  const def = ctx.content.setbacks.get(kind);
  const a = draft.character.afflictions;
  const raise = (current: number): number => Math.min(def.max, current + n);

  let applied = 0;
  switch (kind) {
    case 'qi_deviation':
      applied = raise(a.qiDeviation) - a.qiDeviation;
      a.qiDeviation += applied;
      break;
    case 'heart_demon':
      applied = raise(a.heartDemon) - a.heartDemon;
      a.heartDemon += applied;
      break;
    case 'injury':
      applied = raise(a.injury) - a.injury;
      a.injury += applied;
      break;
    case 'pill_toxicity':
      applied = raise(a.toxicity) - a.toxicity;
      a.toxicity += applied;
      break;
    case 'impure_foundation': {
      const next = Math.max(0, a.foundationPurity - n);
      applied = a.foundationPurity - next;
      a.foundationPurity = next;
      break;
    }
    case 'meridian_damage': {
      const target = meridian ?? firstDamageableMeridian(draft.character.meridians);
      if (target === null) break;
      const before = draft.character.meridians[target];
      let after = before;
      for (let i = 0; i < n; i++) after = worsen(after);
      draft.character.meridians[target] = after;
      applied = conditionRank(after) - conditionRank(before);
      break;
    }
    default:
      assertNever(kind, 'applySetback');
  }
  if (applied <= 0) return;

  draft.stats.setbacksSuffered += 1;
  emit(ctx, { type: 'setback', setback: kind, amount: applied, cause });

  if (kind === 'pill_toxicity' && a.toxicity >= TOXICITY_MAX && draft.world.flags.includes(TOXIC_WARD)) {
    a.toxicity = TOXIC_COLLAPSE.resetTo;
    draft.world.flags = draft.world.flags.filter((f) => f !== TOXIC_WARD);
  } else if (kind === 'pill_toxicity' && a.toxicity >= TOXICITY_MAX) {
    a.toxicity = TOXIC_COLLAPSE.resetTo;
    applySetback(draft, ctx, 'injury', TOXIC_COLLAPSE.injury, 'toxic collapse');
    applySetback(draft, ctx, 'qi_deviation', TOXIC_COLLAPSE.qiDeviation, 'toxic collapse');
    // Dying of it is a deed the Wheel remembers (Toxic Communion, docs/06 §8.4).
    if (draft.ended) recordDeed(draft, 'toxic_death');
  }
  if (def.fatalAt !== null && afflictionValue(draft.character, kind) >= def.fatalAt) {
    endRun(draft, ctx, 'crippled', `${def.name}: ${cause}`);
  }
}

export function applyCure(
  draft: RunSaveState,
  ctx: EffectContext,
  kind: SetbackKind,
  amount: number,
  meridian?: Meridian,
): void {
  const n = Math.floor(amount);
  if (draft.ended || n <= 0) return;
  const a = draft.character.afflictions;
  let removed = 0;
  switch (kind) {
    case 'qi_deviation':
      removed = Math.min(n, a.qiDeviation);
      a.qiDeviation -= removed;
      break;
    case 'heart_demon':
      removed = Math.min(n, a.heartDemon);
      a.heartDemon -= removed;
      break;
    case 'injury':
      removed = Math.min(n, a.injury);
      a.injury -= removed;
      break;
    case 'pill_toxicity':
      removed = Math.min(n, a.toxicity);
      a.toxicity -= removed;
      break;
    case 'impure_foundation':
      removed = Math.min(n, 100 - a.foundationPurity);
      a.foundationPurity += removed;
      break;
    case 'meridian_damage': {
      const target = meridian ?? worstMeridian(draft.character.meridians);
      if (target === null) break;
      const before = draft.character.meridians[target];
      let after = before;
      for (let i = 0; i < n; i++) after = improve(after);
      draft.character.meridians[target] = after;
      removed = conditionRank(before) - conditionRank(after);
      if (removed > 0) emit(ctx, { type: 'cured', setback: kind, amount: removed, meridian: target });
      return;
    }
    default:
      assertNever(kind, 'applyCure');
  }
  if (removed > 0) emit(ctx, { type: 'cured', setback: kind, amount: removed });
}
