/**
 * @module core/scrutiny/scrutinize
 * The `scrutinize` free action (docs/06 §4.2). A look at:
 *
 *   item             one of the disciple's things: each unrevealed flaw is checked
 *   stock            a ware on an open merchant's counter (the record travels with it)
 *   interactable     a site within reach: its own check, plus rival traces left there
 *   trace            a second look at a trace the disciple only suspects
 *   opponent_weapon  a rival within talking reach: their martial traces (an oiled sleeve)
 *
 * One d21 roll per look is shared by every candidate. Once per target per slot
 * (`world.slotKeys`); a look in a later slot gets the +5 closer look. A reveal
 * grants the domain skill +2 xp. The disciple only ever learns the PERCEIVED
 * verdict and line (`scrutiny` event); the true outcome stays on the record.
 */
import { evaluateCondition } from '../rules/conditions.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { discoverTrace, traceVia } from '../rivals/traces.ts';
import { findInstance } from '../run/selectors.ts';
import type {
  AppraisalVerdict,
  Effect,
  HiddenFlawKind,
  InteractableId,
  ItemInstance,
  NpcId,
  RunSaveState,
  ScrutinyCheckDef,
  ScrutinyDomain,
  ScrutinyOutcome,
  ScrutinyTarget,
  TraceRecord,
} from '../schema/index.ts';
import { merchantCounter } from '../world/merchants.ts';
import { TALK_REACH, nearNpc, nearSite } from '../world/presence.ts';
import {
  CLOSER_LOOK_BONUS,
  DOMAIN_STATS,
  ITEM_DOMAIN,
  SCRUTINY_XP,
  bestOutcome,
  classify,
  knowledgeBonus,
  rollScrutiny,
  scrutinyBase,
} from './check.ts';
import { NOTHING_AMISS, SITE_DOMAIN } from './lines.ts';
import { noteRevealed } from '../samsara/deeds.ts';

const ALREADY = 'you have already looked closely this slot';
const VERDICT_RANK: Readonly<Record<AppraisalVerdict, number>> = { genuine: 0, suspicious: 1, flawed: 2 };

export function scrutinize(draft: RunSaveState, ctx: EffectContext, target: ScrutinyTarget): string | null {
  if (target === null || typeof target !== 'object') return 'look at what?';
  switch (target.kind) {
    case 'item': {
      const inst = findInstance(draft, target.item);
      return inst ? lookAtItem(draft, ctx, inst) : 'you do not hold that';
    }
    case 'stock': {
      const counter = merchantCounter(draft, ctx.content, target.merchant);
      if (typeof counter === 'string') return counter;
      const inst = draft.world.merchants[target.merchant]?.stock[target.index];
      return inst ? lookAtItem(draft, ctx, inst) : 'there is no such ware';
    }
    case 'interactable':
      return lookAtSite(draft, ctx, target.target);
    case 'trace':
      return lookAtTrace(draft, ctx, target.trace);
    case 'opponent_weapon':
      return lookAtOpponent(draft, ctx, target.opponent);
    default:
      return 'look at what?';
  }
}

/** The look value for one candidate: base + knowledge + closer look + the shared roll. */
function lookValue(draft: RunSaveState, ctx: EffectContext, domain: ScrutinyDomain, flaw: HiddenFlawKind | undefined, extra: number): number {
  return scrutinyBase(draft, ctx.content, domain) + knowledgeBonus(draft, ctx.content, domain, flaw) + extra;
}

function grantXp(draft: RunSaveState, ctx: EffectContext, domains: ReadonlySet<ScrutinyDomain>): void {
  const effects: Effect[] = [...domains].map((d) => ({ kind: 'skill_xp', skill: DOMAIN_STATS[d].skill, amount: SCRUTINY_XP }));
  if (effects.length > 0) applyEffectsTo(draft, effects, ctx);
}

