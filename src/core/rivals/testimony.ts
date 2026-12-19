/**
 * @module core/rivals/testimony
 * Testimony bought from the Gutter Lantern (docs/06 §5): the `testimony` effect.
 * Lame Feng knows who has been doing what in the alleys, and sells it.
 *
 *   the rival has done dirty work (a sabotage, or forged merit on the books)
 *     → a DISCOVERED trace at Feng's corner: evidence a judge will uphold
 *   the rival is clean
 *     → a rumour the disciple only senses (a suspected trace that no look can
 *       ever prove): laid before a judge it backfires as a false accusation
 *
 * The trace is attributed to the rival either way; only its strength differs,
 * so the perceived view tells evidence from a hunch and nothing more.
 */
import { invariant } from '../assert.ts';
import type { EffectContext } from '../rules/context.ts';
import type { NpcId, RunSaveState, SabotageMethod } from '../schema/index.ts';
import { discoverTrace, leaveTrace } from './traces.ts';

/** Where bought testimony is laid: Lame Feng's corner of the Black Market. */
export const TESTIMONY_SITE = 'obj.bm_feng_corner' as const;
/** A rumour with nothing behind it: no look can ever reveal it. */
export const UNPROVABLE = 1000;

export function buyTestimony(draft: RunSaveState, ctx: EffectContext, rival: NpcId): void {
  const r = draft.rivals[rival];
  const def = ctx.content.rivals.find(rival);
  if (!r || !def || r.expelled) return;
  const npc = ctx.content.npcs.get(rival);
  const method: SabotageMethod = def.sabotage.methods[0] ?? 'false_rumor';
  const trace = leaveTrace(draft, ctx.content, rival, method, 'player', TESTIMONY_SITE);
  invariant(trace.site === TESTIMONY_SITE, 'testimony is laid at Feng’s corner');
  trace.check = {
    ...trace.check,
    reveal: `Lame Feng’s testimony: ${npc.name}, named with the night, the place and the price paid.`,
    suspicion: `Lame Feng swears ${npc.name} is dirty, but his story has no dates in it.`,
  };
  if (r.sabotages > 0 || r.falsifiedMerit > 0) {
    discoverTrace(draft, ctx, trace);
    return;
  }
  trace.check = { ...trace.check, concealment: UNPROVABLE };
  trace.suspected = true;
  trace.lookedAt = draft.calendar.slot;
}
