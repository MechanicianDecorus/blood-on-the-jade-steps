/**
 * @module core/setbacks/tribulation
 * The Heart-Demon Tribulation (docs/04 §6.5): at HEART_DEMON_MAX stacks the
 * next breakthrough is replaced by a duel with the disciple's reflection
 * (`enc.heart_demon_tribulation`). Victory breaks through and quiets the demon
 * (the encounter's rewards); defeat cripples (its defeat effects). The battle
 * closes the `cultivate` slot.
 */
import { HEART_DEMON_MAX } from '../constants.ts';
import type { EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { EncounterId, RunSaveState } from '../schema/index.ts';
import { startBattle } from '../run/battle.ts';

export const TRIBULATION_ENCOUNTER: EncounterId = 'enc.heart_demon_tribulation';

export function tribulationDue(run: RunSaveState): boolean {
  return run.character.afflictions.heartDemon >= HEART_DEMON_MAX;
}

export function startTribulation(draft: RunSaveState, ctx: EffectContext): void {
  startBattle(draft, ctx, TRIBULATION_ENCOUNTER, (effects) => applyEffectsTo(draft, effects, ctx), 'cultivate');
}
