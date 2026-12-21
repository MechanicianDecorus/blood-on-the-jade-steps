/**
 * @module core/persistence/validate
 * Structural validation of save roots (docs/01 §5): `validateRunSave` and
 * `validateMetaSave` take any parsed JSON value and return problems with their
 * JSON paths, never throwing. They check SHAPE (types, enumerations, record
 * keys, tuple lengths, integer ranges a save can never leave); gameplay
 * invariants that need content live in core/run/invariants.ts.
 *
 * Content-defined payloads (effects inside flaws, battle snapshots before M3)
 * are checked as plain JSON here and by content validation elsewhere.
 */
import { META_HISTORY_CAP, TOTAL_SLOTS } from '../constants.ts';
import { isValidRngState } from '../rng/prng.ts';
import {
  ASSESSMENT_PHASES,
  ATTRIBUTES,
  DEEDS,
  ELEMENTS,
  FACINGS,
  FACTIONS,
  GRADES,
  HIDDEN_FLAW_KINDS,
  MERIDIANS,
  MERIDIAN_CONDITIONS,
  MINIGAME_KINDS,
  QUALITY_TIERS,
  REALMS,
  RIVAL_ACTIONS,
  RNG_STREAMS,
  RUN_END_KINDS,
  SABOTAGE_METHODS,
  SCRUTINY_DOMAINS,
  SCRUTINY_OUTCOMES,
  SKILLS,
  SLOT_ACTIVITIES,
  STANCES,
  VARIANT_ELEMENTS,
  WEATHERS,
} from '../schema/index.ts';
import {
  arr,
  bool,
  int,
  isRecord,
  json,
  nullable,
  num,
  obj,
  oneOf,
  optional,
  prefixed,
  record,
  shape,
  str,
  tagged,
  type Guard,
  type Problems,
} from './guards.ts';

const nat = int(0);
const slotIndex = int(0, TOTAL_SLOTS - 1);
const instanceId: Guard = (p, path, v) =>
  (typeof v === 'string' && /^ii\.[1-9]\d*$/.test(v)) || (p.push(`${path}: expected an ii.<n> instance id`), false);
const rngState: Guard = (p, path, v) => isValidRngState(v) || (p.push(`${path}: not a valid RNG state`), false);
const ids = (ns: string): Guard => arr(prefixed(ns));
const techSlot = nullable(prefixed('tech'));

const flaw = shape({
  kind: oneOf(HIDDEN_FLAW_KINDS),
  domain: oneOf(SCRUTINY_DOMAINS),
  concealment: int(0, 100),
  severity: int(1, 3),
  consequences: arr(json),
  tell: str,
  suspicion: str,
});

export const itemInstance = shape({
  id: instanceId,
  def: prefixed('item'),
  qty: int(1),
  flaws: arr(flaw),
  provenance: shape({ source: str, from: optional(prefixed('npc')), slot: slotIndex }),
  appraisals: arr(
    shape({
      by: str,
      slot: slotIndex,
      outcome: oneOf(SCRUTINY_OUTCOMES),
      verdict: oneOf(['genuine', 'suspicious', 'flawed']),
      revealed: arr(oneOf(HIDDEN_FLAW_KINDS)),
      suspected: arr(oneOf(HIDDEN_FLAW_KINDS)),
    }),
  ),
  bound: bool,
  refined: optional(shape({ quality: oneOf(QUALITY_TIERS), grade: oneOf(GRADES), potency: num, toxicity: num })),
});

const stanceLoadout = shape({ techniques: arr(techSlot, 2), counterArt: techSlot, passive: techSlot });

const character = shape({
  name: str,
  origin: prefixed('origin'),
  root: shape({ def: prefixed('root'), elements: arr(oneOf([...ELEMENTS, ...VARIANT_ELEMENTS])) }),
  traits: ids('trait'),
  fateTags: ids('fate'),
  attributes: record(int(0, 99), ATTRIBUTES),
  skills: record(int(0, 999), SKILLS),
  cultivation: shape({
    realm: oneOf(REALMS),
    layer: int(1, 99),
    progress: nat,
    atBottleneck: bool,
    temperingStage: nat,
    temperingProgress: nat,
  }),
  meridians: record(oneOf(MERIDIAN_CONDITIONS), MERIDIANS),
  afflictions: shape({ qiDeviation: nat, toxicity: nat, foundationPurity: int(0, 100), heartDemon: nat, injury: nat }),
  hp: nat,
  qi: nat,
  manuals: record(shape({ mastery: int(0, 100), corrupted: bool, solvedCells: arr(nat) })),
  techniques: arr(shape({ technique: prefixed('tech'), corrupted: bool })),
  loadout: shape({
    weapon: nullable(instanceId),
    relics: arr(nullable(instanceId), 2),
    belt: arr(nullable(instanceId), 4),
    stances: record(stanceLoadout, STANCES),
  }),
});

