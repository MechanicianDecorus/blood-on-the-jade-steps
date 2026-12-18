/**
 * @module core/combat/constants
 * Tuning numbers of the battle engine (docs/05 §2–§4, §7.3), in one table so
 * balance passes touch data, not branches. Timeline constants themselves live
 * in core/constants.ts (TIMELINE_BASE, FREE_STANCE_SHIFTS_PER_TURN …).
 */
import type { ElementTag, StatusId, WeaponKind } from '../schema/index.ts';

/** Untelegraphed weapon strike (class `strike` when an AI uses one). */
export const BASIC_ATTACK_POWER = 30;
/** `wait`: the next turn comes sooner and Qi refills 10% of max (docs/05 §2.1). */
export const WAIT_DELAY_MULT = 0.6;
export const WAIT_QI_RATIO = 0.1;
/** Upkeep: Qi +5% of max every own turn; posture +10% if unhit since the last one. */
export const QI_REGEN_RATIO = 0.05;
export const POSTURE_REGEN_RATIO = 0.1;
/** Posture taken from a hit: ⌈damage × 0.5⌉ (docs/05 §3.3). */
export const POSTURE_FROM_DAMAGE = 0.5;

export const STAGGER_DAMAGE_MULT = 1.5;
export const GUARDED_DAMAGE_MULT = 0.7;
export const FOCUSED_POWER_MULT = 1.2;
export const SLOWED_DELAY_MULT = 1.25;
export const CHILL_SPEED_MULT = 0.9;
export const CHILL_DELAY_TICKS = 100;
export const BURN_HEAL_MULT = 0.8;
export const POISON_MAX_STACKS = 3;
/** Damage-over-time per own turn as a share of max HP (poison × stacks). */
export const DOT_RATIO: Readonly<Partial<Record<StatusId, { readonly ratio: number; readonly element: ElementTag }>>> = {
  bleed: { ratio: 0.04, element: 'none' },
  poison: { ratio: 0.03, element: 'venom' },
  burn: { ratio: 0.05, element: 'fire' },
};

export const FLOW_MAX = 3;
export const FLOW_BONUS = 0.1;
export const FLOW_BONUS_TRI = 0.2;

/** `pierceGuard` turns guard's mitigation from ×0.5 into ×0.75 (docs/05 §3.2). */
export const PIERCE_GUARD_MITIGATE = 0.75;

/** Chance that an enemy declaration spends one of the battle's phantoms (docs/05 §5.3). */
export const PHANTOM_CHANCE = 0.4;
/** The forbidden art (`tech.reflected_moon_counter`): exposed → mitigate, reflect, Heart Demon risk. */
export const FORBIDDEN_REFLECT = 0.5;
export const FORBIDDEN_HEART_DEMON_CHANCE = 0.2;

/** Flee: 50% + 5% per point of speed over the fastest foe, clamped. */
export const FLEE_BASE = 0.5;
export const FLEE_PER_SPEED = 0.05;
export const FLEE_MIN = 0.1;
export const FLEE_MAX = 0.95;

/** A battle that has not ended after this many turns ends as a stalemate ('fled'). */
export const MAX_BATTLE_TURNS = 400;
/** Entries kept in `BattleState.log`. */
export const BATTLE_LOG_CAP = 40;

/** Variant-element riders on any damaging hit (docs/05 §3.4). */
export const VARIANT_RIDERS: Readonly<Partial<Record<ElementTag, { readonly status: StatusId; readonly turns: number; readonly chance: number }>>> = {
  lightning: { status: 'shock', turns: 1, chance: 0.2 },
  ice: { status: 'chill', turns: 1, chance: 0.3 },
  venom: { status: 'poison', turns: 2, chance: 0.3 },
};

/** Weapon-kind riders (docs/05 §7.3). */
export interface WeaponRider {
  /** Multiplies counter power while holding this stance. */
  readonly counterPower?: { readonly stance: 'sword' | 'guard' | 'evade' | 'disrupt'; readonly mult: number };
  /** Multiplies all posture damage dealt. */
  readonly postureMult?: number;
  /** Status rider on technique hits. */
  readonly techniqueRider?: { readonly status: StatusId; readonly turns: number; readonly chance: number };
  /** Status rider on basic attacks. */
  readonly basicRider?: { readonly status: StatusId; readonly turns: number; readonly chance: number };
  /** One more free stance shift on every n-th own turn. */
  readonly extraFreeShiftEvery?: number;
  /** Multiplies qiAttack (applied at battle start). */
  readonly qiAttackMult?: number;
  /** Guard counters push the attacker back on the timeline. */
  readonly guardCounterDelay?: number;
}

export const WEAPON_RIDERS: Readonly<Record<WeaponKind, WeaponRider>> = {
  sword: { counterPower: { stance: 'sword', mult: 1.1 } },
  sabre: { postureMult: 1.25, techniqueRider: { status: 'bleed', turns: 2, chance: 0.25 } },
  dagger: { extraFreeShiftEvery: 2, basicRider: { status: 'poison', turns: 2, chance: 0.25 } },
  staff: { qiAttackMult: 1.15, guardCounterDelay: 100 },
};
