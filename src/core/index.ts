/**
 * @module core
 * Headless, deterministic simulation core. Zero DOM / Three.js / React / Web
 * Audio dependencies — enforced by tsconfig.core.json (no DOM lib) and
 * tests/architecture/boundaries.test.ts. See docs/01-architecture-and-stack.md.
 */
export * from './schema/index.ts';
export * from './constants.ts';
export * from './assert.ts';
export * from './wuxing.ts';
export * from './calendar/time.ts';
export * from './content/registry.ts';
export { cyrb128, fnv1a32, hashHex } from './rng/hash.ts';
export { Rng, deriveState, isValidRngState, stateFromSeed } from './rng/prng.ts';
export { createStreams, withStream, type RngStreams } from './rng/streams.ts';
export { canonicalJson, cloneJson, jsonEqual, stateHash } from './util/json.ts';

// M1: the headless run.
export { WEATHER_MARKOV, generateWeather, windowCandidateDays, windowSatisfied } from './calendar/weather.ts';
export { advanceCalendar, nextSlot, type SlotStep } from './calendar/advance.ts';
export { deriveCharacterStats, effectiveAttributes, type DerivedStats } from './character/derive.ts';
export { evaluateCondition } from './rules/conditions.ts';
export { applyModifiers, collectModifiers, modified } from './rules/modifiers.ts';
export { applyEffects, type EffectsResult } from './rules/effects.ts';
export { createMeta } from './meta/profile.ts';
export { NAME_MAX_LENGTH, validateCreation } from './run/creation.ts';
export { createRun, type CreateRunResult } from './run/createRun.ts';
export { reduce, type ReduceResult } from './run/reduce.ts';
export { M1_STUB_MERIT_CUTOFF } from './run/assessmentStub.ts';
export { currentDay, currentTimeSlot, maxLayer, netMerit, todayWeather } from './run/selectors.ts';
export { assertRunInvariants, runInvariantProblems } from './run/invariants.ts';
export { collectIds, definedIds, validateContent, type ValidateContentOptions } from './content/validate.ts';
export {
  perceiveItem,
  perceiveItems,
  perceiveRivals,
  perceiveRun,
  perceiveBattle,
  type PerceivedBattle,
  type PerceivedPending,
  type PerceivedRival,
  type PerceivedRun,
} from './scrutiny/perceive.ts';
export type {
  PerceivedBeltItem,
  PerceivedCombatant,
  PerceivedCounter,
  PerceivedPlayerOptions,
  PerceivedTechnique,
  PerceivedTelegraph,
} from './scrutiny/perceiveBattle.ts';

// M3: the stance-and-telegraph battle engine (docs/05).
export { BASIC_ATTACK_POWER, MAX_BATTLE_TURNS, WAIT_DELAY_MULT } from './combat/constants.ts';
export type { AllyBrain, AllyReaction, CombatEnv } from './combat/env.ts';
export { computeHit, rawDamage, resolveOutcome, type HitResult, type HitSpec } from './combat/formulas.ts';
export { battleInvariantErrors } from './combat/invariants.ts';
export { activePlayer, playerCommand } from './combat/player.ts';
export { aiCombatant, createBattle, newBattle, protagonistCombatant, PLAYER_ID } from './combat/setup.ts';
export { projectTimeline, turnDelay, type TimelineEntry } from './combat/timeline.ts';
export { battleVerdict, runUntilInput } from './combat/turn.ts';

// M2: walkability, zone legality and free-roam examining.
export {
  DIRECTION_DELTAS,
  EXAMINE_REACH,
  HEIGHT_STEP_UNITS,
  STAIRS_MAX_RISE,
  STEP_MAX_RISE,
  TERRAIN_KINDS,
  canTraverse,
  consumesSlot,
  examineInteractable,
  examineLabel,
  exitAt,
  findInteractable,
  heightAt,
  inBounds,
  isWalkable,
  reachableTiles,
  stairsProfile,
  standingHeight,
  tileAt,
  tryStep,
  chebyshev,
  type ExamineOutcome,
  type Location,
  type StairsProfile,
  type StepOutcome,
} from './world/zones.ts';
export { validateZone, validateZoneLinks } from './world/zoneValidate.ts';

/**
 * Bumped when the public core API changes shape (not content).
 * 0.2.0: the M1 headless run. 0.3.0: M2 walkability, exits and examining.
 * 0.4.0: M3 battles (engine, perceiveBattle). 0.5.0: M4 minigame sessions
 * (`resolve_minigame` input logs, perceiveMinigame) and the setback model.
 */
export const CORE_API_VERSION = '0.5.0';
