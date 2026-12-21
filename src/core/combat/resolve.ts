/**
 * @module core/combat/resolve
 * Applying CombatEffects inside a battle (docs/05 §3–§4): hits, posture and
 * Stagger 崩, statuses and their riders, timeline pushes, executing a
 * declared intent against each target's stance, and firing counters.
 *
 * Who receives an effect: when the source targets `self` / allies, every
 * effect lands on those targets; otherwise heal, restore_qi, cleanse, hasten
 * and self_damage land on the user and the rest on the targets.
 */
import type {
  BattleState,
  CombatantState,
  CombatEffect,
  CounterOutcome,
  ElementTag,
  IntentDef,
  RelicCounterRider,
  StatusId,
  TargetRule,
} from '../schema/index.ts';
import { pickTargets } from './ai.ts';
import {
  BURN_HEAL_MULT,
  CHILL_DELAY_TICKS,
  FLOW_MAX,
  FORBIDDEN_HEART_DEMON_CHANCE,
  FORBIDDEN_REFLECT,
  VARIANT_RIDERS,
  WEAPON_RIDERS,
} from './constants.ts';
import { log, type AllyBrain, type AllyReaction, type CombatEnv } from './env.ts';
import { computeHit, postureHit, resolveOutcome } from './formulas.ts';
import { shiftTimeline } from './timeline.ts';
import { addStatus, combatant, consumeStatus, hasStatus, living } from './stats.ts';

const FRIENDLY_RULES: ReadonlySet<TargetRule> = new Set(['self', 'single_ally', 'all_allies']);
const USER_EFFECTS: ReadonlySet<CombatEffect['kind']> = new Set(['heal', 'restore_qi', 'cleanse', 'hasten', 'self_damage']);

type Rider = { readonly status: StatusId; readonly turns: number; readonly chance: number };

/** How one source (technique, intent, counter, basic attack, item) is being used. */
export interface Use {
  readonly user: CombatantState;
  readonly targets: readonly CombatantState[];
  readonly rule: TargetRule;
  /** Telegraphed outcome for each target (intents only). */
  readonly outcome: CounterOutcome | null;
  readonly technique: boolean;
  readonly counter: boolean;
  readonly powerMult: number;
  /** Neutral damage of the blow being countered (for reflect_qi). */
  readonly blow?: { readonly damage: number; readonly element: ElementTag };
  /** Status rider on damaging hits (weapon riders). */
  readonly rider?: Rider;
}

function emitFlow(env: CombatEnv, c: CombatantState, stacks: number): void {
  if (c.flow === stacks) return;
  c.flow = stacks;
  env.emit({ kind: 'flow', actor: c.id, stacks });
}

export function gainFlow(env: CombatEnv, c: CombatantState): void {
  emitFlow(env, c, Math.min(FLOW_MAX, c.flow + 1));
}

export function clearFlow(env: CombatEnv, c: CombatantState): void {
  emitFlow(env, c, 0);
}

/** Cancels a declared intent (stagger, interrupt). */
function cancelDeclared(env: CombatEnv, c: CombatantState): void {
  if (!c.declared) return;
  c.declared = null;
  env.emit({ kind: 'interrupted', target: c.id });
}

export function defeat(battle: BattleState, env: CombatEnv, c: CombatantState): void {
  if (c.defeated) return;
  c.hp = 0;
  c.defeated = true;
  c.declared = null;
  env.emit({ kind: 'defeated', target: c.id });
  log(battle, `${c.name} falls.`);
}

/** HP and posture loss on one combatant; posture 0 Staggers (docs/05 §3.3). */
export function dealDamage(battle: BattleState, env: CombatEnv, target: CombatantState, amount: number, posture: number, element: ElementTag): void {
  if (target.defeated) return;
  const hp = Math.max(0, Math.round(amount));
  const pd = Math.max(0, Math.round(posture));
  target.hp = Math.max(0, target.hp - hp);
  target.posture = Math.max(0, target.posture - pd);
  if (hp > 0 || pd > 0) target.hitSinceTurn = true;
  env.emit({ kind: 'damage', target: target.id, amount: hp, posture: pd, element });
  if (target.hp <= 0) {
    defeat(battle, env, target);
    return;
  }
  if (target.posture <= 0 && !hasStatus(target, 'stagger')) {
    target.posture = 0;
    addStatus(target, 'stagger', 1);
    env.emit({ kind: 'posture_broken', target: target.id });
    cancelDeclared(env, target);
    log(battle, `${target.name} is Staggered!`);
  }
}

