/**
 * @module core/rules/effects
 * THE mutation choke point for content (docs/01 §3, docs/07 §3): every way
 * dialogue, items, quests, encounters or Qiyu change a run is an `Effect`
 * applied here. Every variant is handled (assertNever).
 *
 * `applyEffects(run, effects, content)` is pure: it clones, applies in order,
 * re-clamps vitals and returns the new run with its DomainEvents. Reducer
 * helpers use `applyEffectsTo` on their private draft. Once the run ends, the
 * remaining effects are skipped.
 *
 * Gains are scaled HERE, never by callers: `merit_gain` (positive, honest
 * merit), `standing_gain` (positive standing), `setback_gain`, and the
 * cultivation pipeline in rules/cultivation.ts.
 *
 * Merit accounting (see run/selectors.ts netMerit):
 *   credit      → earned += amount; falsified += amount too if forged; ledger +amount
 *   debit       → spent += min(|delta|, net), so net merit never goes negative;
 *                 `falsified` on a debit is ignored; ledger −amount
 *   Forged credits are not scaled by `merit_gain` (the ink says what it says).
 */
import { changePact } from '../narrative/pacts.ts';
import { exposeRival } from '../rivals/expose.ts';
import { buyTestimony } from '../rivals/testimony.ts';
import { assertNever, invariant } from '../assert.ts';
import { SKILL_MAX } from '../constants.ts';
import { netMerit } from '../run/selectors.ts';
import { startBattle } from '../run/battle.ts';
import { noteRevealed } from '../samsara/deeds.ts';
import type { ContentDB, DomainEvent, Effect, ManualId, RunSaveState, TechniqueId } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { evaluateCondition } from './conditions.ts';
import { emit, endRun, MAX_EFFECT_DEPTH, newContext, roll, type EffectContext } from './context.ts';
import { breakThrough, gainCultivation, gainTempering } from './cultivation.ts';
import { giveItem, takeFromInstance, takeItem } from './inventory.ts';
import { applyModifiers, collectModifiers } from './modifiers.ts';
import { applyCure, applySetback } from './setbacks.ts';
import { changeVitals, clampVitals, restoreVitals } from './vitals.ts';

/** Standing and attitude are bounded scores (docs/06 §5). */
export const SOCIAL_RANGE = { min: -100, max: 100 } as const;
const clampSocial = (v: number): number => Math.min(SOCIAL_RANGE.max, Math.max(SOCIAL_RANGE.min, Math.round(v)));

export interface EffectsResult {
  readonly run: RunSaveState;
  readonly events: readonly DomainEvent[];
  /** Reason from a `consume_slot` effect, for the reducer to end the slot. */
  readonly consumeSlot: string | null;
}

export function applyEffects(run: RunSaveState, effects: readonly Effect[], content: ContentDB): EffectsResult {
  const draft = cloneJson(run);
  const ctx = newContext(content);
  applyEffectsTo(draft, effects, ctx);
  clampVitals(draft, content);
  return { run: draft, events: ctx.events, consumeSlot: ctx.consumeSlot };
}

export function applyEffectsTo(draft: RunSaveState, effects: readonly Effect[], ctx: EffectContext): void {
  for (const effect of effects) {
    if (draft.ended) return;
    applyEffect(draft, effect, ctx);
  }
}

/** Apply a content-nested list (quest onEnter, battle rewards) one level deeper. */
function nested(draft: RunSaveState, effects: readonly Effect[], ctx: EffectContext): void {
  invariant(ctx.depth < MAX_EFFECT_DEPTH, `effect nesting exceeds ${MAX_EFFECT_DEPTH} (content loop?)`);
  ctx.depth += 1;
  try {
    applyEffectsTo(draft, effects, ctx);
  } finally {
    ctx.depth -= 1;
  }
}

function applyMerit(draft: RunSaveState, ctx: EffectContext, delta: number, reason: string, falsified: boolean): void {
  const m = draft.merit;
  const slot = draft.calendar.slot;
  if (delta > 0) {
    const amount = falsified
      ? Math.round(delta)
      : Math.round(applyModifiers(delta, collectModifiers(draft, ctx.content), { kind: 'merit_gain' }));
    if (amount <= 0) return;
    m.earned += amount;
    if (falsified) m.falsified += amount;
    m.ledger.push({ slot, delta: amount, reason, falsified });
    emit(ctx, { type: 'currency', spiritStones: 0, merit: amount });
  } else if (delta < 0) {
    const debit = Math.min(Math.round(-delta), netMerit(m));
    if (debit <= 0) return;
    m.spent += debit;
    m.ledger.push({ slot, delta: -debit, reason, falsified: false });
    emit(ctx, { type: 'currency', spiritStones: 0, merit: -debit });
  }
}

