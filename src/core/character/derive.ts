/**
 * @module core/character/derive
 * Protagonist derived stats (docs/05 §3.1). Each stat's base formula uses the
 * modified attributes, then its own `derived` modifiers via
 * `(base + Σadd) × Πmul`, and is rounded exactly once.
 *
 *   maxHp      (80 + 6·Con + hpBonus[layer]) × (1 − 0.1·injury)
 *   maxQi      (40 + 4·Spirit + qiBonus[layer]) × (1 − toxicity/200)
 *   maxPosture 40 + 3·Con + 5·temperingStage
 *   speed      10 + Agility
 *   attack     4 + Agility + ⌊Con/2⌋ + round(weapon.power × tier.powerMult)
 *   defense    2 + ⌊Con/2⌋ + layer            (relic bonuses arrive as modifiers)
 *   qiAttack   4 + Spirit + ⌊Comprehension/2⌋ + 2·layer
 *   qiDefense  2 + ⌊Willpower/2⌋ + ⌊Spirit/2⌋ + layer
 */
import { ATTRIBUTE_MAX, INJURY_MAX, TOXICITY_MAX } from '../constants.ts';
import { applyModifiers, collectModifiers } from '../rules/modifiers.ts';
import { layerDef } from '../run/selectors.ts';
import type { Attribute, ContentDB, DerivedStat, Modifier, RunSaveState, Stance } from '../schema/index.ts';
import { ATTRIBUTES, DERIVED_STATS } from '../schema/index.ts';

export type DerivedStats = Readonly<Record<DerivedStat, number>>;

/** Attributes after `attribute` modifiers, rounded and clamped to 1..ATTRIBUTE_MAX. */
export function effectiveAttributes(run: RunSaveState, mods: readonly Modifier[]): Record<Attribute, number> {
  const out = {} as Record<Attribute, number>;
  for (const a of ATTRIBUTES) {
    const v = Math.round(applyModifiers(run.character.attributes[a], mods, { kind: 'attribute', attribute: a }));
    out[a] = Math.min(ATTRIBUTE_MAX, Math.max(1, v));
  }
  return out;
}

/** Attack contributed by the equipped weapon: round(power × tier.powerMult), 0 when unarmed. */
export function weaponAttack(run: RunSaveState, content: ContentDB): number {
  const id = run.character.loadout.weapon;
  if (id === null) return 0;
  const inst = run.inventory.items.find((i) => i.id === id);
  const def = inst ? content.items.find(inst.def) : undefined;
  if (def?.kind !== 'weapon') return 0;
  return Math.round(def.power * (content.qualityTiers.find(def.tier)?.powerMult ?? 1));
}

export function deriveCharacterStats(run: RunSaveState, content: ContentDB, activeStance?: Stance): DerivedStats {
  const mods = collectModifiers(run, content, activeStance);
  const ch = run.character;
  const attr = effectiveAttributes(run, mods);
  const layer = ch.cultivation.layer;
  const realm = layerDef(content, layer);
  const injury = Math.min(Math.max(ch.afflictions.injury, 0), INJURY_MAX);
  const toxicity = Math.min(Math.max(ch.afflictions.toxicity, 0), TOXICITY_MAX);
  const con = attr.constitution;

  const base: Record<DerivedStat, number> = {
    max_hp: (80 + 6 * con + realm.hpBonus) * (1 - 0.1 * injury),
    max_qi: (40 + 4 * attr.spirit + realm.qiBonus) * (1 - toxicity / 200),
    max_posture: 40 + 3 * con + 5 * ch.cultivation.temperingStage,
    speed: 10 + attr.agility,
    attack: 4 + attr.agility + Math.floor(con / 2) + weaponAttack(run, content),
    defense: 2 + Math.floor(con / 2) + layer,
    qi_attack: 4 + attr.spirit + Math.floor(attr.comprehension / 2) + 2 * layer,
    qi_defense: 2 + Math.floor(attr.willpower / 2) + Math.floor(attr.spirit / 2) + layer,
  };

  const out = {} as Record<DerivedStat, number>;
  for (const stat of DERIVED_STATS) {
    const v = Math.round(applyModifiers(base[stat], mods, { kind: 'derived', stat }));
    out[stat] = Math.max(stat === 'max_hp' ? 1 : 0, v);
  }
  return out;
}
