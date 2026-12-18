/**
 * @module core/combat/turn
 * The battle loop (docs/05 §2). Each turn: the smallest `nextActAt` acts;
 * upkeep (damage over time, stance held +1, Qi +5%, posture +10% if unhit);
 * a Staggered combatant loses the turn (stagger cleared, posture reset);
 * a declared intent executes at `chargeLeft === 0` or charges one more turn;
 * the player is then asked for a command, while an AI declares its next
 * intent (a phantom face may be shown under Heart Demon) and moves on.
 * `runUntilInput` stops at the player's turn or when the battle ends.
 */
import { invariant } from '../assert.ts';
import type { BattleState, CombatantState, IntentDef, StatusId } from '../schema/index.ts';
import { aiProfile, chooseIntent, phantomFaces, pickTargets } from './ai.ts';
import { DOT_RATIO, MAX_BATTLE_TURNS, PHANTOM_CHANCE, POSTURE_REGEN_RATIO, QI_REGEN_RATIO } from './constants.ts';
import { log, type CombatEnv } from './env.ts';
import { applyHasten, dealDamage, executeIntent } from './resolve.ts';
import { living, protagonist, removeStatus, statusStacks } from './stats.ts';
import { advance, nextActor } from './timeline.ts';

/** Victory, defeat, or null while both sides stand. The protagonist falling is defeat. */
export function battleVerdict(battle: BattleState): 'victory' | 'defeat' | null {
  const hero = protagonist(battle);
  if ((hero && hero.defeated) || living(battle, 'allies').length === 0) return 'defeat';
  if (living(battle, 'enemies').length === 0) return 'victory';
  return null;
}

function settle(battle: BattleState): boolean {
  const verdict = battleVerdict(battle);
  if (verdict) {
    battle.phase = verdict;
    battle.active = null;
    return true;
  }
  if (battle.turn >= MAX_BATTLE_TURNS) {
    battle.phase = 'fled';
    battle.active = null;
    log(battle, 'Both sides break off, spent.');
    return true;
  }
  return false;
}

const DOT_STATUSES: readonly StatusId[] = ['bleed', 'poison', 'burn'];

/** Start-of-turn upkeep. Returns false if the actor fell to damage over time. */
function upkeep(battle: BattleState, env: CombatEnv, c: CombatantState): boolean {
  for (const status of DOT_STATUSES) {
    const dot = DOT_RATIO[status];
    const stacks = statusStacks(c, status);
    if (!dot || stacks <= 0) continue;
    dealDamage(battle, env, c, Math.max(1, Math.round(c.stats.maxHp * dot.ratio * stacks)), 0, dot.element);
    if (c.defeated) return false;
  }
  if (c.stance !== null) c.stanceHeldTurns += 1;
  c.qi = Math.min(c.stats.maxQi, c.qi + Math.round(c.stats.maxQi * QI_REGEN_RATIO));
  if (!c.hitSinceTurn) c.posture = Math.min(c.stats.maxPosture, c.posture + Math.round(c.stats.maxPosture * POSTURE_REGEN_RATIO));
  return true;
}

/** End of the actor's own turn: statuses count down, the hit flag resets. */
export function endOfTurn(c: CombatantState): void {
  for (const s of c.statuses) if (s.status !== 'stagger') s.turns -= 1;
  c.statuses = c.statuses.filter((s) => s.turns > 0);
  c.hitSinceTurn = false;
  c.turnsTaken += 1;
}

/** AI declaration (docs/05 §5); returns the declared intent's delayMult (1 if nothing was declared). */
export function declare(battle: BattleState, env: CombatEnv, c: CombatantState): number {
  const profile = aiProfile(env.content, c);
  if (!profile) return 1;
  const id = chooseIntent(battle, c, profile, env.content, env.rng);
  if (id === null) {
    log(battle, `${c.name} gathers itself.`);
    return 1;
  }
  const intent: IntentDef = env.content.intents.get(id);
  const targets = pickTargets(battle, c, intent.target, env.rng);
  let shown = intent.id;
  const facesHero = targets.some((t) => t === protagonist(battle)?.id);
  if (battle.phantomsLeft > 0 && facesHero) {
    const faces = phantomFaces(profile, intent);
    if (faces.length > 0 && env.rng.chance(PHANTOM_CHANCE)) {
      shown = env.rng.pick(faces);
      battle.phantomsLeft -= 1;
    }
  }
  c.declared = { intent: intent.id, shown, targets, chargeLeft: intent.windup };
  env.emit({ kind: 'intent_declared', actor: c.id, shown });
  const shownDef = env.content.intents.get(shown);
  log(battle, `${c.name} ${shownDef.telegraph}`);
  for (const ally of living(battle, c.side === 'allies' ? 'enemies' : 'allies')) {
    const brain = env.brains?.[ally.id];
    const decl = c.declared;
    const reaction = brain?.onIntentDeclared?.(battle, ally, c, decl);
    if (!reaction) continue;
    if (reaction.kind === 'reveal' && decl.shown !== decl.intent) {
      env.emit({ kind: 'phantom_revealed', actor: c.id, shown: decl.shown });
      decl.shown = decl.intent;
      env.emit({ kind: 'intent_declared', actor: c.id, shown: decl.shown });
      log(battle, `${ally.name} sees through the phantom!`);
    } else applyHasten(battle, ally, reaction);
  }
  return intent.delayMult;
}

/**
 * Advances the battle until the player must choose or it ends. Call with
 * phase 'resolving'. Bounded by MAX_BATTLE_TURNS.
 */
export function runUntilInput(battle: BattleState, env: CombatEnv): void {
  invariant(battle.phase === 'resolving', `runUntilInput in phase ${battle.phase}`);
  while (!settle(battle)) {
    const actor = nextActor(battle);
    if (!actor) break;
    battle.turn += 1;
    battle.clock = actor.nextActAt;
    battle.active = actor.id;
    battle.shiftsThisTurn = 0;
    env.emit({ kind: 'turn_began', actor: actor.id });
    if (!upkeep(battle, env, actor)) continue;

    if (statusStacks(actor, 'stagger') > 0) {
      removeStatus(actor, 'stagger');
      actor.posture = actor.stats.maxPosture;
      env.emit({ kind: 'turn_skipped', actor: actor.id });
      log(battle, `${actor.name} reels, losing the turn.`);
      advance(battle, actor, 1);
      endOfTurn(actor);
      continue;
    }

    if (actor.declared) {
      if (actor.declared.chargeLeft <= 0) executeIntent(battle, env, actor);
      else actor.declared.chargeLeft -= 1;
    }
    if (actor.defeated || battleVerdict(battle)) continue;

    if (actor.controller === 'player') {
      battle.phase = 'awaiting_command';
      return;
    }
    // Staggered mid-turn (a counter broke its posture): no new declaration.
    const staggered = statusStacks(actor, 'stagger') > 0;
    const delayMult = actor.declared || staggered ? 1 : declare(battle, env, actor);
    advance(battle, actor, delayMult);
    endOfTurn(actor);
  }
}