export function applyStatus(battle: BattleState, env: CombatEnv, target: CombatantState, status: StatusId, turns: number): void {
  if (target.defeated || turns <= 0) return;
  addStatus(target, status, turns);
  if (status === 'chill') shiftTimeline(battle, target, CHILL_DELAY_TICKS);
  env.emit({ kind: 'status', target: target.id, status, turns });
}

function heal(env: CombatEnv, c: CombatantState, amount: number): void {
  if (c.defeated) return;
  const amt = Math.round(amount * (hasStatus(c, 'burn') ? BURN_HEAL_MULT : 1));
  const before = c.hp;
  c.hp = Math.min(c.stats.maxHp, c.hp + Math.max(0, amt));
  if (c.hp > before) env.emit({ kind: 'heal', target: c.id, amount: c.hp - before });
}

function rollRider(battle: BattleState, env: CombatEnv, target: CombatantState, rider: Rider | undefined): void {
  if (!rider || target.defeated) return;
  if (env.rng.chance(rider.chance)) applyStatus(battle, env, target, rider.status, rider.turns);
}

/** Damage dealt by one `damage` effect; returns HP lost. */
function strike(battle: BattleState, env: CombatEnv, use: Use, target: CombatantState, eff: Extract<CombatEffect, { kind: 'damage' }>): number {
  const hit = computeHit(
    env.content,
    use.user,
    target,
    {
      power: eff.power,
      element: eff.element,
      scaling: eff.scaling,
      pierceGuard: eff.pierceGuard === true,
      outcome: use.outcome,
      counter: use.counter,
      technique: use.technique,
      powerMult: use.powerMult,
    },
    env.rng.float(),
  );
  if (hit.damage <= 0 && hit.posture <= 0) return 0;
  consumeStatus(target, 'guarded');
  dealDamage(battle, env, target, hit.damage, hit.posture, eff.element);
  rollRider(battle, env, target, VARIANT_RIDERS[eff.element]);
  rollRider(battle, env, target, use.rider);
  return hit.damage;
}

/** Applies a list of effects for one use; returns HP damage dealt per target id. */
export function applyEffects(battle: BattleState, env: CombatEnv, use: Use, effects: readonly CombatEffect[]): Map<string, number> {
  const dealt = new Map<string, number>();
  const friendly = FRIENDLY_RULES.has(use.rule);
  for (const eff of effects) {
    if (use.user.defeated && eff.kind !== 'self_damage') break;
    const recipients = !friendly && USER_EFFECTS.has(eff.kind) ? [use.user] : use.targets;
    for (const t of recipients) {
      if (t.defeated) continue;
      switch (eff.kind) {
        case 'damage':
          dealt.set(t.id, (dealt.get(t.id) ?? 0) + strike(battle, env, use, t, eff));
          break;
        case 'posture_damage': {
          const pd = postureHit(env.content, use.user, eff.amount, use.outcome);
          if (pd > 0) dealDamage(battle, env, t, 0, pd, 'none');
          break;
        }
        case 'heal':
          heal(env, t, eff.amount);
          break;
        case 'restore_qi':
          t.qi = Math.min(t.stats.maxQi, t.qi + Math.max(0, eff.amount));
          break;
        case 'apply_status':
          if (use.outcome !== 'counter' && env.rng.chance(eff.chance)) applyStatus(battle, env, t, eff.status, eff.turns);
          break;
        case 'cleanse':
          t.statuses = t.statuses.filter((s) => !eff.statuses.includes(s.status));
          break;
        case 'interrupt': {
          const intent = t.declared ? env.content.intents.find(t.declared.intent) : undefined;
          if (intent?.interruptible) {
            cancelDeclared(env, t);
            log(battle, `${t.name}'s ${intent.name} is interrupted!`);
          }
          break;
        }
        case 'reflect_qi':
          if (use.blow && use.blow.damage > 0) {
            const amount = Math.max(1, Math.round(use.blow.damage * eff.ratio));
            dealDamage(battle, env, t, amount, 0, use.blow.element);
          }
          break;
        case 'delay':
          shiftTimeline(battle, t, eff.ticks);
          break;
        case 'hasten':
          shiftTimeline(battle, t, -eff.ticks);
          break;
        case 'self_damage': {
          const amount = Math.max(1, Math.round(use.user.stats.maxHp * eff.ratioMaxHp));
          env.emit({ kind: 'backlash', target: use.user.id, amount });
          dealDamage(battle, env, use.user, amount, 0, 'none');
          break;
        }
        case 'force_stance':
          if (t.kit && t.stance !== eff.stance) {
            t.stance = eff.stance;
            t.stanceHeldTurns = 0;
            env.emit({ kind: 'stance_shifted', actor: t.id, stance: eff.stance, backlash: 0 });
            log(battle, `${t.name} is knocked into ${eff.stance} stance.`);
          }
          break;
      }
    }
  }
  return dealt;
}

