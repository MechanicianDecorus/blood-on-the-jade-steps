/**
 * @module core/rules/modifiers
 * Stat math shared by every system (docs/07 §3): result = (base + Σadd) × Πmul.
 *
 * `collectModifiers` gathers every active source and resolves `when` gates:
 *   root → traits → fate tags → [active stance + its slotted passive]
 *   → equipped weapon and relics → active setback stages → faction rank perks.
 * Only the highest stage of each setback and the highest rank of each faction
 * (standing ≥ rank.atLeast; below every rank, the lowest still holds) apply. Relic modifiers scale with their quality tier
 * (docs/07 §4: `powerMult` also scales relic magnitude). Collection order does
 * not affect the result: sums and products commute.
 */
import { assertNever } from '../assert.ts';
import { activeStage, afflictionValue } from '../character/afflictions.ts';
import type {
  ContentDB,
  FactionDef,
  FactionRankDef,
  ItemInstanceId,
  Modifier,
  ModifierTarget,
  RunSaveState,
  Stance,
} from '../schema/index.ts';
import { STANCES } from '../schema/index.ts';
import { evaluateCondition } from './conditions.ts';

export function sameTarget(a: ModifierTarget, b: ModifierTarget): boolean {
  switch (a.kind) {
    case 'attribute':
      return b.kind === 'attribute' && a.attribute === b.attribute;
    case 'skill':
      return b.kind === 'skill' && a.skill === b.skill;
    case 'skill_check':
      return b.kind === 'skill_check' && a.skill === b.skill;
    case 'intimidation':
      return b.kind === a.kind;
    case 'derived':
      return b.kind === 'derived' && a.stat === b.stat;
    case 'scrutiny':
      return b.kind === 'scrutiny' && a.domain === b.domain;
    case 'element_power':
      return b.kind === 'element_power' && a.element === b.element;
    case 'stance_power':
      return b.kind === 'stance_power' && a.stance === b.stance;
    case 'counter_power':
      return b.kind === 'counter_power' && a.stance === b.stance;
    case 'minigame':
      return b.kind === 'minigame' && a.minigame === b.minigame && a.param === b.param;
    case 'setback_gain':
      return b.kind === 'setback_gain' && a.setback === b.setback;
    case 'cultivation_gain':
    case 'merit_gain':
    case 'flee':
      return b.kind === a.kind;
    case 'standing_gain':
      return b.kind === 'standing_gain' && a.faction === b.faction;
    case 'price':
      return b.kind === 'price' && a.market === b.market;
    default:
      return assertNever(a, 'sameTarget');
  }
}

/**
 * `(base + Σadd) × Πmul` over the modifiers aimed at `target`. Expects modifiers
 * from `collectModifiers`, whose `when` gates are already resolved. Unrounded:
 * callers round once per stat.
 */
export function applyModifiers(base: number, mods: readonly Modifier[], target: ModifierTarget): number {
  let add = 0;
  let mul = 1;
  for (const m of mods) {
    if (!sameTarget(m.target, target)) continue;
    if (m.op === 'add') add += m.value;
    else mul *= m.value;
  }
  return (base + add) * mul;
}

/** Scale a modifier's magnitude: `add` × k; `mul` moves its distance from 1 by k. */
export function scaleModifier(m: Modifier, k: number): Modifier {
  if (k === 1) return m;
  return { ...m, value: m.op === 'add' ? m.value * k : 1 + (m.value - 1) * k };
}

function equippedDef(run: RunSaveState, content: ContentDB, id: ItemInstanceId | null) {
  if (id === null) return undefined;
  const inst = run.inventory.items.find((i) => i.id === id);
  return inst ? content.items.find(inst.def) : undefined;
}

export function collectModifiers(run: RunSaveState, content: ContentDB, activeStance?: Stance): Modifier[] {
  const ch = run.character;
  const raw: Modifier[] = [];
  const push = (mods: readonly Modifier[] | undefined): void => {
    if (mods) for (const m of mods) raw.push(m);
  };

  push(content.roots.find(ch.root.def)?.modifiers);
  for (const t of ch.traits) push(content.traits.find(t)?.modifiers);
  for (const f of ch.fateTags) push(content.fateTags.find(f)?.modifiers);

  if (activeStance !== undefined) {
    push(content.stances.find(activeStance)?.modifiers);
    const passive = ch.loadout.stances[activeStance].passive;
    if (passive !== null) push(content.techniques.find(passive)?.modifiers);
  } else {
    // Out of battle, a passive's `outOfCombat` holds once if it is slotted in any stance.
    const seen = new Set<string>();
    for (const s of STANCES) {
      const passive = ch.loadout.stances[s].passive;
      if (passive === null || seen.has(passive)) continue;
      seen.add(passive);
      push(content.techniques.find(passive)?.outOfCombat);
    }
  }

  const weapon = equippedDef(run, content, ch.loadout.weapon);
  if (weapon?.kind === 'weapon') push(weapon.modifiers);
  for (const id of ch.loadout.relics) {
    const relic = equippedDef(run, content, id);
    if (relic?.kind !== 'relic') continue;
    const k = content.qualityTiers.find(relic.tier)?.powerMult ?? 1;
    push(relic.modifiers.map((m) => scaleModifier(m, k)));
  }

  for (const def of content.setbacks.all) push(activeStage(def, afflictionValue(ch, def.id))?.modifiers);

  for (const faction of content.factions.all) push(factionRank(faction, run.social.standing[faction.id])?.perks);

  return raw.filter((m) => m.when === undefined || evaluateCondition(run, m.when, content));
}

/**
 * The rank a standing holds (docs/06 §5): the highest whose `atLeast` it reaches. Below every
 * rank the lowest still holds, so sinking deeper never washes a disgrace's penalties out.
 */
export function factionRank(faction: FactionDef, standing: number): FactionRankDef | null {
  let rank: FactionRankDef | null = null;
  let floor: FactionRankDef | null = null;
  for (const r of faction.ranks) {
    if (standing >= r.atLeast && (!rank || r.atLeast > rank.atLeast)) rank = r;
    if (!floor || r.atLeast < floor.atLeast) floor = r;
  }
  return rank ?? floor;
}

/** Convenience: collect, then apply to one target. */
export function modified(
  run: RunSaveState,
  content: ContentDB,
  target: ModifierTarget,
  base: number,
  activeStance?: Stance,
): number {
  return applyModifiers(base, collectModifiers(run, content, activeStance), target);
}
