/**
 * @module core/setbacks/meditation
 * Stilling the heart (docs/04 §6.5): `cultivate` with purpose 'still_heart'
 * at Dawn. A Willpower check against the Heart Demon's `meditation` cure
 * (difficulty 50); success cures its `amount`. The slot gains no progress
 * either way.
 */
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { RunSaveState } from '../schema/index.ts';
import { stubCheckChance } from '../run/checks.ts';
import { endSlot } from '../run/pipeline.ts';
import { currentTimeSlot } from '../run/selectors.ts';

export function commitStillHeart(draft: RunSaveState, ctx: EffectContext): string | null {
  if (currentTimeSlot(draft) !== 'dawn') return 'the heart is stilled at Dawn';
  if (draft.character.afflictions.heartDemon <= 0) return 'no heart demon troubles you';
  const cure = ctx.content.setbacks.get('heart_demon').cures.find((c) => c.kind === 'meditation');
  if (!cure || cure.kind !== 'meditation') return 'no meditation stills this heart';
  const chance = stubCheckChance(draft, { attribute: 'willpower', difficulty: cure.check });
  const passed = roll(draft, 'world', (rng) => rng.chance(chance));
  emit(ctx, { type: 'check', label: 'Still the heart (Willpower)', passed });
  if (passed) applyEffectsTo(draft, [{ kind: 'cure', setback: 'heart_demon', amount: cure.amount }], ctx);
  endSlot(draft, ctx, 'cultivate');
  return null;
}
