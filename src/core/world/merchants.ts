/**
 * @module core/world/merchants
 * The sect economy (docs/03 §4.3, docs/06 §4): three markets, each run by an
 * NPC with a `MerchantProfile`:
 *
 *   Contribution Hall     Steward Pang   merit         Morning, Afternoon   honest goods
 *   Back-Alley Market     Lame Feng      Spirit Stones Night                25–40% flawed
 *   Mo's Garden Stall     Mo Xianling    Spirit Stones Afternoon            10% flawed, 60% adulterated
 *
 * Stock is rolled on the 'loot' stream at Dawn every `restockEveryDays`
 * (and at run creation). Each entry rolls its `flawChance` and draws a flaw
 * from its `flawPool`: hidden truth that only scrutiny or an appraiser sees.
 *
 * Prices: value × tier.valueMult × priceMult × rank perks (`price` modifiers
 * for the Hall and the Black Market), at least 1. Merchants buy back the kinds
 * they list at half that; the Hall pays a material's `meritValue` instead.
 * Buying never merges the ware into a stack: stacking on hidden truth would
 * leak it. Trading is a free action at an open counter within talking reach.
 */
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { consumeInstance } from '../rules/inventory.ts';
import { applyModifiers, collectModifiers } from '../rules/modifiers.ts';
import { liveSabotage, plantOnPurchase } from '../rivals/pendingSabotage.ts';
import { currentDay, currentTimeSlot, findInstance, isEquipped, netMerit } from '../run/selectors.ts';
import type {
  ContentDB,
  ItemId,
  ItemInstance,
  ItemInstanceId,
  MerchantProfile,
  NpcDef,
  NpcId,
  ProvenanceSource,
  RunSaveState,
} from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { TALK_REACH, nearNpc } from './presence.ts';

/** Merchants buy back at this share of their selling price. */
export const SELL_RATIO = 0.5;
/** Mo's stall while adulterated herbs are about (docs/03 §5.3). */
export const ADULTERATED_FLAW_CHANCE = 0.6;

const MARKET_SOURCE: Readonly<Record<MerchantProfile['market'], ProvenanceSource>> = {
  hall: 'hall',
  black_market: 'black_market',
  stall: 'stall',
};

export interface Counter {
  readonly npc: NpcDef;
  readonly profile: MerchantProfile;
}

/** An open market whose keeper stands within reach, else a denial reason. */
export function merchantCounter(run: RunSaveState, content: ContentDB, npc: NpcId): Counter | string {
  const def = content.npcs.find(npc);
  const profile = def?.merchant;
  if (!def || !profile) return 'they have nothing to sell';
  if (!profile.open.includes(currentTimeSlot(run))) return `${def.name} is not trading now`;
  const near = nearNpc(run, content, npc, TALK_REACH);
  if (typeof near === 'string') return near;
  return { npc: def, profile };
}

/** What one unit costs at this market, in its currency. */
export function buyPrice(run: RunSaveState, content: ContentDB, profile: MerchantProfile, item: ItemId): number {
  const def = content.items.get(item);
  const tier = content.qualityTiers.find(def.tier)?.valueMult ?? 1;
  let price = def.value * tier * profile.priceMult;
  if (profile.market !== 'stall') price = applyModifiers(price, collectModifiers(run, content), { kind: 'price', market: profile.market });
  return Math.max(1, Math.round(price));
}

/** What the merchant pays for one unit (0 = will not buy). */
export function sellPrice(run: RunSaveState, content: ContentDB, profile: MerchantProfile, item: ItemId): number {
  const def = content.items.get(item);
  if (!profile.buys.includes(def.kind)) return 0;
  if (profile.currency === 'merit') return def.kind === 'material' ? def.meritValue : 0;
  return Math.floor(buyPrice(run, content, profile, item) * SELL_RATIO);
}