function lookAtItem(draft: RunSaveState, ctx: EffectContext, inst: ItemInstance): string | null {
  const key = `scrutiny:${inst.id}`;
  if (draft.world.slotKeys.includes(key)) return ALREADY;
  draft.world.slotKeys.push(key);
  const slot = draft.calendar.slot;
  const known = new Set(inst.appraisals.flatMap((a) => a.revealed));
  const closer = inst.appraisals.some((a) => a.by === 'self' && a.slot < slot) ? CLOSER_LOOK_BONUS : 0;
  const r = rollScrutiny(draft);
  const hidden = inst.flaws.filter((f) => !known.has(f.kind));
  const revealed: HiddenFlawKind[] = [];
  const suspected: HiddenFlawKind[] = [];
  const xp = new Set<ScrutinyDomain>();
  let outcome: ScrutinyOutcome = hidden.length === 0 ? 'revealed' : 'deceived';
  for (const f of hidden) {
    const o = classify(lookValue(draft, ctx, f.domain, f.kind, closer + r), f.concealment);
    outcome = bestOutcome(outcome, o);
    if (o === 'revealed') {
      revealed.push(f.kind);
      xp.add(f.domain);
    } else if (o === 'suspicion') suspected.push(f.kind);
  }
  const verdict: AppraisalVerdict = known.size + revealed.length > 0 ? 'flawed' : suspected.length > 0 ? 'suspicious' : 'genuine';
  inst.appraisals.push({ by: 'self', slot, outcome, verdict, revealed, suspected });
  draft.stats.scrutinyReveals += revealed.length;
  noteRevealed(draft, revealed);
  if (verdict === 'genuine' && hidden.length > 0) draft.stats.timesDeceived += 1;

  const kind = ctx.content.items.get(inst.def).kind;
  const shownTells = inst.flaws.filter((f) => known.has(f.kind) || revealed.includes(f.kind)).map((f) => f.tell);
  const text =
    verdict === 'flawed'
      ? shownTells.join(' ')
      : verdict === 'suspicious'
        ? [...new Set(inst.flaws.filter((f) => suspected.includes(f.kind)).map((f) => f.suspicion))].join(' ')
        : NOTHING_AMISS[ITEM_DOMAIN[kind]];
  emit(ctx, { type: 'scrutiny', by: 'self', subject: inst.id, perceived: verdict, text });
  grantXp(draft, ctx, xp);
  return null;
}

interface LookSpec {
  /** `world.looked` key and the event's subject. */
  readonly subject: string;
  readonly own?: ScrutinyCheckDef;
  /** The site's own check was revealed on an earlier look: its tell is known. */
  readonly ownKnown: boolean;
  readonly traces: readonly TraceRecord[];
  readonly fallback: ScrutinyDomain;
  readonly closer: number;
}

function closerLook(draft: RunSaveState, subject: string): number {
  const last = draft.world.looked[subject];
  return last !== undefined && last.slot < draft.calendar.slot ? CLOSER_LOOK_BONUS : 0;
}

