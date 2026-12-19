/**
 * @module core/rivals/traces
 * Evidence (docs/03 §5.3–5.4). Every covert rival action leaves a
 * `TraceRecord` at a site; the disciple can find it by a look at the site
 * (`via: 'look'`), by eavesdropping in its zone (`'eavesdrop'`), or by the
 * chore that uncovers it (`'chore'`). A stakeout watches one zone for a slot
 * and catches anything placed there that day with +20. A paranoid rival
 * hides better: paranoia/5 is added to the concealment when the trace is laid.
 */
import { invariant } from '../assert.ts';
import { SLOTS_PER_DAY } from '../constants.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import type {
  ContentDB,
  InteractableId,
  NpcId,
  RunSaveState,
  SabotageMethod,
  TraceRecord,
} from '../schema/index.ts';
import { findInteractable } from '../world/zones.ts';
import { classify, knowledgeBonus, rollScrutiny, scrutinyBase } from '../scrutiny/check.ts';

/** A stakeout's bonus against traces laid in its zone that day (docs/08 M5). */
export const STAKEOUT_BONUS = 20;

export function traceVia(content: ContentDB, t: TraceRecord): 'look' | 'eavesdrop' | 'chore' {
  return content.sabotage[t.method].via;
}

/** Lay a trace for `method` by `actor` (at `site`, or the method's own site). */
export function leaveTrace(
  draft: RunSaveState,
  content: ContentDB,
  actor: NpcId,
  method: SabotageMethod,
  target: NpcId | 'player',
  site?: InteractableId,
): TraceRecord {
  const def = content.sabotage[method];
  const at = site ?? def.site;
  const found = findInteractable(content, at);
  invariant(found, `sabotage ${method}: unknown site ${at}`);
  const paranoia = draft.rivals[actor]?.paranoia ?? 0;
  const trace: TraceRecord = {
    id: `tr.${draft.world.traces.length + 1}`,
    slot: draft.calendar.slot,
    actor,
    method,
    target,
    zone: found.zone.id,
    site: at,
    check: { ...def.check, concealment: def.check.concealment + Math.floor(paranoia / 5) },
    discovered: false,
    suspected: false,
    lookedAt: null,
    spent: false,
  };
  draft.world.traces.push(trace);
  return trace;
}

/** The trace becomes evidence. */
export function discoverTrace(draft: RunSaveState, ctx: EffectContext, t: TraceRecord): void {
  if (t.discovered) return;
  t.discovered = true;
  t.suspected = true;
  draft.stats.scrutinyReveals += 1;
  emit(ctx, { type: 'trace_found', trace: t.id, method: t.method, actor: t.actor, zone: t.zone });
}

export interface SearchResult {
  readonly found: readonly TraceRecord[];
  readonly suspected: readonly TraceRecord[];
}

/**
 * One look (a single 'scrutiny' roll) against several traces, as a stakeout,
 * an eavesdrop or an uncovering chore makes it. Reveals become evidence;
 * suspicions are remembered for a closer look later.
 */
export function searchTraces(draft: RunSaveState, ctx: EffectContext, traces: readonly TraceRecord[], bonus: number): SearchResult {
  const live = traces.filter((t) => !t.discovered && !t.spent);
  if (live.length === 0) return { found: [], suspected: [] };
  const r = rollScrutiny(draft);
  const found: TraceRecord[] = [];
  const suspected: TraceRecord[] = [];
  for (const t of live) {
    const { domain, flaw, concealment } = t.check;
    const value = scrutinyBase(draft, ctx.content, domain) + knowledgeBonus(draft, ctx.content, domain, flaw) + bonus + r;
    const o = classify(value, concealment);
    t.lookedAt = draft.calendar.slot;
    if (o === 'revealed') {
      discoverTrace(draft, ctx, t);
      found.push(t);
    } else if (o === 'suspicion') {
      t.suspected = true;
      suspected.push(t);
    }
  }
  return { found, suspected };
}

/** Traces laid in `zone` on the same day as `slot`, up to and including it. */
export function tracesLaidThatDay(run: RunSaveState, zone: string, slot: number): TraceRecord[] {
  const dayStart = slot - (slot % SLOTS_PER_DAY);
  return run.world.traces.filter((t) => t.zone === zone && t.slot >= dayStart && t.slot <= slot);
}
