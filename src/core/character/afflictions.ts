/**
 * @module core/character/afflictions
 * Pure readers for the setback model (docs/04 §6): one numeric "value" per
 * setback kind, the active stage, and the meridian condition ladder. Writing
 * setbacks happens only in core/rules/setbacks.ts via Effects.
 */
import { assertNever } from '../assert.ts';
import type {
  CharacterState,
  Meridian,
  MeridianCondition,
  MeridianMap,
  SetbackDef,
  SetbackKind,
  SetbackStageDef,
} from '../schema/index.ts';
import { MERIDIAN_CONDITIONS, MERIDIANS } from '../schema/index.ts';

/** Meridians at `blocked` or worse: the value of `meridian_damage`. */
export function damagedMeridianCount(meridians: MeridianMap): number {
  let n = 0;
  for (const m of MERIDIANS) if (conditionRank(meridians[m]) >= conditionRank('blocked')) n++;
  return n;
}

/**
 * The numeric value a setback's stages, `fatalAt` and `affliction_at_least`
 * conditions are measured against (see data/setbacks.ts for the table).
 */
export function afflictionValue(character: CharacterState, kind: SetbackKind): number {
  const a = character.afflictions;
  switch (kind) {
    case 'qi_deviation':
      return a.qiDeviation;
    case 'pill_toxicity':
      return a.toxicity;
    case 'impure_foundation':
      return 100 - a.foundationPurity;
    case 'heart_demon':
      return a.heartDemon;
    case 'injury':
      return a.injury;
    case 'meridian_damage':
      return damagedMeridianCount(character.meridians);
    default:
      return assertNever(kind, 'afflictionValue');
  }
}

/** The highest stage whose `atLeast` the value reaches, or null when none (or value ≤ 0). */
export function activeStage(def: SetbackDef, value: number): SetbackStageDef | null {
  if (value <= 0) return null;
  let best: SetbackStageDef | null = null;
  for (const stage of def.stages) {
    if (value >= stage.atLeast && (best === null || stage.atLeast > best.atLeast)) best = stage;
  }
  return best;
}

export function conditionRank(c: MeridianCondition): number {
  return MERIDIAN_CONDITIONS.indexOf(c);
}

/** One step down the ladder: open → strained → blocked → fractured (fractured stays). */
export function worsen(c: MeridianCondition): MeridianCondition {
  return MERIDIAN_CONDITIONS[Math.min(conditionRank(c) + 1, MERIDIAN_CONDITIONS.length - 1)] ?? c;
}

/** One step up the ladder: fractured → blocked → strained → open (open stays). */
export function improve(c: MeridianCondition): MeridianCondition {
  return MERIDIAN_CONDITIONS[Math.max(conditionRank(c) - 1, 0)] ?? c;
}

/** Default target when an effect names no meridian: the first (registry order) not yet fractured. */
export function firstDamageableMeridian(meridians: MeridianMap): Meridian | null {
  for (const m of MERIDIANS) if (meridians[m] !== 'fractured') return m;
  return null;
}

/** Default cure target: the worst damaged meridian, first in registry order on ties. */
export function worstMeridian(meridians: MeridianMap): Meridian | null {
  let best: Meridian | null = null;
  for (const m of MERIDIANS) {
    if (meridians[m] === 'open') continue;
    if (best === null || conditionRank(meridians[m]) > conditionRank(meridians[best])) best = m;
  }
  return best;
}