/** Learn every technique of a known manual whose mastery threshold is met. */
export function unlockTechniques(draft: RunSaveState, ctx: EffectContext, manual: ManualId): void {
  const progress = draft.character.manuals[manual];
  const def = ctx.content.manuals.find(manual);
  if (!progress || !def) return;
  for (const u of def.unlocks) {
    if (u.mastery > progress.mastery) continue;
    if (draft.character.techniques.some((t) => t.technique === u.technique)) continue;
    draft.character.techniques.push({ technique: u.technique, corrupted: progress.corrupted });
    autoSlot(draft, ctx, u.technique);
  }
}

/** A newly learned technique fills every empty slot of its role in the stances it allows. */
function autoSlot(draft: RunSaveState, ctx: EffectContext, id: TechniqueId): void {
  const def = ctx.content.techniques.find(id);
  if (!def) return;
  for (const stance of def.stances) {
    const l = draft.character.loadout.stances[stance];
    if (def.role === 'counter_art') l.counterArt ??= id;
    else if (def.role === 'passive') l.passive ??= id;
    else if (!l.techniques.includes(id)) {
      const free = l.techniques.indexOf(null);
      if (free >= 0) l.techniques[free] = id;
    }
  }
}

function applyEffect(draft: RunSaveState, e: Effect, ctx: EffectContext): void {
  const ch = draft.character;
  const world = draft.world;
  switch (e.kind) {
    case 'set_flag':
      if (!world.flags.includes(e.flag)) world.flags.push(e.flag);
      return;
    case 'clear_flag':
      world.flags = world.flags.filter((f) => f !== e.flag);
      return;
    case 'give_item':
      giveItem(draft, ctx, e.item, e.qty, e.source, e.flaws ?? [], undefined, e.refined);
      return;
    case 'take_item':
      takeItem(draft, ctx, e.item, e.qty);
      return;
    case 'take_instance':
      takeFromInstance(draft, ctx, e.instance, e.qty);
      return;
    case 'spirit_stones': {
      const before = draft.inventory.spiritStones;
      draft.inventory.spiritStones = Math.max(0, before + Math.round(e.delta));
      const change = draft.inventory.spiritStones - before;
      if (change !== 0) emit(ctx, { type: 'currency', spiritStones: change, merit: 0 });
      return;
    }
    case 'merit':
      applyMerit(draft, ctx, e.delta, e.reason, e.falsified === true);
      return;
    case 'standing': {
      const target = { kind: 'standing_gain', faction: e.faction } as const;
      const delta = e.delta > 0 ? applyModifiers(e.delta, collectModifiers(draft, ctx.content), target) : e.delta;
      draft.social.standing[e.faction] = clampSocial(draft.social.standing[e.faction] + delta);
      return;
    }
    case 'attitude':
      draft.social.attitude[e.npc] = clampSocial((draft.social.attitude[e.npc] ?? 0) + e.delta);
      return;
    case 'favor':
      draft.social.favors[e.npc] = (draft.social.favors[e.npc] ?? 0) + Math.round(e.delta);
      return;
    case 'setback':
      applySetback(draft, ctx, e.setback, e.amount, e.cause, e.meridian);
      return;
    case 'cure':
      applyCure(draft, ctx, e.setback, e.amount, e.meridian);
      return;
    case 'vitals':
      changeVitals(draft, ctx.content, e.hp ?? 0, e.qi ?? 0);
      return;
    case 'cultivation':
      gainCultivation(draft, ctx, e.amount);
      return;
    case 'tempering':
      gainTempering(draft, ctx, e.amount);
      return;
    case 'skill_xp': {
      if (!(e.amount > 0)) return;
      const current = ch.skills[e.skill];
      const gain = Math.max(0, Math.round(e.amount * (1 - current / 120)));
      ch.skills[e.skill] = Math.min(SKILL_MAX, current + gain);
      return;
    }
    case 'manual_mastery': {
      const progress = ch.manuals[e.manual];
      if (!progress) return;
      progress.mastery = Math.min(100, Math.max(0, progress.mastery + Math.round(e.amount)));
      unlockTechniques(draft, ctx, e.manual);
      return;
    }
    case 'fate_tag':
      if (ch.fateTags.includes(e.tag)) return;
      ch.fateTags.push(e.tag);
      emit(ctx, { type: 'fate_tag', tag: e.tag });
      return;
    case 'learn_knowledge':
      if (!world.knowledge.includes(e.knowledge)) world.knowledge.push(e.knowledge);
      return;
    case 'clue':
      if (world.clues.includes(e.clue)) return;
      world.clues.push(e.clue);
      emit(ctx, { type: 'clue_found', clue: e.clue });
      return;
    case 'quest_stage': {
      if (world.quests[e.quest] === e.stage) return;
      const quest = ctx.content.quests.find(e.quest);
      // A finished quest is locked; an origin's quest belongs to that origin alone; and a
      // quest only moves forward through its stage list, so a repeated rumour never rewinds it.
      const stages = quest?.stages ?? [];
      const from = stages.findIndex((s) => s.id === world.quests[e.quest]);
      const to = stages.findIndex((s) => s.id === e.stage);
      if (stages[from]?.terminal !== undefined) return;
      if (quest?.origin && quest.origin !== ch.origin) return;
      if (quest && (to < 0 || to <= from)) return;
      world.quests[e.quest] = e.stage;
      emit(ctx, { type: 'quest', quest: e.quest, stage: e.stage });
      const stage = quest?.stages.find((s) => s.id === e.stage);
      if (stage && stage.onEnter.length > 0) nested(draft, stage.onEnter, ctx);
      return;
    }
    case 'learn_manual': {
      const known = ch.manuals[e.manual];
      if (!known) ch.manuals[e.manual] = { mastery: 0, corrupted: e.corrupted, solvedCells: [] };
      else if (known.corrupted !== e.corrupted) {
        // A doctored copy taints what you know; an honest one cleanses it (docs/04 §5.2).
        known.corrupted = e.corrupted;
        for (const t of ch.techniques) if (ctx.content.techniques.find(t.technique)?.manual === e.manual) t.corrupted = e.corrupted;
      }
      unlockTechniques(draft, ctx, e.manual);
      return;
    }
    case 'learn_technique':
      if (!ctx.content.techniques.find(e.technique) || ch.techniques.some((t) => t.technique === e.technique)) return;
      ch.techniques.push({ technique: e.technique, corrupted: false });
      autoSlot(draft, ctx, e.technique);
      return;
    case 'manual_cells': {
      const progress = ch.manuals[e.manual];
      if (progress) progress.solvedCells = [...new Set(e.cells.map((c) => Math.floor(c)))].filter((c) => c >= 0).sort((a, b) => a - b);
      return;
    }
    case 'reveal_flaw': {
      const inst = draft.inventory.items.find((i) => i.id === e.item);
      if (!inst || !inst.flaws.some((f) => f.kind === e.flaw)) return;
      if (inst.appraisals.some((a) => a.revealed.includes(e.flaw))) return;
      inst.appraisals.push({ by: 'self', slot: draft.calendar.slot, outcome: 'revealed', verdict: 'flawed', revealed: [e.flaw], suspected: [] });
      draft.stats.scrutinyReveals += 1;
      noteRevealed(draft, [e.flaw]);
      return;
    }
    case 'breakthrough':
      if (breakThrough(draft, ctx)) restoreVitals(draft, ctx.content);
      return;
    case 'chance':
      if (roll(draft, 'world', (rng) => rng.chance(e.chance))) nested(draft, e.effects, ctx);
      return;
    case 'start_battle':
      startBattle(draft, ctx, e.encounter, (effects) => nested(draft, effects, ctx));
      return;
    case 'rival_merit': {
      const rival = draft.rivals[e.rival];
      if (rival) rival.merit = Math.max(0, rival.merit + Math.round(e.delta));
      return;
    }
    case 'expose_rival':
      exposeRival(draft, ctx, e.rival, 'player');
      return;
    case 'when': {
      const branch = evaluateCondition(draft, e.cond, ctx.content) ? e.effects : (e.otherwise ?? []);
      if (branch.length > 0) nested(draft, branch, ctx);
      return;
    }
    case 'pact': {
      const follow = changePact(draft, e.rival, e.pact);
      if (follow.length > 0) nested(draft, follow, ctx);
      return;
    }
    case 'testimony':
      buyTestimony(draft, ctx, e.rival);
      return;
    case 'consume_slot':
      ctx.consumeSlot ??= e.reason;
      return;
    case 'end_run':
      endRun(draft, ctx, e.reason, e.cause);
      return;
    default:
      assertNever(e, 'applyEffect');
  }
}
