/**
 * @module core/qiyu/inheritance
 * A Qiyu in a run (docs/04 §8.2–§8.3), through the one mutation path:
 *
 *   discover          stepping onto a spot tile, or examining its interactable,
 *                     while `canTrigger` holds: status 'triggered', `qiyu_triggered`.
 *                     Finding it is enough for its `echoOnDiscover` (Samsara).
 *   commit_qiyu       kneel at a triggered spot within reach while the window is
 *                     open: the Night is spent on the Inheritance Trial
 *                     (`pending` minigame 'inheritance_trial', activity 'cultivate').
 *   trial verdict     passed → status 'succeeded', `pending` = inheritance_choice;
 *                     failed or abandoned → status 'failed', `onFail`, the slot ends.
 *   choose_inheritance one reward: a manual (learned), a relic (given, bound, worn in a
 *                     free relic slot) or a forbidden art (learned); its own effects;
 *                     `inheritance`; the slot ends.
 */
import { isPlayableSlot } from '../calendar/time.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { Effect, InheritanceReward, MinigameResult, PendingActivity, QiyuDef, QiyuId, RunSaveState } from '../schema/index.ts';
import { endSlot } from '../run/pipeline.ts';
import { startMinigame } from '../run/minigames.ts';
import { atSpot, canKneel, canTrigger, qiyuOfInteractable } from './trigger.ts';

/** The trial's tier: the Inheritance has one difficulty (clues change its params instead). */
export const TRIAL_TIER = 1;

function trigger(draft: RunSaveState, ctx: EffectContext, def: QiyuDef): void {
  if (!canTrigger(draft, def)) return;
  draft.world.qiyu[def.id] = 'triggered';
  emit(ctx, { type: 'qiyu_triggered', qiyu: def.id });
}

/** After a step: standing on a spot tile in an open window finds it. */
export function discoverAtFeet(draft: RunSaveState, ctx: EffectContext): void {
  for (const def of ctx.content.qiyu.all) if (atSpot(draft, def)) trigger(draft, ctx, def);
}

/** After an examine: looking into the spot's interactable in an open window finds it. */
export function discoverByExamine(draft: RunSaveState, ctx: EffectContext, interactable: string): void {
  const def = qiyuOfInteractable(ctx.content, interactable);
  if (def) trigger(draft, ctx, def);
}

/** `commit_qiyu`: kneel at the spot and spend the slot on the trial. */
export function commitQiyu(draft: RunSaveState, ctx: EffectContext, qiyu: QiyuId): string | null {
  const def = typeof qiyu === 'string' ? ctx.content.qiyu.find(qiyu) : undefined;
  if (!def) return 'there is no such place';
  if (!isPlayableSlot(draft.calendar.slot)) return 'the month has run out';
  const status = draft.world.qiyu[def.id];
  if (status === 'succeeded') return `the ${def.name} has already chosen you`;
  if (status === 'failed') return 'the pool is dark to you in this life';
  if (status !== 'triggered') return 'you have found nothing here to kneel to';
  if (!canKneel(draft, def)) return 'the pool is only a pool tonight';
  startMinigame(draft, ctx, 'cultivate', 'inheritance_trial', TRIAL_TIER, { kind: 'inheritance_trial', qiyu: def.id });
  return null;
}

/** The trial's verdict, applied when its session resolves (core/run/minigames.ts). */
export function finishTrial(
  draft: RunSaveState,
  ctx: EffectContext,
  p: Extract<PendingActivity, { kind: 'minigame' }>,
  result: MinigameResult,
): void {
  if (p.context.kind !== 'inheritance_trial') return;
  const def = ctx.content.qiyu.get(p.context.qiyu);
  if (result.grade !== 'F') {
    draft.world.qiyu[def.id] = 'succeeded';
    draft.pending = { kind: 'inheritance_choice', qiyu: def.id };
    return;
  }
  draft.world.qiyu[def.id] = 'failed';
  applyEffectsTo(draft, def.onFail, ctx);
  endSlot(draft, ctx, p.activity);
}

function rewardEffects(r: InheritanceReward): Effect[] {
  switch (r.kind) {
    case 'manual':
      return [{ kind: 'learn_manual', manual: r.manual, corrupted: false }, ...(r.effects ?? [])];
    case 'relic':
      return [{ kind: 'give_item', item: r.item, qty: 1, source: 'qiyu' }, ...(r.effects ?? [])];
    case 'forbidden_art':
      return [{ kind: 'learn_technique', technique: r.technique }, ...(r.effects ?? [])];
  }
}

/** Wear a newly inherited relic in the first free relic slot (an inheritance is never left in a pack). */
function wearRelic(draft: RunSaveState, r: InheritanceReward): void {
  if (r.kind !== 'relic') return;
  const inst = [...draft.inventory.items].reverse().find((i) => i.def === r.item);
  const relics = draft.character.loadout.relics;
  if (!inst || relics.includes(inst.id)) return;
  const free = relics.indexOf(null);
  if (free >= 0) relics[free] = inst.id;
}

/** `choose_inheritance`: take one of the Qiyu's rewards. */
export function chooseInheritance(draft: RunSaveState, ctx: EffectContext, reward: number): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'inheritance_choice') return 'no inheritance is offered';
  const def = ctx.content.qiyu.get(p.qiyu);
  const r = Number.isInteger(reward) ? def.rewards[reward] : undefined;
  if (!r) return 'the altar holds no such gift';
  draft.pending = null;
  applyEffectsTo(draft, rewardEffects(r), ctx);
  wearRelic(draft, r);
  emit(ctx, { type: 'inheritance', qiyu: def.id, reward });
  endSlot(draft, ctx, 'cultivate');
  return null;
}
