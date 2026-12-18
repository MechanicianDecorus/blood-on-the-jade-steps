/**
 * @module core/rules/cultivation
 * Cultivation progress and the realm ladder (docs/04 §1, §7), as written by the
 * `cultivation` / `tempering` effects and by breakthrough resolution.
 *
 * Gain pipeline for a positive `cultivation` effect (applied HERE, so every
 * source of progress obeys it, activities excluded from double-counting):
 *   amount × root.cultivationSpeed × (1 − toxicity/200), then `cultivation_gain`
 *   modifiers (Qi Deviation stages, blocked meridians, perks…), rounded once.
 * Activity formulas (core/run/activities.ts) contribute only grade, moon, Dawn,
 * weather and pill factors.
 *
 * Thresholds come from `ContentDB.realmLayers`. Crossing a non-bottleneck
 * threshold advances the layer (`breakthrough` event). At a bottleneck layer, or
 * the top layer, progress clamps to the threshold, `atBottleneck` becomes true
 * and a `bottleneck` event fires once. Leaving a bottleneck needs `breakThrough`.
 */
import { TOXICITY_MAX } from '../constants.ts';
import { layerDef, maxLayer } from '../run/selectors.ts';
import type { RunSaveState } from '../schema/index.ts';
import { emit, type EffectContext } from './context.ts';
import { applyModifiers, collectModifiers } from './modifiers.ts';

/** Tempering progress per stage and the stage cap (docs/04 §4.2). */
export const TEMPERING = { perStage: 100, maxStage: 5 } as const;

export function scaledCultivationGain(draft: RunSaveState, ctx: EffectContext, amount: number): number {
  const ch = draft.character;
  const speed = ctx.content.roots.find(ch.root.def)?.cultivationSpeed ?? 1;
  const tox = Math.min(Math.max(ch.afflictions.toxicity, 0), TOXICITY_MAX);
  const base = amount * speed * (1 - tox / 200);
  return Math.max(0, Math.round(applyModifiers(base, collectModifiers(draft, ctx.content), { kind: 'cultivation_gain' })));
}

export function gainCultivation(draft: RunSaveState, ctx: EffectContext, amount: number): void {
  if (draft.ended || amount === 0 || !Number.isFinite(amount)) return;
  const c = draft.character.cultivation;
  const gain = amount > 0 ? scaledCultivationGain(draft, ctx, amount) : Math.round(amount);
  if (gain === 0) return;
  if (gain < 0) {
    c.progress = Math.max(0, c.progress + gain);
    if (c.progress < layerDef(ctx.content, c.layer).progressToNext) c.atBottleneck = false;
  } else {
    c.progress += gain;
    advanceLayers(draft, ctx);
  }
  emit(ctx, { type: 'cultivation', gain, layer: c.layer, progress: c.progress });
}

/** Spend surplus progress on non-bottleneck layers; clamp at bottlenecks and the top. */
export function advanceLayers(draft: RunSaveState, ctx: EffectContext): void {
  const c = draft.character.cultivation;
  const top = maxLayer(ctx.content);
  for (;;) {
    const def = layerDef(ctx.content, c.layer);
    if (c.progress < def.progressToNext) return;
    if (def.bottleneck || c.layer >= top) {
      c.progress = def.progressToNext;
      if (!c.atBottleneck) {
        c.atBottleneck = true;
        emit(ctx, { type: 'bottleneck', layer: c.layer });
      }
      return;
    }
    c.progress -= def.progressToNext;
    c.layer += 1;
    emit(ctx, { type: 'breakthrough', layer: c.layer });
  }
}

/** A successful bottleneck breakthrough (docs/04 §7): next layer, progress 0. False at the top. */
export function breakThrough(draft: RunSaveState, ctx: EffectContext): boolean {
  const c = draft.character.cultivation;
  if (c.layer >= maxLayer(ctx.content)) return false;
  c.layer += 1;
  c.progress = 0;
  c.atBottleneck = false;
  emit(ctx, { type: 'breakthrough', layer: c.layer });
  return true;
}

export function gainTempering(draft: RunSaveState, ctx: EffectContext, amount: number): void {
  if (draft.ended || !(amount > 0)) return;
  const c = draft.character.cultivation;
  const gain = Math.round(amount);
  c.temperingProgress += gain;
  while (c.temperingProgress >= TEMPERING.perStage && c.temperingStage < TEMPERING.maxStage) {
    c.temperingProgress -= TEMPERING.perStage;
    c.temperingStage += 1;
  }
  if (c.temperingStage >= TEMPERING.maxStage) c.temperingProgress = 0;
  emit(ctx, { type: 'tempering', gain, stage: c.temperingStage, progress: c.temperingProgress });
}
