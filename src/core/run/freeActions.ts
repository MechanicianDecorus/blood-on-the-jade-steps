/**
 * @module core/run/freeActions
 * Commands that cost no slot (docs/03 §3.1): stepping, examining, equipping,
 * arranging stance loadouts and swallowing pills. Each handler mutates the
 * reducer's private draft and returns null, or returns a denial reason (the
 * reducer then discards the draft). Handlers validate their input
 * defensively: commands come from players, bots and the debug hook.
 *
 * Movement and examining are pure rules in core/world/zones.ts (M2: heights,
 * stairs, zone exits, interactables); these handlers only apply them.
 */
import { TOXICITY_MAX } from '../constants.ts';
import { roll, emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { consumeInstance, unequip } from '../rules/inventory.ts';
import type {
  Effect,
  EquipSlot,
  FlagId,
  HiddenFlaw,
  PillDef,
  PillRefinement,
  Facing,
  InteractableId,
  ItemId,
  ItemInstanceId,
  Loadout,
  RunSaveState,
  Stance,
  StanceSlot,
  TechniqueId,
} from '../schema/index.ts';
import { FACINGS, STANCES } from '../schema/index.ts';
import { discoverAtFeet, discoverByExamine } from '../qiyu/inheritance.ts';
import { examineInteractable, examineKey, tryStep } from '../world/zones.ts';
import { currentDay, findInstance } from './selectors.ts';
import { noteIngested } from '../samsara/deeds.ts';

export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'relic0', 'relic1', 'belt0', 'belt1', 'belt2', 'belt3'];
export const STANCE_SLOTS: readonly StanceSlot[] = ['technique0', 'technique1', 'counter_art', 'passive'];

/** Pill saturation (docs/04 §6.3): at toxicity ≥ 90 each further pill risks Qi Deviation. */
export const PILL_SATURATION = { atLeast: 90, chance: 0.5 } as const;

export function step(draft: RunSaveState, ctx: EffectContext, dir: Facing): string | null {
  if (!FACINGS.includes(dir)) return 'unknown direction';
  const outcome = tryStep(draft, dir, ctx.content);
  draft.world.location = outcome.location;
  const loc = outcome.location;
  if (outcome.kind === 'exited') emit(ctx, { type: 'zone_entered', zone: loc.zone });
  emit(ctx, { type: 'moved', zone: loc.zone, tile: { ...loc.tile }, facing: loc.facing });
  discoverAtFeet(draft, ctx);
  return null;
}

/** `interact` in M2: a free examine of an interactable within reach. */
export function interact(draft: RunSaveState, ctx: EffectContext, target: InteractableId): string | null {
  if (typeof target !== 'string') return 'unknown interactable';
  const result = examineInteractable(draft, target, ctx.content);
  if (!result.ok) return result.reason;
  const obj = result.interactable;
  if (result.firstThisSlot) draft.world.slotKeys.push(examineKey(obj.id));
  emit(ctx, {
    type: 'examined',
    target: obj.id,
    name: obj.name,
    kind: obj.kind,
    text: result.text,
    available: result.available,
    consumesSlot: result.consumesSlot,
  });
  if (obj.kind === 'qiyu_spot') discoverByExamine(draft, ctx, obj.id);
  return null;
}

function setEquipSlot(loadout: Loadout, slot: EquipSlot, id: ItemInstanceId | null): void {
  if (slot === 'weapon') loadout.weapon = id;
  else if (slot === 'relic0' || slot === 'relic1') loadout.relics[slot === 'relic0' ? 0 : 1] = id;
  else loadout.belt[Number(slot.slice(4))] = id;
}

export function equip(
  draft: RunSaveState,
  ctx: EffectContext,
  item: ItemInstanceId | null,
  slot: EquipSlot,
): string | null {
  if (!EQUIP_SLOTS.includes(slot)) return 'unknown equipment slot';
  const loadout = draft.character.loadout;
  if (item === null) {
    setEquipSlot(loadout, slot, null);
    return null;
  }
  const inst = findInstance(draft, item);
  if (!inst) return 'you do not have that item';
  const def = ctx.content.items.get(inst.def);
  if (slot === 'weapon' && def.kind !== 'weapon') return `${def.name} is not a weapon`;
  if ((slot === 'relic0' || slot === 'relic1') && def.kind !== 'relic') return `${def.name} is not a relic`;
  if (slot.startsWith('belt') && def.kind !== 'pill' && def.kind !== 'talisman')
    return 'only pills and talismans fit on the belt';
  unequip(loadout, item);
  setEquipSlot(loadout, slot, item);
  return null;
}

