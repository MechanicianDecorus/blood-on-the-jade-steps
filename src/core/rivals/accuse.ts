/**
 * @module core/rivals/accuse
 * Accusation (docs/03 §5.4). Evidence is a discovered trace.
 * Laying it before a judge (an NPC with `judge: true`: Steward Pang or an
 * elder) costs no slot:
 *
 *   upheld   the trace is discovered, the rival left it, and the judge's
 *            faction does not hold the disciple in contempt (standing ≥ −25):
 *            falsified merit zeroed, merit −50, `fate.whistleblower`,
 *            standing +10 with the judge's faction; the trace is spent
 *   backfire suspicion only (or the wrong rival): a false accusation,
 *            standing −10 and the rival's paranoia +20
 *
 * A second exposure, or an exposure once the rival has sabotaged three
 * times, expels them. The sect can also catch a rival in the act on its own
 * (`SabotageMethodDef.caught`); that exposure needs no disciple.
 */
import { emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { Effect, NpcId, RunSaveState } from '../schema/index.ts';
import { TALK_REACH, nearNpc } from '../world/presence.ts';
import { exposeRival } from './expose.ts';

export const WHISTLEBLOWER = 'fate.whistleblower' as const;
export const ACCUSE_STANDING = { upheld: 10, backfire: -10, contempt: -25 } as const;
export const FALSE_ACCUSATION_PARANOIA = 20;

export function accuse(draft: RunSaveState, ctx: EffectContext, judge: NpcId, rival: NpcId, evidence: string): string | null {
  const judgeDef = ctx.content.npcs.find(judge);
  if (!judgeDef?.judge) return 'they will not hear accusations';
  const near = nearNpc(draft, ctx.content, judge, TALK_REACH);
  if (typeof near === 'string') return near;
  const r = draft.rivals[rival];
  if (!r) return 'that is no rival of yours';
  if (r.expelled) return 'they are already gone from the sect';
  const trace = draft.world.traces.find((t) => t.id === evidence);
  // Only what the disciple perceives can be laid down: a discovered or suspected trace.
  if (!trace || trace.spent || !(trace.discovered || trace.suspected)) return 'you have no such evidence';
  const key = `accuse:${rival}`;
  if (draft.world.slotKeys.includes(key)) return `${judgeDef.name} has heard enough about them for now`;
  draft.world.slotKeys.push(key);

  const faction = judgeDef.faction;
  const standing = faction ? draft.social.standing[faction] : 0;
  const upheld = trace.discovered && trace.actor === rival && standing >= ACCUSE_STANDING.contempt;
  emit(ctx, { type: 'accused', rival, judge, upheld });
  const effects: Effect[] = [];
  if (upheld) {
    trace.spent = true;
    exposeRival(draft, ctx, rival, 'player');
    // The reward lands before the tag: Whistleblower's modifier sours LATER Stewardry gains, not this one.
    if (faction) effects.push({ kind: 'standing', faction, delta: ACCUSE_STANDING.upheld });
    effects.push({ kind: 'fate_tag', tag: WHISTLEBLOWER });
  } else {
    r.paranoia = Math.min(100, r.paranoia + FALSE_ACCUSATION_PARANOIA);
    if (faction) effects.push({ kind: 'standing', faction, delta: ACCUSE_STANDING.backfire });
  }
  if (effects.length > 0) applyEffectsTo(draft, effects, ctx);
  return null;
}
