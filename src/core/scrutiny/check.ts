/**
 * @module core/scrutiny/check
 * Check resolution (docs/06 §4.2 and §4.4). Pure math over a run plus two
 * rolls: passive looks and appraisals roll on the 'scrutiny' stream, active
 * skill checks (eavesdrops, expedition nodes) on the 'npc' stream. Both rolls
 * are a uniform integer in −10..+10, so the odds are computable exactly.
 *
 *   scrutiny value = skill + 2·(attribute − 10) + Σ scrutiny modifiers
 *                    + knowledge bonus + closer look (+5) + roll
 *   value ≥ concealment → revealed; ≥ concealment − 15 → suspicion; else deceived
 *
 *   skill check    = (skill ? skill + 2·(attribute − 10) : 3·attribute)
 *                    + Σ modifiers + roll;  success ⇔ value ≥ difficulty
 *
 * Skills and attributes are read AFTER modifiers (gear, setbacks and rank
 * perks sharpen or dull the eye), unlike Conditions, which read base values.
 */
import { effectiveAttributes } from '../character/derive.ts';
import { roll } from '../rules/context.ts';
import { applyModifiers, collectModifiers } from '../rules/modifiers.ts';
import type {
  Attribute,
  ContentDB,
  HiddenFlawKind,
  ItemKind,
  Modifier,
  RunSaveState,
  ScrutinyDomain,
  ScrutinyOutcome,
  Skill,
  SkillCheckDef,
} from '../schema/index.ts';

/** A look within this many points below concealment yields a suspicion (docs/06 §4.2). */
export const SUSPICION_BAND = 15;
/** A second look at the same target in a later slot (docs/06 §4.2). */
export const CLOSER_LOOK_BONUS = 5;
/** Skill xp for the domain skill when a look reveals something. */
export const SCRUTINY_XP = 2;
export const CHECK_ROLL_MIN = -10;
export const CHECK_ROLL_MAX = 10;
const ROLL_FACES = CHECK_ROLL_MAX - CHECK_ROLL_MIN + 1;
/** An active check that fails on a roll this low is a critical failure (an eavesdropper is noticed). */
export const CRITICAL_ROLL = -8;

export const DOMAIN_STATS: Readonly<Record<ScrutinyDomain, { readonly skill: Skill; readonly attribute: Attribute }>> = {
  alchemical: { skill: 'alchemy', attribute: 'spirit' },
  scriptural: { skill: 'scripture_insight', attribute: 'comprehension' },
  martial: { skill: 'martial_insight', attribute: 'agility' },
  social: { skill: 'social_perception', attribute: 'willpower' },
  talismanic: { skill: 'talismancy', attribute: 'spirit' },
};

/** The domain a disciple reads an item kind in (a clean item is judged in this domain). */
export const ITEM_DOMAIN: Readonly<Record<ItemKind, ScrutinyDomain>> = {
  weapon: 'martial',
  relic: 'talismanic',
  pill: 'alchemical',
  talisman: 'talismanic',
  herb: 'alchemical',
  manual: 'scriptural',
  material: 'alchemical',
  key: 'social',
};

function effectiveSkill(run: RunSaveState, mods: readonly Modifier[], skill: Skill): number {
  return Math.round(applyModifiers(run.character.skills[skill], mods, { kind: 'skill', skill }));
}

/** skill + 2·(attribute − 10) + Σ scrutiny modifiers: the part of a look that does not depend on the target. */
export function scrutinyBase(run: RunSaveState, content: ContentDB, domain: ScrutinyDomain): number {
  const mods = collectModifiers(run, content);
  const { skill, attribute } = DOMAIN_STATS[domain];
  const attr = effectiveAttributes(run, mods)[attribute];
  const base = effectiveSkill(run, mods, skill) + 2 * (attr - 10);
  return Math.round(applyModifiers(base, mods, { kind: 'scrutiny', domain }));
}

/** Σ `KnowledgeDef.scrutinyBonus` the disciple holds against this flaw kind in this domain. */
export function knowledgeBonus(
  run: RunSaveState,
  content: ContentDB,
  domain: ScrutinyDomain,
  flaw: HiddenFlawKind | undefined,
): number {
  if (flaw === undefined) return 0;
  let bonus = 0;
  for (const id of run.world.knowledge) {
    const sb = content.knowledge.find(id)?.scrutinyBonus;
    if (sb && sb.domain === domain && sb.flaws.includes(flaw)) bonus += sb.bonus;
  }
  return bonus;
}

export function classify(value: number, concealment: number): ScrutinyOutcome {
  if (value >= concealment) return 'revealed';
  if (value >= concealment - SUSPICION_BAND) return 'suspicion';
  return 'deceived';
}

/** One d21 (−10..+10) on the 'scrutiny' stream. */
export function rollScrutiny(draft: RunSaveState): number {
  return roll(draft, 'scrutiny', (rng) => rng.int(CHECK_ROLL_MIN, CHECK_ROLL_MAX));
}

/** The better of two outcomes (revealed > suspicion > deceived). */
export function bestOutcome(a: ScrutinyOutcome, b: ScrutinyOutcome): ScrutinyOutcome {
  const rank = { deceived: 0, suspicion: 1, revealed: 2 } as const;
  return rank[a] >= rank[b] ? a : b;
}

// ── Active skill checks (docs/06 §4.4) ───────────────────────────────────────

/**
 * The roll-free part of an active check: the docs/06 §4.4 base, then `skill_check`
 * modifiers of its skill (Silver Tongue) and, for an intimidation, `intimidation`
 * modifiers (Ruthless).
 */
export function skillCheckBase(
  run: RunSaveState,
  content: ContentDB,
  check: Pick<SkillCheckDef, 'skill' | 'attribute' | 'intimidation'>,
): number {
  const mods = collectModifiers(run, content);
  const attrs = effectiveAttributes(run, mods);
  const attr = check.attribute ? attrs[check.attribute] : 10;
  let base = check.skill ? effectiveSkill(run, mods, check.skill) + 2 * (attr - 10) : 3 * attr;
  if (check.skill) base = applyModifiers(base, mods, { kind: 'skill_check', skill: check.skill });
  if (check.intimidation) base = applyModifiers(base, mods, { kind: 'intimidation' });
  return Math.round(base);
}

/** Exact success odds of an active check (the roll is uniform over 21 faces). */
export function skillCheckChance(run: RunSaveState, content: ContentDB, check: SkillCheckDef, bonus = 0): number {
  const need = check.difficulty - skillCheckBase(run, content, check) - bonus;
  const faces = Math.min(ROLL_FACES, Math.max(0, CHECK_ROLL_MAX - need + 1));
  return faces / ROLL_FACES;
}

export interface SkillCheckResult {
  readonly success: boolean;
  readonly value: number;
  readonly roll: number;
  /** Failed on a roll ≤ CRITICAL_ROLL. */
  readonly critical: boolean;
}

/** Roll an active check on the 'npc' stream. */
export function skillCheck(draft: RunSaveState, content: ContentDB, check: SkillCheckDef, bonus = 0): SkillCheckResult {
  const r = roll(draft, 'npc', (rng) => rng.int(CHECK_ROLL_MIN, CHECK_ROLL_MAX));
  const value = skillCheckBase(draft, content, check) + bonus + r;
  const success = value >= check.difficulty;
  return { success, value, roll: r, critical: !success && r <= CRITICAL_ROLL };
}
