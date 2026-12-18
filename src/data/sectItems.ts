/**
 * @module data/sectItems
 * Goods of the sect markets (docs/03 §4, M5): Calm-Heart Incense from the
 * Pill Pavilion (Heart Demon −1, at most once a day, docs/04 §6.5), the Hall's
 * sanctioned pills, the Black Market's unsealed ones, and the expedition
 * materials the Contribution Hall turns into merit (`meritValue`).
 */
import type { ItemDef } from '../core/schema/index.ts';

const material = (id: ItemDef['id'], name: string, value: number, meritValue: number, description: string): ItemDef => ({
  id,
  kind: 'material',
  name,
  tier: 'mortal',
  value,
  stackable: true,
  description,
  tags: ['material', 'loot'],
  meritValue,
});

export const SECT_ITEMS: readonly ItemDef[] = [
  // ── Pill Pavilion ──────────────────────────────────────────────────────────
  {
    id: 'item.incense_calm_heart',
    kind: 'pill',
    name: 'Calm-Heart Incense',
    tier: 'mortal',
    value: 15,
    stackable: true,
    description: 'Sandalwood and something bitter. One stick quiets the heart: Heart Demon −1, no more than once a day.',
    tags: ['cure', 'incense', 'once_per_day'],
    effects: [{ kind: 'cure', setback: 'heart_demon', amount: 1 }],
    toxicity: 0,
    purityCost: 0,
  },
  // ── Contribution Hall ──────────────────────────────────────────────────────
  {
    id: 'item.pill_spirit_gathering',
    kind: 'pill',
    name: 'Spirit-Gathering Pill',
    tier: 'mortal',
    value: 16,
    stackable: true,
    description: 'Sect-sealed and dull as chalk. A steady trickle of Qi: +25 cultivation progress.',
    tags: ['cultivation', 'hall'],
    effects: [{ kind: 'cultivation', amount: 25 }],
    toxicity: 8,
    purityCost: 1,
  },
  {
    id: 'item.pill_sinew_strengthening',
    kind: 'pill',
    name: 'Sinew-Strengthening Pill',
    tier: 'mortal',
    value: 14,
    stackable: true,
    description: 'Warms the tendons for a day of drills: +15 tempering.',
    tags: ['tempering', 'hall'],
    effects: [{ kind: 'tempering', amount: 15 }],
    toxicity: 6,
    purityCost: 0,
  },
  // ── Black Market ───────────────────────────────────────────────────────────
  {
    id: 'item.pill_tiger_marrow',
    kind: 'pill',
    name: 'Tiger-Marrow Pill',
    tier: 'mortal',
    value: 24,
    stackable: true,
    description: 'Unsealed, rolled by a hand that did not wash. Fierce: +45 cultivation, and you will feel it.',
    tags: ['cultivation', 'unsealed'],
    effects: [{ kind: 'cultivation', amount: 45 }],
    toxicity: 18,
    purityCost: 3,
  },
  {
    id: 'item.pill_ghost_lantern',
    kind: 'pill',
    name: 'Ghost-Lantern Pill',
    tier: 'mortal',
    value: 18,
    stackable: true,
    description: 'Glows faintly green in the dark. Restores 40 HP and 40 Qi at a toxic price.',
    tags: ['battle', 'unsealed'],
    effects: [{ kind: 'vitals', hp: 40, qi: 40 }],
    toxicity: 16,
    purityCost: 1,
    combatEffects: [
      { kind: 'heal', amount: 40 },
      { kind: 'restore_qi', amount: 40 },
    ],
  },
  // ── Expedition materials (the Hall pays merit for them) ────────────────────
  material('item.mat_beast_core', 'Spirit-Beast Core', 12, 20, 'A cloudy bead from a spirit beast’s gut. The Hall pays merit for every one turned in.'),
  material('item.mat_bandit_token', 'Bandit Token', 6, 15, 'A brass token of the Ridge bandits. Turned in at the Hall, it counts as a bounty.'),
  material('item.mat_ruin_shard', 'Inscribed Ruin Shard', 20, 30, 'Pottery from the Drowned Valley, inscribed in a script older than the sect.'),
  material('item.mat_river_scale', 'River Scale', 10, 0, 'A cold, silver scale. Auntie Rong sells them as charms; the Hall will not take them.'),
];
