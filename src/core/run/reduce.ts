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
 * Free actions (step, equip, slot_technique, use_item) never advance the slot
 * unless content explicitly fires `consume_slot`. While an activity is pending,
 * only its resolution commands and `abandon_run` are accepted.
 */
import { endRun, newContext, type EffectContext } from '../rules/context.ts';
import { clampVitals } from '../rules/vitals.ts';
import type { ContentDB, DomainEvent, GameCommand, RunSaveState } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { commitActivity, expeditionChoice } from './activities.ts';
import { equip, slotTechnique, step, useItem } from './freeActions.ts';
import { autoResolveMinigame } from './minigameStub.ts';
import { endSlot } from './pipeline.ts';

export interface ReduceResult {
  readonly run: RunSaveState;
  readonly events: readonly DomainEvent[];
}

const NOT_YET: Readonly<Partial<Record<GameCommand['type'], string>>> = {
  interact: 'interacting with the world arrives with the M2 diorama',
  talk: 'dialogue arrives with the M6 cRPG layer',
  choose: 'dialogue arrives with the M6 cRPG layer',
  scrutinize: 'scrutiny arrives with M5',
  request_appraisal: 'appraisers arrive with M5',
  buy: 'merchants arrive with M5',
  sell: 'merchants arrive with M5',
  resolve_minigame: 'played minigames arrive with M4; use auto_resolve_minigame',
  battle: 'turn-based battles arrive with M3',
  choose_inheritance: 'the Inheritance arrives with M7',
};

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
  if (draft.pending && !RESOLVING.has(cmd.type)) return 'finish the current activity first';
  switch (cmd.type) {
    case 'step':
      return step(draft, ctx, cmd.dir);
    case 'equip':
      return equip(draft, ctx, cmd.item, cmd.slot);
    case 'slot_technique':
      return slotTechnique(draft, ctx, cmd.stance, cmd.slot, cmd.technique);
    case 'use_item':
      return useItem(draft, ctx, cmd.item);
    case 'commit_activity':
      return commitActivity(draft, ctx, cmd.params);
    case 'auto_resolve_minigame':
      return autoResolveMinigame(draft, ctx);
    case 'expedition_choice':
      return expeditionChoice(draft, ctx, cmd.option);
    case 'abandon_run':
      endRun(draft, ctx, 'abandoned', 'abandoned by the disciple');
      return null;
    case 'interact':
    case 'talk':
    case 'choose':
    case 'scrutinize':
    case 'request_appraisal':
    case 'buy':
    case 'sell':
    case 'resolve_minigame':
    case 'battle':
    case 'choose_inheritance':
      return NOT_YET[cmd.type] ?? 'not available yet';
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
  if (ctx.consumeSlot !== null && !draft.ended && draft.pending === null) endSlot(draft, ctx, null);
  clampVitals(draft, content);
  return { run: draft, events: ctx.events };
}
