/**
 * @module data/merchants
 * The sect's counters (docs/03 §4.3): what each keeper stocks, how often and
 * how honestly. Restocked at Dawn on the 'loot' stream (core/world/merchants.ts).
 *
 *   Contribution Hall   Steward Pang     merit   Morning, Afternoon  2% flawed
 *   Pill Pavilion       Ouyang Qin       stones  Morning, Afternoon  honest (incense, cures)
 *   Black Market        Lame Feng        stones  Night               25–40% flawed
 *   Garden stall        Mo Xianling      stones  Afternoon           10% (60% after adulterating)
 *
 * The Hall's `priceMult` 1.7 converts stone value into merit (docs/03 §4.2:
 * a tier-1 pill is 12 stones, 20 merit). The Pill Pavilion's counter is an
 * official one (market 'hall', provenance 'hall'), priced in stones.
 */
import type { MerchantProfile, StockEntry } from '../core/schema/index.ts';
import { HERB_FLAWS, MANUAL_FLAWS, PILL_FLAWS, TALISMAN_FLAWS, WEAPON_FLAWS } from './flaws.ts';

const HALL_FLAW = 0.02;

const hallStock: readonly StockEntry[] = [
  { item: 'item.pill_qi_restoration', qty: [2, 4], weight: 4, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.pill_blood_clotting', qty: [2, 3], weight: 4, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.pill_spirit_gathering', qty: [1, 3], weight: 3, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.pill_sinew_strengthening', qty: [1, 3], weight: 2, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.pill_qi_gathering', qty: [1, 2], weight: 3, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.pill_bone_knitting', qty: [1, 2], weight: 2, flawChance: HALL_FLAW, flawPool: PILL_FLAWS },
  { item: 'item.talisman_flame', qty: [1, 2], weight: 2, flawChance: HALL_FLAW, flawPool: TALISMAN_FLAWS },
  { item: 'item.wpn_outer_sect_sword', qty: [1, 1], weight: 1, flawChance: HALL_FLAW, flawPool: WEAPON_FLAWS },
  { item: 'item.manual_azure_cloud', qty: [1, 1], weight: 1, flawChance: HALL_FLAW, flawPool: MANUAL_FLAWS },
  { item: 'item.manual_rooted_mountain', qty: [1, 1], weight: 1, flawChance: HALL_FLAW, flawPool: MANUAL_FLAWS, minDay: 5 },
];

export const HALL_MARKET: MerchantProfile = {
  market: 'hall',
  currency: 'merit',
  stock: hallStock,
  stockSize: 6,
  restockEveryDays: 3,
  priceMult: 1.7,
  open: ['morning', 'afternoon'],
  buys: ['material'],
};

export const PAVILION_COUNTER: MerchantProfile = {
  market: 'hall',
  currency: 'spirit_stones',
  stock: [
    { item: 'item.incense_calm_heart', qty: [2, 3], weight: 5, flawChance: 0, flawPool: [] },
    { item: 'item.pill_detoxifying', qty: [1, 2], weight: 3, flawChance: 0, flawPool: [] },
    { item: 'item.pill_bone_knitting', qty: [1, 2], weight: 2, flawChance: 0, flawPool: [] },
    { item: 'item.pill_heart_protecting', qty: [1, 1], weight: 1, flawChance: 0, flawPool: [], minDay: 8 },
  ],
  stockSize: 3,
  restockEveryDays: 2,
  priceMult: 1,
  open: ['morning', 'afternoon'],
  buys: ['herb'],
};

const BM_LOW = 0.25;
const BM_HIGH = 0.4;

export const BLACK_MARKET: MerchantProfile = {
  market: 'black_market',
  currency: 'spirit_stones',
  stock: [
    { item: 'item.pill_tiger_marrow', qty: [1, 3], weight: 4, flawChance: BM_HIGH, flawPool: PILL_FLAWS },
    { item: 'item.pill_ghost_lantern', qty: [1, 3], weight: 4, flawChance: BM_HIGH, flawPool: PILL_FLAWS },
    { item: 'item.pill_qi_gathering', qty: [1, 3], weight: 3, flawChance: BM_LOW, flawPool: PILL_FLAWS },
    { item: 'item.pill_detoxifying', qty: [1, 2], weight: 2, flawChance: BM_LOW, flawPool: PILL_FLAWS },
    { item: 'item.pill_foundation', qty: [1, 1], weight: 1, flawChance: BM_HIGH, flawPool: PILL_FLAWS, minDay: 10 },
    { item: 'item.herb_jade_lotus', qty: [1, 2], weight: 2, flawChance: BM_LOW, flawPool: HERB_FLAWS },
    { item: 'item.herb_cinnabar_root', qty: [1, 3], weight: 2, flawChance: BM_LOW, flawPool: HERB_FLAWS },
    { item: 'item.talisman_thunder', qty: [1, 2], weight: 2, flawChance: BM_HIGH, flawPool: TALISMAN_FLAWS },
    { item: 'item.wpn_iron_sabre', qty: [1, 1], weight: 1, flawChance: BM_LOW, flawPool: WEAPON_FLAWS },
    { item: 'item.wpn_jade_needle_dagger', qty: [1, 1], weight: 1, flawChance: BM_LOW, flawPool: WEAPON_FLAWS, minDay: 12 },
    { item: 'item.manual_ember_palm', qty: [1, 1], weight: 1, flawChance: BM_HIGH, flawPool: MANUAL_FLAWS },
    { item: 'item.manual_azure_cloud', qty: [1, 1], weight: 1, flawChance: BM_HIGH, flawPool: MANUAL_FLAWS },
    { item: 'item.mat_river_scale', qty: [1, 2], weight: 1, flawChance: 0, flawPool: [] },
  ],
  stockSize: 7,
  restockEveryDays: 2,
  priceMult: 0.6,
  open: ['night'],
  buys: ['herb', 'pill', 'talisman', 'weapon', 'manual', 'material', 'relic'],
};

export const GARDEN_STALL: MerchantProfile = {
  market: 'stall',
  currency: 'spirit_stones',
  stock: [
    { item: 'item.herb_dewdrop_grass', qty: [2, 4], weight: 4, flawChance: 0.1, flawPool: HERB_FLAWS },
    { item: 'item.herb_yellow_earth_ginseng', qty: [1, 3], weight: 3, flawChance: 0.1, flawPool: HERB_FLAWS },
    { item: 'item.herb_iron_bark', qty: [1, 2], weight: 2, flawChance: 0.1, flawPool: HERB_FLAWS },
    { item: 'item.herb_frost_moss', qty: [1, 2], weight: 2, flawChance: 0.1, flawPool: HERB_FLAWS },
    { item: 'item.herb_cinnabar_root', qty: [1, 2], weight: 2, flawChance: 0.1, flawPool: HERB_FLAWS },
    { item: 'item.herb_jade_lotus', qty: [1, 1], weight: 1, flawChance: 0.1, flawPool: HERB_FLAWS },
  ],
  stockSize: 4,
  restockEveryDays: 1,
  priceMult: 0.9,
  open: ['afternoon'],
  buys: ['herb'],
};
