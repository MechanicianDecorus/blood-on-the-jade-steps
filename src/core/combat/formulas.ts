/**
 * @module core/combat/formulas
 * Damage, posture and outcome math (docs/05 §3.2–§3.4, §4.2):
 *
 *   raw    = power × (1 + atk/50) × 50/(50 + def)
 *   damage = max(1, round(raw × elem × affin × weak × stance × tech × focus
 *                          × flow × stagger × var × outcome × guarded))
 *   posture from a hit = ⌈raw-chain-before-outcome × 0.5 × postureTakenMult × weapon⌉
 *
 * `pierceGuard` ignores Iron Deflect's defense multiplier and mitigates at
 * ×0.75. Everything here is a pure read; callers consume one-shot statuses.
 */
import { applyModifiers } from '../rules/modifiers.ts';
import type {
  CombatantState,
  ContentDB,
  CounterOutcome,
  ElementTag,
  IntentClass,
  Modifier,
  Stance,
} from '../schema/index.ts';
import { elementalMultiplier, generates, overcomes } from '../wuxing.ts';
import {
  GUARDED_DAMAGE_MULT,
  PIERCE_GUARD_MITIGATE,
  POSTURE_FROM_DAMAGE,
  STAGGER_DAMAGE_MULT,
  WEAPON_RIDERS,
} from './constants.ts';
import { effectiveStats, flowMult, hasStatus } from './stats.ts';

/** power × (1 + atk/50) × 50/(50 + def), unrounded. */
export function rawDamage(power: number, atk: number, def: number): number {
  return power * (1 + atk / 50) * (50 / (50 + Math.max(0, def)));
}

/** Best multiplier for the defender over its elements; raw force ('none') is always ×1. */
export function elementMultiplierVs(attack: ElementTag, defElements: readonly ElementTag[]): number {
  if (attack === 'none' || defElements.length === 0) return 1;
  let best = Infinity;
  for (const d of defElements) best = Math.min(best, elementalMultiplier(attack, d));
  return best;
}

/** Root affinity of a stance-holder (protagonist) for the element it attacks with. */
export function affinityMult(attacker: CombatantState, element: ElementTag): number {
  const kit = attacker.kit;
  if (!kit || element === 'none') return 1;
  return kit.rootElements.includes(element) ? kit.rootAffinity : kit.offAffinity;
}

/** Root weakness of a stance-holder struck by an element that overcomes one of its root elements. */
export function weaknessMult(defender: CombatantState, element: ElementTag): number {
  const kit = defender.kit;
  if (!kit || element === 'none') return 1;
  return kit.rootElements.some((r) => overcomes(element, r)) ? kit.weaknessMult : 1;
}

function product(mods: readonly Modifier[] | undefined, target: Modifier['target']): number {
  return mods ? applyModifiers(1, mods, target) : 1;
}

/** Π stance_power (and counter_power for counters) × element_power × weapon counter rider. */
export function stancePowerMult(attacker: CombatantState, element: ElementTag, counter: boolean): number {
  const kit = attacker.kit;
  const stance = attacker.stance;
  if (!kit || !stance) return 1;
  const mods = kit.powerMods[stance];
  let mult = product(mods, { kind: 'stance_power', stance });
  if (element !== 'none') mult *= product(mods, { kind: 'element_power', element });
  if (counter) {
    mult *= product(mods, { kind: 'counter_power', stance });
    const rider = kit.weaponKind ? WEAPON_RIDERS[kit.weaponKind].counterPower : undefined;
    if (rider && rider.stance === stance) mult *= rider.mult;
  }
  return mult;
}

/** Π technique_power_mult rules (Qi Deviation stages, fractured arm meridians). */
export function techniquePowerMult(c: CombatantState): number {
  let mult = 1;
  for (const r of c.rules) if (r.kind === 'technique_power_mult') mult *= r.mult;
  return mult;
}

/** Weapon rider on posture dealt (sabre ×1.25). */
export function weaponPostureMult(c: CombatantState): number {
  return (c.kit?.weaponKind ? WEAPON_RIDERS[c.kit.weaponKind].postureMult : undefined) ?? 1;
}

/** Damage-taken multiplier of an outcome; pierceGuard turns guard's mitigation into ×0.75. */
export function outcomeDamageMult(content: ContentDB, outcome: CounterOutcome | null, pierceGuard: boolean, stance: Stance | null): number {
  if (outcome === null) return 1;
  if (outcome === 'mitigate' && pierceGuard && stance === 'guard') return PIERCE_GUARD_MITIGATE;
  return content.counterOutcomes.get(outcome).damageTakenMult;
}

export function outcomePostureMult(content: ContentDB, outcome: CounterOutcome | null): number {
  return outcome === null ? 1 : content.counterOutcomes.get(outcome).postureTakenMult;
}