/** First AllyBrain reaction among `holder`'s living side-mates (excluding `except`). */
function allyReaction(
  battle: BattleState,
  env: CombatEnv,
  side: CombatantState['side'],
  except: CombatantState,
  ask: (brain: AllyBrain, self: CombatantState) => AllyReaction | null | undefined,
): { self: CombatantState; reaction: AllyReaction } | null {
  for (const self of living(battle, side)) {
    if (self.id === except.id) continue;
    const brain = env.brains?.[self.id];
    if (!brain) continue;
    const reaction = ask(brain, self);
    if (reaction) return { self, reaction };
  }
  return null;
}

export function applyHasten(battle: BattleState, c: CombatantState, reaction: AllyReaction): void {
  if (reaction.kind === 'hasten') shiftTimeline(battle, c, -reaction.ticks);
}

/** The neutral damage a blow would deal to `defender` (for reflections), without rolling. */
function neutralBlow(env: CombatEnv, attacker: CombatantState, defender: CombatantState, intent: IntentDef): { damage: number; element: ElementTag } {
  const dmg = intent.effects.find((e) => e.kind === 'damage');
  if (!dmg || dmg.kind !== 'damage') return { damage: 0, element: 'none' };
  const hit = computeHit(
    env.content,
    attacker,
    defender,
    { power: dmg.power, element: dmg.element, scaling: dmg.scaling, pierceGuard: dmg.pierceGuard === true, outcome: null, counter: false, technique: false, powerMult: 1 },
    0.5,
  );
  return { damage: hit.neutral, element: dmg.element };
}

/** A worn relic answers the counter (the Moon-Drinking Scabbard): Qi back, and the first listed affliction washed off. */
function relicAnswers(battle: BattleState, defender: CombatantState, rider: RelicCounterRider): void {
  const before = defender.qi;
  defender.qi = Math.min(defender.stats.maxQi, defender.qi + rider.restoreQi);
  const washed = defender.statuses.find((s) => rider.cleanseOne.includes(s.status));
  if (washed) defender.statuses = defender.statuses.filter((s) => s !== washed);
  if (defender.qi > before || washed) log(battle, `The scabbard drinks the blow: ${defender.name} draws Qi back${washed ? ` and sheds ${washed.status}` : ''}.`);
}

