/**
 * @module core/character/creation
 * Validation of `CreationChoices` (docs/06 §2) against content and the meta
 * profile, plus the bookkeeping the creation screens show (points left, why an
 * option is locked). Returns human-readable problems; an empty list means
 * createRun may proceed. Works with the default empty meta (createMeta). Rules:
 *  - name 1–24 characters; non-empty seed;
 *  - origin and root exist and are unlocked (base, an earned echo, the meta
 *    unlock list, or, for origin-gated roots/traits, the chosen origin);
 *  - exactly `root.elementPicks` distinct base elements;
 *  - point-buy: integer spends ≥ 0, Σ ≤ ATTRIBUTE_POINTS, 8 + spend ≤ ATTRIBUTE_CREATION_MAX;
 *  - traits unique, unlocked, Σcost ≤ TRAIT_POINTS (flaws refund), no `exclusiveWith` pair;
 *  - ≤ ECHO_CARRY_SLOTS distinct carried echoes, each earned and of kind 'memory';
 *  - heirloom null, or an earned heirloom item of at most Low-Spirit quality.
 */
import {
  ATTRIBUTE_BASE,
  ATTRIBUTE_CREATION_MAX,
  ATTRIBUTE_POINTS,
  ECHO_CARRY_SLOTS,
  HEART_DEMON_MAX,
  TRAIT_POINTS,
} from '../constants.ts';
import type { Attribute, ContentDB, CreationChoices, EchoId, ReincarnationMetaState, TraitId, UnlockRule } from '../schema/index.ts';
import { ATTRIBUTES, ELEMENTS, QUALITY_TIERS } from '../schema/index.ts';

export const NAME_MAX_LENGTH = 24;
/** Heirlooms are capped at Low-Spirit (docs/06 §8.3). */
const HEIRLOOM_MAX_TIER = QUALITY_TIERS.indexOf('low_spirit');

export function isUnlocked(
  rule: UnlockRule,
  id: string,
  unlockedList: readonly string[],
  meta: ReincarnationMetaState,
  choices: CreationChoices,
): boolean {
  if (unlockedList.includes(id)) return true;
  switch (rule.kind) {
    case 'base':
      return true;
    case 'echo':
      return meta.echoes.includes(rule.echo);
    case 'origin':
      return choices.origin === rule.origin;
    default:
      return false;
  }
}

