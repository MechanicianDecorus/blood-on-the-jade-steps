/**
 * @module core/run/reduce
 * `reduce(run, cmd, content) → { run, events }`: the pure State Bridge reducer
 * (docs/01 §3–§4). The input run is never mutated: the reducer clones it once
 * into a private draft, routes the command, and returns the draft plus the
 * DomainEvents it produced.
 *
 * Player input never throws. Malformed, illegal or not-yet-implemented commands
 * return the ORIGINAL run with a single `{ type: 'denied', reason }` event (the
 * reason names the milestone that delivers a missing feature). Content bugs and
 * broken invariants still throw `InvariantError`: they must fail loudly.
 *
 * Free actions (step, interact, equip, slot_technique, use_item, and since M5 talk,
 * eavesdrop, accuse, scrutinize, request_appraisal, buy, sell) never advance the
 * slot unless content explicitly fires `consume_slot`. While an activity is pending,
 * only its resolution commands and `abandon_run` are accepted; while a battle
 * runs, only `battle` commands and `abandon_run` (core/run/battle.ts). Since M6
 * a conversation is modal too (`choose`, `end_dialogue`, `abandon_run`), and
 * Day 30 belongs to the Assessment: `advance_assessment`, the activities it
 * opens, and preparing one's kit (equip, slot_technique, use_item). Since M7,
 * `commit_qiyu` kneels at a found Qiyu and `choose_inheritance` takes its reward
 * (core/qiyu/inheritance.ts).
 */
import { advanceAssessment } from '../narrative/assessment.ts';
import { choose, endDialogue } from '../narrative/dialogue.ts';
import { endRun, newContext, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { clampVitals } from '../rules/vitals.ts';
import type { ContentDB, DomainEvent, GameCommand, RunSaveState } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { commitActivity } from './activities.ts';
import { expeditionChoice } from '../world/expeditions.ts';
import { battleCommand } from './battle.ts';
import { equip, interact, slotTechnique, step, useItem } from './freeActions.ts';
import { autoResolveMinigame, resolveMinigame } from './minigames.ts';
import { endSlot } from './pipeline.ts';
import { chooseInheritance, commitQiyu } from '../qiyu/inheritance.ts';
import { accuse } from '../rivals/accuse.ts';
import { requestAppraisal } from '../scrutiny/appraise.ts';
import { scrutinize } from '../scrutiny/scrutinize.ts';
import { buy, sell } from '../world/merchants.ts';
import { eavesdrop, talk } from '../world/social.ts';

const IN_DIALOGUE: ReadonlySet<GameCommand['type']> = new Set(['choose', 'end_dialogue', 'abandon_run']);
const ON_DAY_30: ReadonlySet<GameCommand['type']> = new Set([
  'advance_assessment',
  'resolve_minigame',
  'auto_resolve_minigame',
  'battle',
  'equip',
  'slot_technique',
  'use_item',
  'abandon_run',
]);

export interface ReduceResult {
  readonly run: RunSaveState;
  readonly events: readonly DomainEvent[];
}

const RESOLVING: ReadonlySet<GameCommand['type']> = new Set([
  'auto_resolve_minigame',
  'resolve_minigame',
  'expedition_choice',
  'choose_inheritance',
  'battle',
  'abandon_run',
]);

export function denied(run: RunSaveState, reason: string): ReduceResult {
  return { run, events: [{ type: 'denied', reason }] };
}

/** Route one command onto the draft. Returns a denial reason, or null when applied. */
function route(draft: RunSaveState, cmd: GameCommand, ctx: EffectContext): string | null {
  if (draft.battle && cmd.type !== 'battle' && cmd.type !== 'abandon_run') return 'finish the battle first';
  if (draft.pending && !RESOLVING.has(cmd.type)) return 'finish the current activity first';
  if (draft.dialogue && !IN_DIALOGUE.has(cmd.type)) return 'finish the conversation first';
  if (draft.assessment && !ON_DAY_30.has(cmd.type)) return 'Day 30 belongs to the Assessment';
  switch (cmd.type) {
    case 'step':
      return step(draft, ctx, cmd.dir);
    case 'interact':
      return interact(draft, ctx, cmd.target);
    case 'equip':
      return equip(draft, ctx, cmd.item, cmd.slot);
    case 'slot_technique':
      return slotTechnique(draft, ctx, cmd.stance, cmd.slot, cmd.technique);
    case 'use_item':
      return useItem(draft, ctx, cmd.item);
    case 'commit_activity':
      return commitActivity(draft, ctx, cmd.params);
    case 'resolve_minigame':
      return resolveMinigame(draft, ctx, cmd.inputs, cmd.endTick);
    case 'auto_resolve_minigame':
      return autoResolveMinigame(draft, ctx);
    case 'expedition_choice':
      return expeditionChoice(draft, ctx, cmd.option);
    case 'battle':
      return battleCommand(draft, ctx, cmd.command, (effects) => applyEffectsTo(draft, effects, ctx));
    case 'abandon_run':
      endRun(draft, ctx, 'abandoned', 'abandoned by the disciple');
      return null;
    case 'talk':
      return talk(draft, ctx, cmd.npc);
    case 'choose':
      return choose(draft, ctx, cmd.choice);
    case 'end_dialogue':
      return endDialogue(draft, ctx);
    case 'advance_assessment':
      return advanceAssessment(draft, ctx);
    case 'eavesdrop':
      return eavesdrop(draft, ctx, cmd.npc);
    case 'accuse':
      return accuse(draft, ctx, cmd.judge, cmd.rival, cmd.evidence);
    case 'scrutinize':
      return scrutinize(draft, ctx, cmd.target);
    case 'request_appraisal':
      return requestAppraisal(draft, ctx, cmd.appraiser, cmd.item, cmd.payWith);
    case 'buy':
      return buy(draft, ctx, cmd.merchant, cmd.index);
    case 'sell':
      return sell(draft, ctx, cmd.merchant, cmd.item);
    case 'commit_qiyu':
      return commitQiyu(draft, ctx, cmd.qiyu);
    case 'choose_inheritance':
      return chooseInheritance(draft, ctx, cmd.reward);
    default: {
      const unknown: never = cmd;
      return `unknown command ${JSON.stringify((unknown as { type?: unknown })?.type ?? null)}`;
    }
  }
}

export function reduce(run: RunSaveState, cmd: GameCommand, content: ContentDB): ReduceResult {
  if (run.ended) return denied(run, 'the run has ended');
  if (cmd === null || typeof cmd !== 'object' || typeof (cmd as { type?: unknown }).type !== 'string') {
    return denied(run, 'malformed command');
  }
  const draft = cloneJson(run);
  const ctx = newContext(content);
  const reason = route(draft, cmd, ctx);
  if (reason !== null) return denied(run, reason);
  if (ctx.consumeSlot !== null && !draft.ended && draft.pending === null && draft.battle === null) endSlot(draft, ctx, null);
  clampVitals(draft, content);
  return { run: draft, events: ctx.events };
}
