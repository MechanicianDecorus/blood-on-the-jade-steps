/**
 * @module core/run/freeActions
 * Commands that cost no slot (docs/03 §3.1): stepping, equipping, arranging
 * stance loadouts and swallowing pills. Each handler mutates the reducer's
 * private draft and returns null, or returns a denial reason (the reducer then
 * discards the draft). Handlers validate their input defensively: commands
 * come from players, bots and the debug hook.
 *
 * M1 movement stays inside the current zone on walkable tiles; zone exits,
 * heights and interactables arrive with the M2 diorama.
 */
import { TOXICITY_MAX } from '../constants.ts';
import { roll, emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { consumeInstance, unequip } from '../rules/inventory.ts';
import type {
  Effect,
  EquipSlot,
  Facing,
  ItemInstanceId,
  Loadout,
  RunSaveState,
  Stance,
  StanceSlot,
  TechniqueId,
  ZoneDef,
} from '../schema/index.ts';
import { FACINGS, STANCES } from '../schema/index.ts';
import { findInstance } from './selectors.ts';

export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'relic0', 'relic1', 'belt0', 'belt1', 'belt2', 'belt3'];
export const STANCE_SLOTS: readonly StanceSlot[] = ['technique0', 'technique1', 'counter_art', 'passive'];

/** Pill saturation (docs/04 §6.3): at toxicity ≥ 90 each further pill risks Qi Deviation. */
export const PILL_SATURATION = { atLeast: 90, chance: 0.5 } as const;

const STEP: Readonly<Record<Facing, { readonly dx: number; readonly dy: number }>> = {
  n: { dx: 0, dy: -1 },
  e: { dx: 1, dy: 0 },
  s: { dx: 0, dy: 1 },
  w: { dx: -1, dy: 0 },
};

export function isWalkable(zone: ZoneDef, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= zone.map.width || y >= zone.map.height) return false;
  const key = zone.map.terrain[y]?.[x];
  return key !== undefined && zone.map.legend[key]?.walkable === true;
}

export function step(draft: RunSaveState, ctx: EffectContext, dir: Facing): string | null {
  if (!FACINGS.includes(dir)) return 'unknown direction';
  const loc = draft.world.location;
  loc.facing = dir;
  const zone = ctx.content.zones.find(loc.zone);
  const x = loc.tile.x + STEP[dir].dx;
  const y = loc.tile.y + STEP[dir].dy;
  if (zone && isWalkable(zone, x, y)) loc.tile = { x, y };
  emit(ctx, { type: 'moved', zone: loc.zone, tile: { ...loc.tile }, facing: dir });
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
 * in battle (M3); manuals are studied (M4).
 */
export function useItem(draft: RunSaveState, ctx: EffectContext, item: ItemInstanceId): string | null {
  const inst = findInstance(draft, item);
  if (!inst) return 'you do not have that item';
  const def = ctx.content.items.get(inst.def);
  if (def.kind === 'talisman') return 'talismans are burned in battle (M3)';
  if (def.kind === 'manual') return 'manuals are studied at the Scripture Pavilion (M4)';
  if (def.kind !== 'pill') return `${def.name} cannot be used`;

  const flaws = inst.flaws;
  const saturated = draft.character.afflictions.toxicity >= PILL_SATURATION.atLeast;
  if (!consumeInstance(draft, ctx, inst.id, 1)) return 'you do not have that item';
  const effects: Effect[] = [...def.effects];
  if (def.toxicity > 0)
    effects.push({ kind: 'setback', setback: 'pill_toxicity', amount: Math.min(def.toxicity, TOXICITY_MAX), cause: `ingested ${def.name}` });
  if (def.purityCost > 0)
    effects.push({ kind: 'setback', setback: 'impure_foundation', amount: def.purityCost, cause: `ingested ${def.name}` });
  for (const flaw of flaws) effects.push(...flaw.consequences);
  if (saturated && roll(draft, 'world', (rng) => rng.chance(PILL_SATURATION.chance)))
    effects.push({ kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'pill saturation' });
  applyEffectsTo(draft, effects, ctx);
  return null;
}
