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
export { applyModifiers, collectModifiers, factionRank, modified } from './rules/modifiers.ts';
export { applyEffects, type EffectsResult } from './rules/effects.ts';
export { createMeta } from './meta/profile.ts';
export { concludeRun, summarize, type Conclusion } from './samsara/conclude.ts';
export { earnedEchoes } from './samsara/triggers.ts';
export { epitaph } from './samsara/epitaph.ts';
export { NAME_MAX_LENGTH, attributePointsLeft, isUnlocked, traitPointsLeft, unlockHint, validateCreation } from './character/creation.ts';
export { createRun, type CreateRunResult } from './run/createRun.ts';
export { reduce, type ReduceResult } from './run/reduce.ts';
export { currentDay, currentTimeSlot, maxLayer, netMerit, todayWeather } from './run/selectors.ts';
export { assertRunInvariants, runInvariantProblems } from './run/invariants.ts';
export { collectIds, definedIds, validateContent, type ValidateContentOptions } from './content/validate.ts';
export {
  perceiveItem,
  perceiveItems,
  perceiveRivals,
  perceiveRun,
  perceiveBattle,
  perceiveAssessment,
  perceiveDialogue,
  perceiveFactions,
  perceiveJournal,
  type PerceivedAssessment,
  type PerceivedBattle,
  type PerceivedDialogue,
  type PerceivedFaction,
  type PerceivedPending,
  type PerceivedQuest,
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

// M5: the living sect: rivals, standings, economy, scrutiny, presence.
export { RIVAL_RULES, actionWeights } from './rivals/simulate.ts';
export { PLAYER_THREAT_CHANCE, BRIBE_APPRAISER_CHANCE, bribableAppraisers, chooseTarget } from './rivals/sabotage.ts';
export { EXPOSURE_MERIT_PENALTY, EXPEL_AT_EXPOSURES, EXPEL_AT_SABOTAGES } from './rivals/expose.ts';
export { STAKEOUT_BONUS } from './rivals/traces.ts';
export {
  RIVAL_PURITY,
  RIVAL_WILLPOWER,
  playerScore,
  projectedStandings,
  projectedSteps,
  rankOf,
  rivalScore,
  type Standing,
} from './rivals/standings.ts';
export { ADULTERATED_FLAW_CHANCE, SELL_RATIO, buyPrice, merchantCounter, sellPrice } from './world/merchants.ts';
export { EAVESDROP_REACH, TALK_REACH, nearNpc, presentNpc } from './world/presence.ts';
export { entryOf, resolveSchedules, scheduledEntry } from './world/schedules.ts';
export {
  CLOSER_LOOK_BONUS,
  CRITICAL_ROLL,
  SCRUTINY_XP,
  SUSPICION_BAND,
  classify,
  knowledgeBonus,
  scrutinyBase,
  skillCheckBase,
  skillCheckChance,
} from './scrutiny/check.ts';
export { isBribed } from './scrutiny/appraise.ts';
export { ONCE_PER_DAY_TAG, dailyUseFlag } from './run/freeActions.ts';

// M6: the cRPG layer: dialogue, quests, factions, the Day 30 Assessment.
export type { PerceivedCandidate, PerceivedCheck, PerceivedChoice } from './scrutiny/perceiveNarrative.ts';
export { TONE_DEAF } from './scrutiny/perceiveNarrative.ts';
export { describeCondition, describeModifier, requirementText } from './narrative/describe.ts';
export { questStatus } from './narrative/quests.ts';
export { endorsedFlag, playerEndorsements } from './narrative/endorsements.ts';
export {
  BRACKET_ROUNDS,
  ascentSteps,
  assessmentScore,
  auditChance,
  foundationReading,
  rankEntries,
} from './narrative/assessmentScore.ts';
export { ASCENT_TIER, LEDGER_BUYER, STEWARDRY_EXPOSED } from './narrative/assessment.ts';

/**
 * Bumped when the public core API changes shape (not content).
 * 0.2.0: the M1 headless run. 0.3.0: M2 walkability, exits and examining.
 * 0.4.0: M3 battles (engine, perceiveBattle). 0.5.0: M4 minigame sessions
 * (`resolve_minigame` input logs, perceiveMinigame) and the setback model.
 * 0.6.0: M5 the living sect (rivals and standings, markets, scrutiny and
 * appraisal, NPC presence, talk/eavesdrop/accuse, perceived evidence).
 * 0.7.0: M6 the cRPG layer (creation helpers, dialogue `choose`/`end_dialogue`,
 * the journal and factions, `advance_assessment` and the Day 30 verdict).
 * 0.8.0: M7 Qiyu and Samsara (`commit_qiyu`, `choose_inheritance`, the
 * perceived trial, `concludeRun` / `earnedEchoes` / `epitaph`, save schema v5).
 * 0.9.0: M8 Audio and Feel (`perceiveUncanny` for the phantom tell,
 * `devSetAfflictions`).
 */
export const CORE_API_VERSION = '0.9.0';
