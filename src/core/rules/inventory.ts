/**
 * @module core/rules/inventory
 * Item instances (docs/07 §4) as written by the `give_item` / `take_item`
 * effects and by `use_item`. Instance ids come from the monotonic
 * `inventory.nextSeq` (`ii.<n>`) and are never reused.
 *
 * Stacking: a grant merges into an existing instance only if the def is
 * stackable, BOTH sides are clean (no hidden flaws), neither carries appraisals
 * or is bound, and provenance source/from match. A flawed grant always gets its
 * own instance, so hidden truth never bleeds between stacks. Refined pills
 * (M4) merge only with the same refinement. M5's perceive layer
 * may group identical-looking stacks for display (Perception Firewall).
 *
 * Taking prefers unequipped instances, then the oldest (lowest seq). An equipped
 * instance that reaches 0 is unequipped before removal.
 */
import { equippedIds, instanceSeq } from '../run/selectors.ts';
import type {
  HiddenFlaw,
  ItemId,
  ItemInstance,
  ItemInstanceId,
  Loadout,
  NpcId,
  PillRefinement,
  ProvenanceSource,
  RunSaveState,
} from '../schema/index.ts';
import { cloneJson, jsonEqual } from '../util/json.ts';
import { emit, type EffectContext } from './context.ts';

/** Clear every loadout slot holding `id`. */
export function unequip(loadout: Loadout, id: ItemInstanceId): void {
  if (loadout.weapon === id) loadout.weapon = null;
  loadout.relics.forEach((r, i) => {
    if (r === id) loadout.relics[i] = null;
  });
  loadout.belt.forEach((b, i) => {
    if (b === id) loadout.belt[i] = null;
  });
}

function canMerge(inst: ItemInstance, item: ItemId, source: ProvenanceSource, from: NpcId | undefined, refined?: PillRefinement): boolean {
  return (
    inst.def === item &&
    jsonEqual(inst.refined ?? null, refined ?? null) &&
    inst.flaws.length === 0 &&
    inst.appraisals.length === 0 &&
    !inst.bound &&
    inst.provenance.source === source &&
    inst.provenance.from === from
  );
}

export function giveItem(
  draft: RunSaveState,
  ctx: EffectContext,
  item: ItemId,
  qty: number,
  source: ProvenanceSource,
  flaws: readonly HiddenFlaw[] = [],
  from?: NpcId,
  refined?: PillRefinement,
): void {
  const n = Math.floor(qty);
  if (n <= 0) return;
  const def = ctx.content.items.get(item);
  const inv = draft.inventory;
  const bound = def.kind === 'relic' && def.bound;
  const mint = (count: number): void => {
    const inst: ItemInstance = {
      id: `ii.${inv.nextSeq}`,
      def: item,
      qty: count,
      flaws: cloneJson([...flaws]),
      provenance: from === undefined ? { source, slot: draft.calendar.slot } : { source, from, slot: draft.calendar.slot },
      appraisals: [],
      bound,
      ...(refined ? { refined: { ...refined } } : {}),
    };
    inv.nextSeq += 1;
    inv.items.push(inst);
  };

  if (def.stackable) {
    const stack = flaws.length === 0 && !bound ? inv.items.find((i) => canMerge(i, item, source, from, refined)) : undefined;
    if (stack) stack.qty += n;
    else mint(n);
  } else {
    for (let i = 0; i < n; i++) mint(1);
  }
  emit(ctx, { type: 'item_gained', item, qty: n });
}

/** Remove up to `qty` of a def; returns how many were taken. */
export function takeItem(draft: RunSaveState, ctx: EffectContext, item: ItemId, qty: number): number {
  let remaining = Math.floor(qty);
  if (remaining <= 0) return 0;
  const equipped = new Set(equippedIds(draft.character.loadout));
  const order = draft.inventory.items
    .filter((i) => i.def === item)
    .sort((a, b) => Number(equipped.has(a.id)) - Number(equipped.has(b.id)) || instanceSeq(a.id) - instanceSeq(b.id));
  let taken = 0;
  for (const inst of order) {
    if (remaining <= 0) break;
    const n = Math.min(inst.qty, remaining);
    inst.qty -= n;
    remaining -= n;
    taken += n;
  }
  pruneEmpty(draft);
  if (taken > 0) emit(ctx, { type: 'item_lost', item, qty: taken });
  return taken;
}

/** Remove `qty` from one specific instance (use_item). False if it cannot. */
export function consumeInstance(draft: RunSaveState, ctx: EffectContext, id: ItemInstanceId, qty = 1): boolean {
  const inst = draft.inventory.items.find((i) => i.id === id);
  if (!inst || inst.qty < qty || qty <= 0) return false;
  inst.qty -= qty;
  pruneEmpty(draft);
  emit(ctx, { type: 'item_lost', item: inst.def, qty });
  return true;
}

/** Remove up to `qty` from one specific instance (the herbs a cauldron used); returns how many. */
export function takeFromInstance(draft: RunSaveState, ctx: EffectContext, id: ItemInstanceId, qty: number): number {
  const inst = draft.inventory.items.find((i) => i.id === id);
  const n = inst ? Math.min(inst.qty, Math.floor(qty)) : 0;
  if (!inst || n <= 0) return 0;
  inst.qty -= n;
  pruneEmpty(draft);
  emit(ctx, { type: 'item_lost', item: inst.def, qty: n });
  return n;
}

function pruneEmpty(draft: RunSaveState): void {
  for (const inst of draft.inventory.items) if (inst.qty <= 0) unequip(draft.character.loadout, inst.id);
  draft.inventory.items = draft.inventory.items.filter((i) => i.qty > 0);
}
