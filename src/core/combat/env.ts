/**
 * @module core/combat/env
 * What the pure battle engine is handed for one step (docs/05 §8): content,
 * the `combat` RNG stream, an event sink, a sink for effects on the *run*
 * (the forbidden art's Heart Demon cost) and the optional AllyBrains.
 * Nothing here is persisted: brains are code, re-supplied by the caller.
 */
import type { Rng } from '../rng/prng.ts';
import type {
  BattleEvent,
  BattleState,
  CombatantId,
  CombatantState,
  ContentDB,
  DeclaredIntent,
  Effect,
  IntentDef,
} from '../schema/index.ts';
import { BATTLE_LOG_CAP } from './constants.ts';

/** What an ally may do when a hook fires (docs/05 §8). */
export type AllyReaction =
  /** "Guard an ally": the reacting ally takes the blow instead. */
  | { readonly kind: 'redirect' }
  /** "Ren Jiu shouts a warning": the declared intent's true face is shown. */
  | { readonly kind: 'reveal' }
  /** Steps in sooner on the timeline. */
  | { readonly kind: 'hasten'; readonly ticks: number };

/**
 * Reaction hooks for AI-controlled allies. Each returns a reaction or null.
 * Hooks see the live state but must not mutate it; the engine applies the
 * returned reaction.
 */
export interface AllyBrain {
  onAllyTargeted?(battle: BattleState, self: CombatantState, ally: CombatantState, attacker: CombatantState, intent: IntentDef): AllyReaction | null;
  onAllyCountered?(battle: BattleState, self: CombatantState, ally: CombatantState, attacker: CombatantState): AllyReaction | null;
  onIntentDeclared?(battle: BattleState, self: CombatantState, declarer: CombatantState, declared: Readonly<DeclaredIntent>): AllyReaction | null;
}

export interface CombatEnv {
  readonly content: ContentDB;
  /** The run's `combat` stream (presentation never touches it). */
  readonly rng: Rng;
  readonly emit: (event: BattleEvent) => void;
  /** Effects on the run itself (Heart Demon from the forbidden art …), applied by the caller. */
  readonly runEffect: (effect: Effect) => void;
  readonly brains?: Readonly<Partial<Record<CombatantId, AllyBrain>>>;
}

/** Appends a line to the battle log, keeping the last BATTLE_LOG_CAP. */
export function log(battle: BattleState, text: string): void {
  battle.log.push({ turn: battle.turn, text });
  if (battle.log.length > BATTLE_LOG_CAP) battle.log.splice(0, battle.log.length - BATTLE_LOG_CAP);
}
