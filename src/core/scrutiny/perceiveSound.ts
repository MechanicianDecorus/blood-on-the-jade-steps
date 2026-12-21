/**
 * @module core/scrutiny/perceiveSound
 * The Heart Demon's one audible tell (docs/02 §10.4, docs/08 M8). From Heart
 * Demon 3 the disciple's own unease rings a quiet reversed bell under a
 * phantom telegraph that real ones lack: "skilled listeners can see through
 * phantoms". It is the only tell, and it is a *sound*, so it has its own
 * narrow channel through the Perception Firewall instead of a field on the
 * perceived battle (which the HUD, the bots and the debug hook all read, and
 * which must not betray a phantom, docs/05 §5.3):
 *
 *   core/scrutiny/perceiveSound  →  ui/bridge/selectors `selectUncanny`
 *                                →  ui/audio (the battle sound context)
 *                                →  audio/score/battle 'tell' cue
 *
 * A static scan (tests/architecture/boundaries.test.ts) keeps every other
 * presentation module away from it; nothing visual may show it.
 */
import { HEART_DEMON_PHANTOM_THRESHOLD } from '../constants.ts';
import type { CombatantId, IntentId, RunSaveState } from '../schema/index.ts';

/** A telegraph the disciple's Heart Demon hears as wrong: its actor and its shown face. */
export interface UncannyTelegraph {
  readonly actor: CombatantId;
  readonly shown: IntentId;
}

/**
 * The standing telegraphs that are phantoms, but only while the disciple's
 * Heart Demon is at least 3 (below it there are no phantoms and no tell).
 */
export function perceiveUncanny(run: RunSaveState): readonly UncannyTelegraph[] {
  const battle = run.battle;
  if (!battle || run.character.afflictions.heartDemon < HEART_DEMON_PHANTOM_THRESHOLD) return [];
  const out: UncannyTelegraph[] = [];
  for (const c of battle.combatants) {
    const d = c.declared;
    if (d && !c.defeated && d.shown !== d.intent) out.push({ actor: c.id, shown: d.shown });
  }
  return out;
}
