/**
 * @module core/samsara/deeds
 * Deeds the Wheel reads when a life ends (docs/06 §8.4, docs/08 M7). Some echo
 * triggers cannot be read off the final run (the toxicity that killed the
 * disciple was reset by the collapse; the poisoned pill was swallowed), so the
 * moment is written into `run.deeds` where it happens. Deeds are hidden truth:
 * no selector perceives them, and only `concludeRun` reads them.
 *
 *   toxic_death         a toxic collapse ended the run            setbacks.ts
 *   storm_breakthrough  a breakthrough attempted on a thunderstorm day   activities.ts
 *   cinnabar            heavy metal revealed by any look, or swallowed    appraise, scrutinize,
 *                                                                          reveal_flaw, ingestion
 *   azure_errata        a doctored Azure Cloud copy studied               run/minigames.ts
 *   ambush_death        slain in an ambush encounter                      run/battle.ts
 */
import { isLatticeFlaw } from '../minigames/framework.ts';
import type { Deed, HiddenFlaw, HiddenFlawKind, ManualId, MinigameContext, RunSaveState } from '../schema/index.ts';

/** The manual whose doctored copies the Azure Errata remembers (docs/06 §8.4). */
export const ERRATA_MANUAL: ManualId = 'manual.azure_cloud_breathing';

export function recordDeed(draft: RunSaveState, deed: Deed): void {
  if (!draft.deeds.includes(deed)) draft.deeds.push(deed);
}

/** Flaws the disciple has just seen for what they are. */
export function noteRevealed(draft: RunSaveState, kinds: readonly HiddenFlawKind[]): void {
  if (kinds.includes('heavy_metal')) recordDeed(draft, 'cinnabar');
}

/** Flaws the disciple has just swallowed. */
export function noteIngested(draft: RunSaveState, flaws: readonly HiddenFlaw[]): void {
  if (flaws.some((f) => f.kind === 'heavy_metal')) recordDeed(draft, 'cinnabar');
}

/** A study session resolved: a doctored Azure Cloud copy is remembered. */
export function noteStudied(draft: RunSaveState, context: MinigameContext): void {
  if (context.kind !== 'scripture_study' || context.manual !== ERRATA_MANUAL) return;
  const copy = draft.inventory.items.find((i) => i.id === context.copy);
  if (copy?.flaws.some((f) => isLatticeFlaw(f.kind))) recordDeed(draft, 'azure_errata');
}