const minigameContext = tagged('kind', {
  qi_gathering: shape({ kind: str }),
  body_tempering: shape({ kind: str, chore: nullable(prefixed('chore')), ascent: optional(bool) }),
  pill_refining: shape({ kind: str, recipe: prefixed('recipe'), herbs: arr(instanceId) }),
  meridian_circulation: shape({ kind: str, purpose: oneOf(['clear', 'breakthrough']), targets: arr(oneOf(MERIDIANS)) }),
  scripture_study: shape({ kind: str, manual: prefixed('manual'), copy: instanceId }),
  inheritance_trial: shape({ kind: str, qiyu: prefixed('qiyu') }),
});

const pending = tagged('kind', {
  minigame: shape({
    kind: str,
    activity: oneOf(SLOT_ACTIVITIES),
    minigame: oneOf([...MINIGAME_KINDS, 'inheritance_trial']),
    tier: int(1, 5),
    seed: rngState,
    context: minigameContext,
  }),
  expedition: shape({ kind: str, expedition: prefixed('exp'), nodes: arr(str), cursor: nat, ambush: nullable(prefixed('enc')) }),
  inheritance_choice: shape({ kind: str, qiyu: prefixed('qiyu') }),
});

const rival = shape({
  id: prefixed('npc'),
  layer: int(1, 99),
  progress: nat,
  merit: nat,
  falsifiedMerit: nat,
  injury: nat,
  exposed: bool,
  expelled: bool,
  pact: oneOf(['none', 'allied', 'betrayed']),
  lastAction: nullable(oneOf(RIVAL_ACTIONS)),
  exposures: nat,
  sabotages: nat,
  paranoia: int(0, 100),
  stones: nat,
  idle: nat,
  pill: bool,
});

const tile = shape({ x: nat, y: nat });
const trace = shape({
  id: str,
  slot: slotIndex,
  actor: prefixed('npc'),
  method: oneOf(SABOTAGE_METHODS),
  target: str,
  zone: prefixed('zone'),
  site: prefixed('obj'),
  check: json,
  discovered: bool,
  suspected: bool,
  lookedAt: nullable(slotIndex),
  spent: bool,
});

const assessment = shape({
  entries: arr(
    shape({
      candidate: str,
      eligible: bool,
      merit: int(),
      steps: nat,
      duelWins: nat,
      layer: nat,
      endorsements: nat,
      foundationAdjust: int(),
      disqualified: bool,
      score: num,
    }),
  ),
  promoted: arr(str),
  playerRank: int(1),
});

const dialogue = shape({
  tree: prefixed('dlg'),
  node: str,
  whisper: nullable(shape({ perceived: oneOf(['genuine', 'suspicious', 'flawed']), text: str })),
});

const assessmentState = shape({
  phase: oneOf(ASSESSMENT_PHASES),
  candidates: arr(
    shape({
      candidate: str,
      eligible: bool,
      layer: nat,
      merit: int(),
      falsified: nat,
      entries: nat,
      caught: nat,
      penalty: nat,
      disqualified: bool,
      steps: nullable(nat),
      foundationAdjust: int(),
      endorsements: nat,
      duelWins: nat,
    }),
  ),
  hold: nullable(oneOf(GRADES)),
  bracket: arr(shape({ round: nat, a: nullable(str), b: nullable(str), winner: nullable(str) })),
  round: int(-1),
  duel: nullable(nat),
  result: nullable(assessment),
});

