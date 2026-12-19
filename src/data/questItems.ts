/**
 * @module data/questItems
 * Things the quests hand over (docs/06 §6): evidence you can hold, lose, sell
 * or lay before a judge, plus the two pieces of origin gear M6 adds, the
 * Exiled Heir's branch pendant and the Woodcutter's axe (docs/06 §2.4).
 */
import type { ItemDef } from '../core/schema/index.ts';

const key = (id: ItemDef['id'], name: string, description: string): ItemDef => ({
  id,
  kind: 'key',
  name,
  tier: 'mortal',
  value: 0,
  stackable: false,
  description,
  tags: ['quest', 'evidence'],
});

export const QUEST_ITEMS: readonly ItemDef[] = [
  key('item.key_second_ledger', 'Steward Pang’s Second Ledger', 'Every page in the same careful hand. Lan Qiuye’s name, and beside it, silver.'),
  key('item.key_rong_receipt', 'Auntie Rong’s Receipt Page', 'Twelve mirror-gloss longevity pills, sold to a man in a magistrate’s livery. Six months before your master hanged.'),
  key('item.key_wager_slip', 'River-Town Wager Slip', 'A bet on your losing, placed the night before the duel, stamped with an Outer Stewardry runner’s chop.'),
  key('item.key_sealed_note', 'Hua Yue’s Sealed Note', 'Plum-blossom wax. Whoever reads it first decides who gets hurt.'),
  {
    id: 'item.relic_branch_jade_pendant',
    kind: 'relic',
    name: 'Branch Jade Pendant',
    tier: 'low_spirit',
    value: 60,
    stackable: false,
    description: 'The lesser hall’s seal, cut in green jade. Worth more as a claim than as a stone.',
    tags: ['origin', 'heirloom'],
    modifiers: [
      { target: { kind: 'derived', stat: 'qi_defense' }, op: 'add', value: 3 },
      { target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: 5 },
    ],
    bound: false,
  },
  {
    id: 'item.wpn_wood_axe',
    kind: 'weapon',
    name: 'Woodcutter’s Axe',
    tier: 'mortal',
    value: 8,
    stackable: false,
    description: 'Scorched along the haft. It hums in a thunderstorm, which you have learned not to mention.',
    tags: ['origin'],
    weaponKind: 'sabre',
    power: 14,
    postureDamage: 14,
    element: 'none',
    delayMult: 1.15,
    stanceBonus: { guard: 1.05 },
    modifiers: [],
  },
];