function rollStock(draft: RunSaveState, npc: NpcId, profile: MerchantProfile, day: number): ItemInstance[] {
  const adulterated = profile.market === 'stall' && liveSabotage(draft, 'adulterate_herbs') !== null;
  return roll(draft, 'loot', (rng) => {
    const pool = profile.stock.filter((e) => e.minDay === undefined || day >= e.minDay);
    const stock: ItemInstance[] = [];
    while (stock.length < profile.stockSize && pool.length > 0) {
      const [entry] = pool.splice(rng.weightedIndex(pool.map((e) => e.weight)), 1);
      if (!entry) break;
      const chance = adulterated ? Math.max(entry.flawChance, ADULTERATED_FLAW_CHANCE) : entry.flawChance;
      const flawed = entry.flawPool.length > 0 && rng.chance(chance);
      stock.push({
        id: `ii.${draft.inventory.nextSeq++}`,
        def: entry.item,
        qty: rng.range(entry.qty),
        flaws: flawed ? [cloneJson(rng.pick(entry.flawPool))] : [],
        provenance: { source: MARKET_SOURCE[profile.market], from: npc, slot: draft.calendar.slot },
        appraisals: [],
        bound: false,
      });
    }
    return stock;
  });
}

/** Restock every market that is due (Dawn), or one market now (`only`). */
export function restockMerchants(draft: RunSaveState, content: ContentDB, only?: NpcId): void {
  const day = currentDay(draft);
  for (const npc of content.npcs.all) {
    const profile = npc.merchant;
    if (!profile || (only !== undefined && npc.id !== only)) continue;
    const state = draft.world.merchants[npc.id];
    if (only === undefined && state && day - state.restockedDay < profile.restockEveryDays) continue;
    draft.world.merchants[npc.id] = { stock: rollStock(draft, npc.id, profile, day), restockedDay: day };
  }
}

export function buy(draft: RunSaveState, ctx: EffectContext, merchant: NpcId, index: number): string | null {
  const counter = merchantCounter(draft, ctx.content, merchant);
  if (typeof counter === 'string') return counter;
  const stock = draft.world.merchants[merchant]?.stock;
  const ware = Number.isInteger(index) ? stock?.[index] : undefined;
  if (!stock || !ware) return 'there is no such ware';
  const { profile } = counter;
  const price = buyPrice(draft, ctx.content, profile, ware.def);
  if (profile.currency === 'spirit_stones') {
    if (draft.inventory.spiritStones < price) return `it costs ${price} Spirit Stones`;
    draft.inventory.spiritStones -= price;
    emit(ctx, { type: 'currency', spiritStones: -price, merit: 0 });
  } else {
    if (netMerit(draft.merit) < price) return `it costs ${price} merit`;
    applyEffectsTo(draft, [{ kind: 'merit', delta: -price, reason: `bought ${ctx.content.items.get(ware.def).name}` }], ctx);
  }
  let unit: ItemInstance;
  if (ware.qty > 1) {
    ware.qty -= 1;
    unit = { ...cloneJson(ware), id: `ii.${draft.inventory.nextSeq++}`, qty: 1 };
  } else {
    stock.splice(index, 1);
    unit = ware;
  }
  plantOnPurchase(draft, ctx.content, unit);
  draft.inventory.items.push(unit);
  emit(ctx, { type: 'item_gained', item: unit.def, qty: 1 });
  emit(ctx, { type: 'traded', merchant, item: unit.def, side: 'buy', price, currency: profile.currency });
  return null;
}

export function sell(draft: RunSaveState, ctx: EffectContext, merchant: NpcId, item: ItemInstanceId): string | null {
  const counter = merchantCounter(draft, ctx.content, merchant);
  if (typeof counter === 'string') return counter;
  const inst = findInstance(draft, item);
  if (!inst) return 'you do not hold that';
  if (inst.bound) return 'it is bound to you';
  if (isEquipped(draft.character.loadout, inst.id)) return 'take it off first';
  const { npc, profile } = counter;
  const price = sellPrice(draft, ctx.content, profile, inst.def);
  if (price <= 0) return `${npc.name} will not buy that`;
  const def = inst.def;
  consumeInstance(draft, ctx, inst.id, 1);
  if (profile.currency === 'spirit_stones') {
    draft.inventory.spiritStones += price;
    emit(ctx, { type: 'currency', spiritStones: price, merit: 0 });
  } else applyEffectsTo(draft, [{ kind: 'merit', delta: price, reason: `turned in ${ctx.content.items.get(def).name}` }], ctx);
  emit(ctx, { type: 'traded', merchant, item: def, side: 'sell', price, currency: profile.currency });
  return null;
}
