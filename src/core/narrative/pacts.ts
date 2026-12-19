/**
 * @module core/narrative/pacts
 * Pacts with rivals (docs/06 §2.6, §6.1): the `pact` effect. A pact is public
 * (both sides know it), so it lives on `RivalState.pact` and conditions read it.
 *
 *   allied    an alliance: the rival will not target the disciple (docs/03 §5.1).
 *             Refused once the disciple carries `fate.oathbreaker`.
 *   betrayed  the disciple broke faith: Ren Jiu starts sabotaging, and a broken
 *             ALLIANCE earns `fate.oathbreaker`; for the Ruthless, every betrayal
 *             also costs a Heart Demon stack.
 *   none      dissolved without blame.
 *
 * Returns the follow-up Effects (fate tags, setbacks) for the interpreter to
 * apply one level deeper, so this module never applies effects itself.
 */
import type { Effect, NpcId, RunSaveState } from '../schema/index.ts';

export const OATHBREAKER = 'fate.oathbreaker' as const;
export const RUTHLESS = 'fate.ruthless' as const;
export type PactState = 'none' | 'allied' | 'betrayed';

export function changePact(draft: RunSaveState, rival: NpcId, pact: PactState): Effect[] {
  const r = draft.rivals[rival];
  if (!r || r.pact === pact) return [];
  const tags = draft.character.fateTags;
  if (pact === 'allied' && tags.includes(OATHBREAKER)) return [];
  const before = r.pact;
  r.pact = pact;
  if (pact !== 'betrayed') return [];
  const follow: Effect[] = [];
  if (before === 'allied') follow.push({ kind: 'fate_tag', tag: OATHBREAKER });
  if (tags.includes(RUTHLESS)) follow.push({ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'a betrayal that sits cold' });
  return follow;
}