/** Defense against attack-scaled blows; pierceGuard strips the guard stance's defense multiplier. */
export function defenseAgainst(content: ContentDB, defender: CombatantState, pierceGuard: boolean): number {
  const def = effectiveStats(defender).defense;
  if (!pierceGuard || defender.stance !== 'guard' || !defender.kit) return def;
  const guardMul = applyModifiers(1, content.stances.get('guard').modifiers, { kind: 'derived', stat: 'defense' });
  return guardMul > 0 ? Math.round(def / guardMul) : def;
}

export interface HitSpec {
  readonly power: number;
  readonly element: ElementTag;
  readonly scaling: 'attack' | 'qi_attack';
  readonly pierceGuard: boolean;
  /** Telegraphed outcome vs the defender's stance; null for untelegraphed hits. */
  readonly outcome: CounterOutcome | null;
  /** A Counter-Art or base counter (counter_power applies). */
  readonly counter: boolean;
  /** A technique cast (technique_power_mult applies). */
  readonly technique: boolean;
  /** Extra power multiplier (focused …). */
  readonly powerMult: number;
}

export interface HitResult {
  /** Damage before the outcome and guarded multipliers (what a neutral blow would deal, unrounded). */
  readonly neutral: number;
  readonly damage: number;
  readonly posture: number;
}

/** One damaging hit. `variance` is a [0, 1) roll from the combat stream. */
export function computeHit(content: ContentDB, attacker: CombatantState, defender: CombatantState, spec: HitSpec, variance: number): HitResult {
  const as = effectiveStats(attacker);
  const ds = effectiveStats(defender);
  const atk = spec.scaling === 'attack' ? as.attack : as.qiAttack;
  const def = spec.scaling === 'attack' ? defenseAgainst(content, defender, spec.pierceGuard) : ds.qiDefense;
  const neutral =
    rawDamage(spec.power, atk, def) *
    elementMultiplierVs(spec.element, defender.defElements) *
    affinityMult(attacker, spec.element) *
    weaknessMult(defender, spec.element) *
    stancePowerMult(attacker, spec.element, spec.counter) *
    (spec.technique ? techniquePowerMult(attacker) : 1) *
    spec.powerMult *
    flowMult(attacker) *
    (hasStatus(defender, 'stagger') ? STAGGER_DAMAGE_MULT : 1) *
    (0.95 + 0.1 * variance);
  if (spec.outcome === 'counter') return { neutral, damage: 0, posture: 0 };
  const taken = outcomeDamageMult(content, spec.outcome, spec.pierceGuard, defender.stance);
  const guarded = hasStatus(defender, 'guarded') ? GUARDED_DAMAGE_MULT : 1;
  const damage = Math.max(1, Math.round(neutral * taken * guarded));
  const posture = Math.ceil(neutral * POSTURE_FROM_DAMAGE * outcomePostureMult(content, spec.outcome) * weaponPostureMult(attacker));
  return { neutral, damage, posture };
}

/** Explicit `posture_damage`: amount × postureTakenMult × flow × weapon rider. */
export function postureHit(content: ContentDB, attacker: CombatantState, amount: number, outcome: CounterOutcome | null): number {
  if (outcome === 'counter') return 0;
  return Math.round(amount * outcomePostureMult(content, outcome) * flowMult(attacker) * weaponPostureMult(attacker));
}

/**
 * Outcome of an intent class against a defender (docs/05 §4.2–§4.3):
 * matrix → Counter-Art upgrade (mitigate/neutral → counter, never exposed)
 * → forbidden art (exposed → mitigate) → `downgrade_counter` rules (counter → mitigate).
 * Defenders without a stance take everything neutral.
 */
export function resolveOutcome(content: ContentDB, defender: CombatantState, cls: IntentClass): { outcome: CounterOutcome; forbidden: boolean } {
  const stance = defender.stance;
  if (stance === null) return { outcome: 'neutral', forbidden: false };
  let outcome = content.counterMatrix[cls][stance];
  let forbidden = false;
  const artId = defender.kit?.stances[stance].counterArt ?? null;
  const art = artId ? content.techniques.find(artId) : undefined;
  const forbiddenArt = art?.tags.includes('forbidden') === true;
  // A forbidden art never upgrades a read to a counter; it only softens the exposure it answers.
  if (art && !forbiddenArt && art.answers?.includes(cls) && (outcome === 'mitigate' || outcome === 'neutral')) outcome = 'counter';
  if (art && forbiddenArt && outcome === 'exposed' && art.answers?.includes(cls)) {
    outcome = 'mitigate';
    forbidden = true;
  }
  if (outcome === 'counter' && defender.rules.some((r) => r.kind === 'downgrade_counter' && r.stance === stance)) outcome = 'mitigate';
  return { outcome, forbidden };
}

/** Whether a technique of `element` after one of `previous` extends a generation chain (mottled: either direction). */
export function chainsFlow(c: CombatantState, previous: ElementTag | null, element: ElementTag): boolean {
  if (previous === null || element === 'none' || previous === 'none') return false;
  if (generates(previous, element)) return true;
  return c.kit?.rootGrade === 'mottled' && generates(element, previous);
}