export function slotTechnique(
  draft: RunSaveState,
  ctx: EffectContext,
  stance: Stance,
  slot: StanceSlot,
  technique: TechniqueId | null,
): string | null {
  if (!STANCES.includes(stance)) return 'unknown stance';
  if (!STANCE_SLOTS.includes(slot)) return 'unknown stance slot';
  const loadout = draft.character.loadout.stances[stance];
  if (technique !== null) {
    if (!draft.character.techniques.some((t) => t.technique === technique)) return 'you have not learned that technique';
    const def = ctx.content.techniques.find(technique);
    if (!def) return 'unknown technique';
    if (!def.stances.includes(stance)) return `${def.name} cannot be used in ${stance} stance`;
    const role = slot === 'counter_art' ? 'counter_art' : slot === 'passive' ? 'passive' : 'active';
    if (def.role !== role) return `${def.name} does not fit the ${slot.replace('_', ' ')} slot`;
  }
  if (slot === 'counter_art') loadout.counterArt = technique;
  else if (slot === 'passive') loadout.passive = technique;
  else {
    const index = slot === 'technique0' ? 0 : 1;
    // Moving a technique within the stance clears its old slot.
    if (technique !== null && loadout.techniques[1 - index] === technique) loadout.techniques[1 - index] = null;
    loadout.techniques[index] = technique;
  }
  return null;
}

/**
 * Swallow a pill: its effects, toxicity (setback, scaled by `setback_gain`),
 * purity cost, and any hidden flaw consequences, silently. Talismans burn only
 * in battle (core/run/battle.ts); manuals are studied (M4).
 */
export function useItem(draft: RunSaveState, ctx: EffectContext, item: ItemInstanceId): string | null {
  const inst = findInstance(draft, item);
  if (!inst) return 'you do not have that item';
  const def = ctx.content.items.get(inst.def);
  if (def.kind === 'talisman') return 'talismans are burned in battle';
  if (def.kind === 'manual') return 'manuals are studied (study_scripture)';
  if (def.kind !== 'pill') return `${def.name} cannot be used`;
  const daily = def.tags.includes(ONCE_PER_DAY_TAG) ? dailyUseFlag(def.id, currentDay(draft)) : null;
  if (daily && draft.world.flags.includes(daily)) return `you have already used ${def.name} today`;

  const taken: SwallowedPill = { flaws: inst.flaws, refined: inst.refined };
  const saturated = draft.character.afflictions.toxicity >= PILL_SATURATION.atLeast;
  if (!consumeInstance(draft, ctx, inst.id, 1)) return 'you do not have that item';
  if (daily) draft.world.flags.push(daily);
  applyEffectsTo(draft, [...pillEffects(def.effects, taken.refined), ...ingestion(draft, def, taken, saturated)], ctx);
  return null;
}

/** Items tagged so (Calm-Heart Incense, docs/04 §6.5) can be used once each day. */
export const ONCE_PER_DAY_TAG = 'once_per_day';

/** The flag a once-a-day item leaves for the day it was used. */
export function dailyUseFlag(item: ItemId, day: number): FlagId {
  return `flag.used:${item}:day${day}`;
}

/** The instance-level facts of a swallowed pill: hidden flaws and, if refined by the disciple, its quality. */
export interface SwallowedPill {
  readonly flaws: readonly HiddenFlaw[];
  readonly refined?: PillRefinement | undefined;
}

/**
 * A refined pill's effects scaled by its potency (docs/04 §4.3): vitals, cures,
 * cultivation and tempering amounts. Flags and other effects are unchanged.
 */
export function pillEffects(effects: readonly Effect[], refined: PillRefinement | undefined): Effect[] {
  const k = refined?.potency ?? 1;
  if (k === 1) return [...effects];
  return effects.map((e): Effect => {
    switch (e.kind) {
      case 'vitals':
        return { ...e, ...(e.hp !== undefined ? { hp: Math.round(e.hp * k) } : {}), ...(e.qi !== undefined ? { qi: Math.round(e.qi * k) } : {}) };
      case 'cure':
        return { ...e, amount: Math.round(e.amount * k) };
      case 'cultivation':
      case 'tempering':
        return { ...e, amount: e.amount * k };
      default:
        return e;
    }
  });
}

/**
 * What swallowing a pill costs the body (docs/04 §6.3): toxicity (× a refined
 * pill's toxicity factor), purity, hidden flaw consequences and the saturation
 * roll. Shared with battle pills.
 */
export function ingestion(draft: RunSaveState, def: PillDef, taken: SwallowedPill, saturated: boolean): Effect[] {
  const effects: Effect[] = [];
  const flaws = taken.flaws;
  const toxicity = Math.round(def.toxicity * (taken.refined?.toxicity ?? 1));
  if (toxicity > 0)
    effects.push({ kind: 'setback', setback: 'pill_toxicity', amount: Math.min(toxicity, TOXICITY_MAX), cause: `ingested ${def.name}` });
  if (def.purityCost > 0)
    effects.push({ kind: 'setback', setback: 'impure_foundation', amount: def.purityCost, cause: `ingested ${def.name}` });
  for (const flaw of flaws) effects.push(...flaw.consequences);
  noteIngested(draft, flaws);
  if (saturated && roll(draft, 'world', (rng) => rng.chance(PILL_SATURATION.chance)))
    effects.push({ kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'pill saturation' });
  return effects;
}
