/**
 * @module core/rivals/sabotage
 * Covert acts (docs/03 §5.2–5.3). In endSlot step 1 a rival COMMITS an act:
 * the method, target and site are chosen and the trace is laid. In step 2 the
 * act LANDS: the sect may catch the actor in the act (`caught`, the effect is
 * stopped and the rival exposed), otherwise its effect applies.
 *
 *   spike_blade       the disciple's weapon gains a poisoned needle
 *   adulterate_herbs  the next 2 purchases gain a binder/metal flaw; Mo's stall restocks at 60%
 *   doctor_manual     a manual copy gains an inverted meridian (or the next one bought)
 *   false_rumor       standing −8 with the disciple's best faction
 *   ledger_forgery    the actor's falsified merit +30
 *   bribe_appraiser   a bribable appraiser inverts verdicts for exactly 3 days
 *   hire_ambush       the disciple's next expedition opens with an ambush
 *
 * Against a rival the method's `vsRival` applies instead (injury, progress, merit).
 */
import { SLOTS_PER_DAY } from '../constants.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { Rng } from '../rng/prng.ts';
import type {
  Candidate,
  ContentDB,
  ItemInstance,
  NpcId,
  RivalDef,
  RunSaveState,
  SabotageMethod,
  TraceRecord,
} from '../schema/index.ts';
import { FACTIONS } from '../schema/index.ts';
import { isBribed } from '../scrutiny/appraise.ts';
import { restockMerchants } from '../world/merchants.ts';
import { exposeRival } from './expose.ts';
import { plantFlaw } from './pendingSabotage.ts';
import { rankOf, type Standing } from './standings.ts';
import { leaveTrace } from './traces.ts';

/** A disciple projected in the top 4 draws a rival's fire this often, whatever its targeting. */
export const PLAYER_THREAT_CHANCE = 0.5;
/** Rivals stay out of a bribe this often when no appraiser is free. */
export const BRIBE_APPRAISER_CHANCE = 0.4;

export interface CovertAct {
  readonly actor: NpcId;
  readonly method: SabotageMethod;
  readonly target: Candidate;
  readonly trace: TraceRecord;
  /** The bought appraiser (`bribe_appraiser`). */
  readonly appraiser: NpcId | null;
}

/** Appraisers a rival could buy right now (honesty < 50, not already bought). */
export function bribableAppraisers(run: RunSaveState, content: ContentDB): NpcId[] {
  return content.npcs.all.filter((n) => n.appraiser && n.appraiser.honesty < 50 && !isBribed(run, n.id)).map((n) => n.id);
}

/** Who a rival's sabotage aims at, given the projected standings at slot start. */
export function chooseTarget(run: RunSaveState, def: RivalDef, standings: readonly Standing[], rng: Rng): Candidate | null {
  const self = run.rivals[def.id];
  if (!self) return null;
  const allied = self.pact === 'allied';
  if (def.sabotage.onlyIfBetrayed) return self.pact === 'betrayed' ? 'player' : null;
  const others = standings.filter((s) => s.candidate !== def.id && !(allied && s.candidate === 'player'));
  const first = others[0];
  if (!first) return null;
  const playerRank = rankOf(standings, 'player');
  if (!allied && playerRank > 0 && playerRank <= 4 && rng.chance(PLAYER_THREAT_CHANCE)) return 'player';
  switch (def.sabotage.targeting) {
    case 'player':
      return allied ? first.candidate : 'player';
    case 'leader':
      return first.candidate;
    case 'nearest_above': {
      const mine = rankOf(standings, def.id);
      const above = others.filter((s) => rankOf(standings, s.candidate) < mine);
      return above.at(-1)?.candidate ?? first.candidate;
    }
  }
}

/** Commit an act (step 1): lay the trace now; `landAct` applies it in step 2. */
export function commitAct(
  draft: RunSaveState,
  content: ContentDB,
  actor: NpcId,
  method: SabotageMethod,
  target: Candidate,
  appraiser: NpcId | null = null,
): CovertAct {
  const site = appraiser ? content.npcs.find(appraiser)?.appraiser?.table : undefined;
  const trace = leaveTrace(draft, content, actor, method, target === 'player' ? 'player' : target, site);
  const def = content.sabotage[method];
  const r = draft.rivals[actor];
  if (r && def.cost) r.stones = Math.max(0, r.stones - def.cost);
  return { actor, method, target, trace, appraiser };
}