export function validateCreation(
  choices: CreationChoices,
  meta: ReincarnationMetaState,
  content: ContentDB,
): string[] {
  const errors: string[] = [];
  const name = typeof choices.name === 'string' ? choices.name.trim() : '';
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) errors.push(`name must be 1–${NAME_MAX_LENGTH} characters`);
  if (typeof choices.seed !== 'string' || choices.seed.length === 0) errors.push('seed must be a non-empty string');

  const origin = content.origins.find(choices.origin);
  if (!origin) errors.push(`unknown origin ${String(choices.origin)}`);
  else if (!isUnlocked(origin.unlock, origin.id, meta.unlockedOrigins, meta, choices))
    errors.push(`origin ${origin.id} is locked`);

  const root = content.roots.find(choices.root);
  if (!root) errors.push(`unknown spirit root ${String(choices.root)}`);
  else {
    if (!isUnlocked(root.unlock, root.id, meta.unlockedRoots, meta, choices)) errors.push(`root ${root.id} is locked`);
    const picks = Array.isArray(choices.rootElements) ? choices.rootElements : [];
    if (picks.length !== root.elementPicks)
      errors.push(`root ${root.id} needs ${root.elementPicks} element pick(s), got ${picks.length}`);
    if (picks.some((e) => !ELEMENTS.includes(e))) errors.push('root element picks must be base elements');
    if (new Set(picks).size !== picks.length) errors.push('root element picks must be distinct');
  }

  let spent = 0;
  for (const [key, value] of Object.entries(choices.attributeSpend ?? {})) {
    if (!(ATTRIBUTES as readonly string[]).includes(key)) {
      errors.push(`unknown attribute ${key}`);
      continue;
    }
    if (!Number.isInteger(value) || (value as number) < 0) {
      errors.push(`${key}: spend must be a non-negative integer`);
      continue;
    }
    spent += value as number;
    if (ATTRIBUTE_BASE + (value as number) > ATTRIBUTE_CREATION_MAX)
      errors.push(`${key}: ${ATTRIBUTE_BASE + (value as number)} exceeds the creation cap ${ATTRIBUTE_CREATION_MAX}`);
  }
  if (spent > ATTRIBUTE_POINTS) errors.push(`attribute spend ${spent} exceeds ${ATTRIBUTE_POINTS} points`);

  const traits = Array.isArray(choices.traits) ? choices.traits : [];
  if (new Set(traits).size !== traits.length) errors.push('traits must be distinct');
  let cost = 0;
  for (const id of traits) {
    const t = content.traits.find(id);
    if (!t) {
      errors.push(`unknown trait ${String(id)}`);
      continue;
    }
    cost += t.cost;
    if (!isUnlocked(t.unlock, t.id, meta.unlockedTraits, meta, choices)) errors.push(`trait ${t.id} is locked`);
    for (const other of t.exclusiveWith) if (traits.includes(other)) errors.push(`${t.id} excludes ${other}`);
  }
  if (cost > TRAIT_POINTS) errors.push(`traits cost ${cost}, more than ${TRAIT_POINTS} points`);

  const echoes = Array.isArray(choices.carriedEchoes) ? choices.carriedEchoes : [];
  if (echoes.length > ECHO_CARRY_SLOTS) errors.push(`at most ${ECHO_CARRY_SLOTS} echoes can be carried`);
  if (new Set(echoes).size !== echoes.length) errors.push('carried echoes must be distinct');
  for (const id of echoes) {
    const echo = content.echoes.find(id);
    if (!echo) errors.push(`unknown echo ${String(id)}`);
    else if (echo.kind !== 'memory') errors.push(`${id} is not a memory echo`);
    if (!meta.echoes.includes(id)) errors.push(`${id} has not been earned`);
  }

  if (choices.heirloom !== null) {
    const item = content.items.find(choices.heirloom);
    if (!item) errors.push(`unknown heirloom ${String(choices.heirloom)}`);
    else if (QUALITY_TIERS.indexOf(item.tier) > HEIRLOOM_MAX_TIER) errors.push(`heirloom ${item.id} is above Low-Spirit`);
    if (!meta.heirlooms.includes(choices.heirloom)) errors.push(`heirloom ${choices.heirloom} has not been earned`);
  }
  return errors;
}

/**
 * The weight of carried memories (docs/06 §8.2): Σburden, and the starting Heart
 * Demon it costs, max(0, Σburden − 1) (one light memory is free), capped.
 */
export function carriedBurden(carried: readonly EchoId[], content: ContentDB): { readonly burden: number; readonly heartDemon: number } {
  const burden = carried.reduce((sum, id) => sum + (content.echoes.find(id)?.burden ?? 0), 0);
  return { burden, heartDemon: Math.min(HEART_DEMON_MAX, Math.max(0, burden - 1)) };
}

/** Attribute points spent above base (ignores malformed entries). */
export function attributePointsSpent(spend: CreationChoices['attributeSpend']): number {
  let n = 0;
  for (const a of ATTRIBUTES) {
    const v = spend[a as Attribute];
    if (Number.isInteger(v) && (v as number) > 0) n += v as number;
  }
  return n;
}

export function attributePointsLeft(spend: CreationChoices['attributeSpend']): number {
  return ATTRIBUTE_POINTS - attributePointsSpent(spend);
}

/** Trait points left: positive traits cost, flaws refund (unknown ids count 0). */
export function traitPointsLeft(traits: readonly TraitId[], content: ContentDB): number {
  return TRAIT_POINTS - traits.reduce((sum, id) => sum + (content.traits.find(id)?.cost ?? 0), 0);
}

/** A human hint for a locked option (the creation screens show it under the silhouette). */
export function unlockHint(rule: UnlockRule, content: ContentDB): string {
  switch (rule.kind) {
    case 'base':
      return 'Always open.';
    case 'echo': {
      const echo = content.echoes.find(rule.echo);
      return echo ? `A Dao Echo from a past life: ${echo.name}. ${echo.trigger}` : 'A Dao Echo not yet heard on the Wheel.';
    }
    case 'origin':
      return `Only for the ${content.origins.find(rule.origin)?.name ?? 'right origin'}.`;
    default:
      return 'Locked.';
  }
}