const world = shape({
  location: shape({ zone: prefixed('zone'), tile: shape({ x: nat, y: nat }), facing: oneOf(FACINGS) }),
  flags: ids('flag'),
  clues: ids('clue'),
  knowledge: ids('know'),
  quests: record(str),
  slotKeys: arr(str),
  traces: arr(trace),
  merchants: record(shape({ stock: arr(itemInstance), restockedDay: nat })),
  qiyu: record(oneOf(['dormant', 'triggered', 'succeeded', 'failed'])),
  present: arr(
    shape({ npc: prefixed('npc'), zone: prefixed('zone'), at: tile, doing: str, entry: int(-1), eavesdrop: bool }),
  ),
  sabotage: arr(
    shape({ method: oneOf(SABOTAGE_METHODS), actor: prefixed('npc'), trace: str, uses: nat, until: nullable(int(0)) }),
  ),
  bribes: arr(shape({ appraiser: prefixed('npc'), by: prefixed('npc'), until: int(0) })),
  stakeout: nullable(shape({ zone: prefixed('zone'), site: prefixed('obj'), slot: slotIndex })),
  looked: record(shape({ slot: slotIndex, verdict: oneOf(['genuine', 'suspicious', 'flawed']) })),
});

const runSave = shape({
  schemaVersion: int(1),
  runId: str,
  seed: str,
  rng: record(rngState, RNG_STREAMS),
  calendar: shape({ slot: slotIndex, weather: arr(oneOf(WEATHERS)) }),
  character,
  inventory: shape({ items: arr(itemInstance), nextSeq: int(1), spiritStones: nat }),
  merit: shape({
    earned: nat,
    spent: nat,
    falsified: nat,
    ledger: arr(shape({ slot: slotIndex, delta: int(), reason: str, falsified: bool })),
  }),
  social: shape({ standing: record(int(-100, 100), FACTIONS), attitude: record(int(-100, 100)), favors: record(int()) }),
  rivals: record(rival),
  world,
  pending: nullable(pending),
  // Battle snapshots are M3; until then any JSON object is structurally acceptable.
  battle: nullable(obj),
  dialogue: nullable(dialogue),
  assessment: nullable(assessmentState),
  carriedEchoes: ids('echo'),
  deeds: arr(oneOf(DEEDS)),
  stats: shape({
    slotsByActivity: record(nat, SLOT_ACTIVITIES),
    bestGrades: record(nullable(oneOf(GRADES)), MINIGAME_KINDS),
    practiced: record(int(0, 5), MINIGAME_KINDS),
    battlesWon: nat,
    battlesLost: nat,
    sparsWon: nat,
    countersLanded: nat,
    setbacksSuffered: nat,
    scrutinyReveals: nat,
    timesDeceived: nat,
    lastActivity: nullable(oneOf(SLOT_ACTIVITIES)),
    activityStreak: nat,
  }),
  ended: nullable(shape({ kind: oneOf(RUN_END_KINDS), slot: slotIndex, cause: str, assessment: nullable(assessment) })),
});

const metaSave = shape({
  schemaVersion: int(1),
  profileId: str,
  totalRuns: nat,
  echoes: ids('echo'),
  unlockedOrigins: ids('origin'),
  unlockedRoots: ids('root'),
  unlockedTraits: ids('trait'),
  heirlooms: ids('item'),
  knowledge: ids('know'),
  scriptureFragments: record(arr(nat)),
  cluesRemembered: ids('clue'),
  karma: shape({ virtuous: nat, ruthless: nat }),
  history: arr(
    shape({
      runId: str,
      seed: str,
      origin: prefixed('origin'),
      root: prefixed('root'),
      end: oneOf(RUN_END_KINDS),
      endedAtSlot: slotIndex,
      assessmentRank: nullable(int(1)),
      echoesEarned: ids('echo'),
      fateTags: ids('fate'),
      epitaph: str,
    }),
  ),
});

/** Problems with a parsed RunSaveState; [] when the shape is sound. */
export function validateRunSave(value: unknown): Problems {
  const p: Problems = [];
  runSave(p, '$', value);
  if (isRecord(value) && isRecord(value.calendar) && Array.isArray(value.calendar.weather) && value.calendar.weather.length !== 30)
    p.push(`$.calendar.weather: expected 30 days, got ${value.calendar.weather.length}`);
  return p;
}

/** Problems with a parsed ReincarnationMetaState; [] when the shape is sound. */
export function validateMetaSave(value: unknown): Problems {
  const p: Problems = [];
  metaSave(p, '$', value);
  if (isRecord(value) && Array.isArray(value.history) && value.history.length > META_HISTORY_CAP)
    p.push(`$.history: more than ${META_HISTORY_CAP} entries`);
  return p;
}
