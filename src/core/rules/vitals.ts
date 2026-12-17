/**
 * @module core/rules/vitals
 * HP and Qi against their derived maxima (docs/05 §3.1). Out of battle a
 * disciple cannot die (docs/04 §6.7): HP floors at 1. Battles (M3) own death.
 */
import { deriveCharacterStats } from '../character/derive.ts';
import type { ContentDB, RunSaveState } from '../schema/index.ts';

function hpFloor(draft: RunSaveState): number {
  return draft.battle === null ? 1 : 0;
}

/** Re-clamp HP/Qi after anything that may lower a maximum (injury, toxicity, gear). */
export function clampVitals(draft: RunSaveState, content: ContentDB): void {
  const d = deriveCharacterStats(draft, content);
  const ch = draft.character;
  ch.hp = Math.min(Math.max(Math.round(ch.hp), hpFloor(draft)), d.max_hp);
  ch.qi = Math.min(Math.max(Math.round(ch.qi), 0), d.max_qi);
}

export function changeVitals(draft: RunSaveState, content: ContentDB, hp = 0, qi = 0): void {
  draft.character.hp += Number.isFinite(hp) ? hp : 0;
  draft.character.qi += Number.isFinite(qi) ? qi : 0;
  clampVitals(draft, content);
}

export function restoreVitals(draft: RunSaveState, content: ContentDB): void {
  const d = deriveCharacterStats(draft, content);
  draft.character.hp = d.max_hp;
  draft.character.qi = d.max_qi;
}