/** Fires the defender's Counter-Art (if slotted and affordable) or its stance's base counter. */
export function fireCounter(battle: BattleState, env: CombatEnv, defender: CombatantState, attacker: CombatantState, intent: IntentDef): void {
  const stance = defender.stance;
  if (!stance) return;
  const artId = defender.kit?.stances[stance].counterArt ?? null;
  const art = artId ? env.content.techniques.find(artId) : undefined;
  let effects: readonly CombatEffect[] = env.content.stances.get(stance).baseCounter;
  let name = `${env.content.stances.get(stance).name}`;
  const affordable = art && defender.qi >= art.qiCost && !(art.qiCost > 0 && hasStatus(defender, 'sealed'));
  if (art && affordable) {
    defender.qi -= art.qiCost;
    effects = art.effects;
    name = art.name;
    if (defender.kit?.corrupted.includes(art.id) && art.corruption && env.rng.chance(art.corruption.backlashChance)) {
      effects = art.corruption.effects;
      log(battle, `The tampered ${art.name} twists in ${defender.name}'s meridians!`);
    }
  }
  log(battle, `${defender.name} counters with ${name}!`);
  gainFlow(env, defender);
  applyEffects(battle, env, { user: defender, targets: [attacker], rule: 'single_enemy', outcome: null, technique: art !== undefined && affordable === true, counter: true, powerMult: 1, blow: neutralBlow(env, attacker, defender, intent) }, effects);
  const push = defender.kit?.weaponKind ? WEAPON_RIDERS[defender.kit.weaponKind].guardCounterDelay : undefined;
  if (push && stance === 'guard') shiftTimeline(battle, attacker, push);
  for (const rider of defender.kit?.counterRiders ?? []) if (rider.stance === stance) relicAnswers(battle, defender, rider);
  const ally = allyReaction(battle, env, defender.side, defender, (b, self) => b.onAllyCountered?.(battle, self, defender, attacker));
  if (ally) applyHasten(battle, ally.self, ally.reaction);
}

/** Executes the actor's declared intent against each target's stance (docs/05 §4.2). */
export function executeIntent(battle: BattleState, env: CombatEnv, actor: CombatantState): void {
  const decl = actor.declared;
  if (!decl) return;
  actor.declared = null;
  const intent = env.content.intents.get(decl.intent);
  if (decl.shown !== decl.intent) env.emit({ kind: 'phantom_revealed', actor: actor.id, shown: decl.shown });
  env.emit({ kind: 'intent_executed', actor: actor.id, intent: intent.id });
  log(battle, `${actor.name}: ${intent.name}!`);

  const single = intent.target === 'single_enemy' || intent.target === 'single_ally';
  let ids = decl.targets.filter((id) => combatant(battle, id)?.defeated === false);
  if (!single || ids.length === 0) ids = pickTargets(battle, actor, intent.target, env.rng, ids);
  for (const id of ids) {
    if (actor.defeated) break;
    let target = combatant(battle, id);
    if (!target || target.defeated) continue;
    if (single) {
      const t = target;
      const guard = allyReaction(battle, env, t.side, t, (b, self) => b.onAllyTargeted?.(battle, self, t, actor, intent));
      if (guard?.reaction.kind === 'redirect') {
        log(battle, `${guard.self.name} steps in front of ${t.name}!`);
        target = guard.self;
      } else if (guard) applyHasten(battle, guard.self, guard.reaction);
    }
    const { outcome, forbidden } = resolveOutcome(env.content, target, intent.class);
    if (target.stance !== null) env.emit({ kind: 'counter', defender: target.id, attacker: actor.id, stance: target.stance, outcome });
    if (outcome === 'counter') {
      fireCounter(battle, env, target, actor, intent);
      continue;
    }
    const dealt = applyEffects(battle, env, { user: actor, targets: [target], rule: intent.target, outcome, technique: false, counter: false, powerMult: 1 }, intent.effects);
    const hpLost = dealt.get(target.id) ?? 0;
    if ((outcome === 'exposed' || outcome === 'neutral') && hpLost > 0 && target.stance !== null) clearFlow(env, target);
    if (forbidden && hpLost > 0) {
      log(battle, `The Reflected Moon turns the blow back on ${actor.name}.`);
      dealDamage(battle, env, actor, Math.max(1, Math.round(hpLost * FORBIDDEN_REFLECT)), 0, 'water');
      if (env.rng.chance(FORBIDDEN_HEART_DEMON_CHANCE)) {
        env.runEffect({ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'the Reflected Moon' });
        log(battle, 'Something in the reflection smiles back.');
      }
    }
  }
}
