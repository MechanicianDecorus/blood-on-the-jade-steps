/**
 * @module core/rules/context
 * The working state shared by effects, activities and the slot pipeline while
 * ONE command is reduced. The reducer clones the run once into a draft; every
 * helper mutates that private draft and appends DomainEvents here. Nothing
 * outside the reducer ever sees a draft. Spec: docs/01 §3.1.
 */
import { Rng } from '../rng/prng.ts';
import type {
  AssessmentResult,
  ContentDB,
  DomainEvent,
  RngStream,
  RunEndKind,
  RunSaveState,
} from '../schema/index.ts';

export interface EffectContext {
  readonly content: ContentDB;
  readonly events: DomainEvent[];
  /** Set by a `consume_slot` effect; the reducer ends the slot once the command finishes. */
  consumeSlot: string | null;
  /** Nesting depth of effect lists (quest onEnter, battle rewards); bounded to stop content loops. */
  depth: number;
}

/** Content may nest effect lists (quest stages, rewards) at most this deep. */
export const MAX_EFFECT_DEPTH = 8;

export function newContext(content: ContentDB): EffectContext {
  return { content, events: [], consumeSlot: null, depth: 0 };
}

export function emit(ctx: EffectContext, event: DomainEvent): void {
  ctx.events.push(event);
}

/**
 * Roll on one named stream of the draft and write the advanced state back.
 * The draft equivalent of `withStream` (core/rng/streams.ts).
 */
export function roll<R>(draft: RunSaveState, stream: RngStream, fn: (rng: Rng) => R): R {
  const rng = Rng.fromState(draft.rng[stream]);
  const result = fn(rng);
  draft.rng[stream] = rng.state();
  return result;
}

/** End the run once (later calls are ignored); clears any pending activity and battle. */
export function endRun(
  draft: RunSaveState,
  ctx: EffectContext,
  kind: RunEndKind,
  cause: string,
  assessment: AssessmentResult | null = null,
): void {
  if (draft.ended) return;
  draft.ended = { kind, slot: draft.calendar.slot, cause, assessment };
  draft.pending = null;
  draft.battle = null;
  draft.dialogue = null;
  emit(ctx, { type: 'run_ended', kind, cause });
}