function weaponOf(run: RunSaveState, content: ContentDB): ItemInstance | null {
  const equipped = run.character.loadout.weapon;
  const all = run.inventory.items.filter((i) => content.items.find(i.def)?.kind === 'weapon');
  return all.find((i) => i.id === equipped) ?? all[0] ?? null;
}

function landOnPlayer(draft: RunSaveState, ctx: EffectContext, act: CovertAct): void {
  const { content } = ctx;
  const def = content.sabotage[act.method];
  const slot = draft.calendar.slot;
  const pending = (uses: number): void => {
    draft.world.sabotage.push({
      method: act.method,
      actor: act.actor,
      trace: act.trace.id,
      uses,
      until: def.days ? slot + 1 + def.days * SLOTS_PER_DAY : null,
    });
  };
  switch (act.method) {
    case 'spike_blade': {
      const weapon = weaponOf(draft, content);
      if (weapon) plantFlaw(draft, content, 'spike_blade', weapon);
      return;
    }
    case 'adulterate_herbs': {
      pending(def.uses ?? 2);
      for (const npc of content.npcs.all) if (npc.merchant?.market === 'stall') restockMerchants(draft, content, npc.id);
      return;
    }
    case 'doctor_manual': {
      const copies = draft.inventory.items.filter(
        (i) => content.items.find(i.def)?.kind === 'manual' && !i.flaws.some((f) => f.domain === 'scriptural'),
      );
      const copy = copies.at(-1);
      if (!copy || !plantFlaw(draft, content, 'doctor_manual', copy)) pending(def.uses ?? 1);
      return;
    }
    case 'false_rumor': {
      const faction = [...FACTIONS].sort((a, b) => draft.social.standing[b] - draft.social.standing[a])[0];
      if (!faction) return;
      emit(ctx, { type: 'rumor', text: 'Whispers follow you through the courtyard: a story about you, and not a kind one.', about: null });
      applyEffectsTo(draft, [{ kind: 'standing', faction, delta: -(def.standing ?? 8) }], ctx);
      return;
    }
    case 'hire_ambush':
      pending(def.uses ?? 1);
      return;
    case 'ledger_forgery':
    case 'bribe_appraiser':
      return;
  }
}

/** Land an act (step 2): the sect may catch it; otherwise it applies. */
export function landAct(draft: RunSaveState, ctx: EffectContext, act: CovertAct): void {
  const { content } = ctx;
  const def = content.sabotage[act.method];
  const actor = draft.rivals[act.actor];
  if (!actor || actor.expelled) return;
  const caught = roll(draft, 'rivals', (rng) => rng.chance(def.caught));
  if (caught) {
    act.trace.spent = true;
    exposeRival(draft, ctx, act.actor, 'sect');
    return;
  }
  // Effects on the actor and the sect, whoever the target.
  if (act.method === 'ledger_forgery' && def.falsified) {
    const gain = roll(draft, 'rivals', (rng) => rng.range(def.falsified!));
    actor.falsifiedMerit += gain;
  }
  if (act.method === 'bribe_appraiser' && act.appraiser) {
    // Bought for exactly `days` days, counted from the next slot.
    draft.world.bribes.push({ appraiser: act.appraiser, by: act.actor, until: draft.calendar.slot + 1 + (def.days ?? 3) * SLOTS_PER_DAY });
  }
  if (act.target === 'player') {
    landOnPlayer(draft, ctx, act);
    return;
  }
  const victim = draft.rivals[act.target];
  if (!victim || victim.expelled) return;
  victim.injury = Math.min(3, victim.injury + (def.vsRival.injury ?? 0));
  victim.progress = Math.max(0, victim.progress - (def.vsRival.progress ?? 0));
  victim.merit = Math.max(0, victim.merit - (def.vsRival.merit ?? 0));
}
