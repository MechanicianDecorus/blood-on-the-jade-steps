/**
 * The sect economy (docs/03 §4.3, docs/06 §4, docs/08 M5): opening hours,
 * flaw rates per market, Dawn restock on the 'loot' stream, prices, and the
 * buy that never merges a ware into a stack.
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import { RNG_STREAMS } from '../../../src/core/schema';
import type { NpcId, RunSaveState } from '../../../src/core/schema';
import { ADULTERATED_FLAW_CHANCE, buyPrice, restockMerchants, sellPrice } from '../../../src/core/world/merchants';
import { content, draftOf, newRun } from '../../helpers/run';
import { atSlot, standNear } from '../../helpers/sect';

const HALL: NpcId = 'npc.steward_pang';
const PAVILION: NpcId = 'npc.pill_master_ouyang';
const BLACK_MARKET: NpcId = 'npc.lame_feng';
const STALL: NpcId = 'npc.mo_xianling';

/** Share of flawed wares over `n` restocks of one market. */
function flawRate(run: RunSaveState, npc: NpcId, n: number): number {
  const draft = draftOf(run);
  let wares = 0;
  let flawed = 0;
  for (let i = 0; i < n; i++) {
    restockMerchants(draft, content, npc);
    for (const w of draft.world.merchants[npc]!.stock) {
      wares++;
      if (w.flaws.length > 0) flawed++;
      expect(w.flaws.length).toBeLessThanOrEqual(1);
    }
  }
  return flawed / wares;
}

describe('markets', () => {
  it('keep their hours: the Hall by day, the Black Market at night, Mo’s stall in the afternoon', () => {
    expect(content.npcs.get(HALL).merchant).toMatchObject({ market: 'hall', currency: 'merit', open: ['morning', 'afternoon'] });
    expect(content.npcs.get(PAVILION).merchant).toMatchObject({ market: 'hall', currency: 'spirit_stones', open: ['morning', 'afternoon'] });
    expect(content.npcs.get(BLACK_MARKET).merchant).toMatchObject({ market: 'black_market', currency: 'spirit_stones', open: ['night'] });
    expect(content.npcs.get(STALL).merchant).toMatchObject({ market: 'stall', currency: 'spirit_stones', open: ['afternoon'] });
    const run = newRun();
    const closed = (npc: NpcId, slot: number) => reduce(atSlot(run, slot), { type: 'buy', merchant: npc, index: 0 }, content).events;
    for (const slot of [0, 1, 2]) expect(closed(BLACK_MARKET, slot)).toContainEqual({ type: 'denied', reason: 'Lame Feng is not trading now' });
    for (const slot of [0, 1, 3]) expect(closed(STALL, slot)).toContainEqual({ type: 'denied', reason: 'Mo Xianling is not trading now' });
    for (const slot of [0, 3]) expect(closed(HALL, slot)).toContainEqual({ type: 'denied', reason: 'Steward Pang Fu is not trading now' });
    const night = draftOf(standNear(atSlot(run, 3), BLACK_MARKET));
    night.inventory.spiritStones = 500;
    expect(reduce(night, { type: 'buy', merchant: BLACK_MARKET, index: 0 }, content).events.some((e) => e.type === 'traded')).toBe(true);
  });

  it('flaw their wares at the rates of docs/03 §4.3', () => {
    const run = newRun();
    expect(flawRate(run, HALL, 400)).toBeLessThan(0.05);
    expect(flawRate(run, PAVILION, 400)).toBe(0);
    const bm = flawRate(run, BLACK_MARKET, 600);
    expect(bm).toBeGreaterThanOrEqual(0.25);
    expect(bm).toBeLessThanOrEqual(0.4);
    const stall = flawRate(run, STALL, 600);
    expect(stall).toBeGreaterThan(0.07);
    expect(stall).toBeLessThan(0.13);
  });

  it('Mo’s stall restocks at 60% flawed while adulterated herbs are about', () => {
    const run = draftOf(newRun());
    run.world.sabotage.push({ method: 'adulterate_herbs', actor: 'npc.mo_xianling', trace: 'tr.1', uses: 2, until: null });
    expect(ADULTERATED_FLAW_CHANCE).toBe(0.6);
    const rate = flawRate(run, STALL, 600);
    expect(rate).toBeGreaterThan(0.55);
    expect(rate).toBeLessThan(0.65);
  });

  it('restock only on the loot stream, at Dawn once the interval has passed', () => {
    const run = newRun();
    const draft = draftOf(run);
    restockMerchants(draft, content);
    // Day 1: every market was stocked at creation, so nothing is due and nothing rolls.
    expect(draft.world.merchants).toEqual(run.world.merchants);
    restockMerchants(draft, content, BLACK_MARKET);
    expect(RNG_STREAMS.filter((s) => JSON.stringify(draft.rng[s]) !== JSON.stringify(run.rng[s]))).toEqual(['loot']);
    // Rest to Day 4 Dawn: the Hall (every 3 days) has restocked by then.
    let r = run;
    while (r.calendar.slot < 12) r = reduce(r, { type: 'commit_activity', params: { activity: 'rest' } }, content).run;
    const every = content.npcs.get(HALL).merchant!.restockEveryDays;
    expect(r.world.merchants[HALL]!.restockedDay).toBe(1 + every);
  });

  it('price by value × tier × market, buy back at half, and never stack a purchase', () => {
    const run = newRun();
    const bm = content.npcs.get(BLACK_MARKET).merchant!;
    const ware = run.world.merchants[BLACK_MARKET]!.stock[0]!;
    const def = content.items.get(ware.def);
    const tier = content.qualityTiers.find(def.tier)?.valueMult ?? 1;
    const price = buyPrice(run, content, bm, ware.def);
    expect(price).toBe(Math.max(1, Math.round(def.value * tier * bm.priceMult)));
    expect(sellPrice(run, content, bm, ware.def)).toBe(Math.floor(price * 0.5));

    // Two units of one ware bought one after the other stay two things: a stack would merge hidden truth.
    const rich = draftOf(standNear(atSlot(run, 3), BLACK_MARKET));
    rich.inventory.spiritStones = 500;
    rich.world.merchants[BLACK_MARKET]!.stock[0]!.qty = 2;
    const once = reduce(rich, { type: 'buy', merchant: BLACK_MARKET, index: 0 }, content).run;
    const twice = reduce(once, { type: 'buy', merchant: BLACK_MARKET, index: 0 }, content).run;
    const bought = twice.inventory.items.slice(rich.inventory.items.length);
    expect(bought.map((b) => [b.def, b.qty])).toEqual([[ware.def, 1], [ware.def, 1]]);
    expect(new Set(bought.map((b) => b.id)).size).toBe(2);
    expect(twice.world.merchants[BLACK_MARKET]!.stock.some((w) => w.id === ware.id)).toBe(false);
    expect(twice.inventory.spiritStones).toBe(500 - 2 * price);
  });
});