/** Resolve a look at a site, a trace or an opponent. */
function look(draft: RunSaveState, ctx: EffectContext, spec: LookSpec): null {
  draft.world.slotKeys.push(`scrutiny:${spec.subject}`);
  const slot = draft.calendar.slot;
  const r = rollScrutiny(draft);
  const lines: string[] = [];
  const effects: Effect[] = [];
  const xp = new Set<ScrutinyDomain>();
  let verdict: AppraisalVerdict = 'genuine';
  let fooled = false;
  const raise = (v: AppraisalVerdict): void => {
    if (VERDICT_RANK[v] > VERDICT_RANK[verdict]) verdict = v;
  };

  const own = spec.own;
  if (own && spec.ownKnown) {
    lines.push(own.reveal);
    raise('flawed');
  } else if (own) {
    const o = classify(lookValue(draft, ctx, own.domain, own.flaw, spec.closer + r), own.concealment);
    if (o === 'revealed') {
      lines.push(own.reveal);
      effects.push(...own.onReveal);
      xp.add(own.domain);
      draft.stats.scrutinyReveals += 1;
      raise('flawed');
    } else if (o === 'suspicion') {
      lines.push(own.suspicion);
      effects.push(...own.onSuspicion);
      raise('suspicious');
    } else {
      lines.push(own.deceived);
      fooled = true;
    }
  }

  for (const t of spec.traces) {
    const o = classify(lookValue(draft, ctx, t.check.domain, t.check.flaw, spec.closer + r), t.check.concealment);
    t.lookedAt = slot;
    if (o === 'revealed') {
      discoverTrace(draft, ctx, t);
      lines.push(t.check.reveal);
      effects.push(...t.check.onReveal);
      xp.add(t.check.domain);
      raise('flawed');
    } else if (o === 'suspicion') {
      t.suspected = true;
      lines.push(t.check.suspicion);
      effects.push(...t.check.onSuspicion);
      raise('suspicious');
    } else fooled = true;
  }

  if (lines.length === 0) lines.push(NOTHING_AMISS[spec.fallback]);
  if (verdict === 'genuine' && fooled) draft.stats.timesDeceived += 1;
  draft.world.looked[spec.subject] = { slot, verdict };
  emit(ctx, { type: 'scrutiny', by: 'self', subject: spec.subject, perceived: verdict, text: lines.join(' ') });
  if (effects.length > 0) applyEffectsTo(draft, effects, ctx);
  grantXp(draft, ctx, xp);
  return null;
}

/** Undiscovered, unspent traces a look can turn up. */
function lookable(draft: RunSaveState, ctx: EffectContext, t: TraceRecord): boolean {
  return !t.discovered && !t.spent && traceVia(ctx.content, t) === 'look' && t.slot <= draft.calendar.slot;
}

function lookAtSite(draft: RunSaveState, ctx: EffectContext, id: InteractableId): string | null {
  const site = nearSite(draft, ctx.content, id);
  if (typeof site === 'string') return site;
  if (draft.world.slotKeys.includes(`scrutiny:${id}`)) return ALREADY;
  const { obj } = site;
  const own = obj.check && (!obj.available || evaluateCondition(draft, obj.available, ctx.content)) ? obj.check : undefined;
  return look(draft, ctx, {
    subject: id,
    own,
    ownKnown: own !== undefined && draft.world.looked[id]?.verdict === 'flawed',
    traces: draft.world.traces.filter((t) => t.site === id && lookable(draft, ctx, t)),
    fallback: own?.domain ?? SITE_DOMAIN,
    closer: closerLook(draft, id),
  });
}

function lookAtTrace(draft: RunSaveState, ctx: EffectContext, id: string): string | null {
  const t = draft.world.traces.find((x) => x.id === id);
  if (!t || !t.suspected || t.discovered || t.spent) return 'you have no such suspicion';
  const site = nearSite(draft, ctx.content, t.site);
  if (typeof site === 'string') return site;
  if (draft.world.slotKeys.includes(`scrutiny:${id}`)) return ALREADY;
  return look(draft, ctx, {
    subject: id,
    ownKnown: false,
    traces: [t],
    fallback: t.check.domain,
    closer: t.lookedAt !== null && t.lookedAt < draft.calendar.slot ? CLOSER_LOOK_BONUS : 0,
  });
}

function lookAtOpponent(draft: RunSaveState, ctx: EffectContext, npc: NpcId): string | null {
  if (!ctx.content.rivals.find(npc)) return 'you can only size up a rival';
  const near = nearNpc(draft, ctx.content, npc, TALK_REACH);
  if (typeof near === 'string') return near;
  const subject = `weapon:${npc}`;
  if (draft.world.slotKeys.includes(`scrutiny:${subject}`)) return ALREADY;
  return look(draft, ctx, {
    subject,
    ownKnown: false,
    traces: draft.world.traces.filter(
      (t) => t.actor === npc && t.check.domain === 'martial' && !t.discovered && !t.spent && t.slot <= draft.calendar.slot,
    ),
    fallback: 'martial',
    closer: closerLook(draft, subject),
  });
}
