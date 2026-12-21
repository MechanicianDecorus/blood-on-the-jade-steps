/**
 * @module data/heirlooms
 * Heirlooms the Wheel lets a later life carry (docs/06 §8.3–§8.4): one per run,
 * chosen at creation, capped at Low-Spirit. They are items, so they obey every
 * rule items do (they can be lost, sold, stolen); the No-Stat-Bloat rule allows
 * nothing else. Each is unlocked by an echo in data/echoes.ts.
 */
import type { ItemDef } from '../core/schema/index.ts';

export const HEIRLOOM_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.heirloom_lucky_copper',
    kind: 'relic',
    name: 'Ren Jiu’s Lucky Copper',
    tier: 'low_spirit',
    value: 2,
    stackable: false,
    description: 'A square-holed copper worn smooth by a thumb. Whoever carries it finds the way out (+15% to flee).',
    tags: ['heirloom'],
    // Relic modifiers scale with the tier's power (Low-Spirit ×1.25): +0.12 is +15% to flee.
    modifiers: [{ target: { kind: 'flee' }, op: 'add', value: 0.12 }],
    bound: false,
  },
  {
    id: 'item.heirloom_practice_blade',
    kind: 'weapon',
    name: 'Kuang’s Practice Blade',
    tier: 'mortal',
    value: 10,
    stackable: false,
    description: 'A blunted ring sword notched by ten champions. It teaches the arm to hold (+10% posture).',
    tags: ['heirloom'],
    weaponKind: 'sword',
    power: 11,
    postureDamage: 12,
    element: 'none',
    delayMult: 1.0,
    stanceBonus: { guard: 1.05 },
    modifiers: [{ target: { kind: 'derived', stat: 'max_posture' }, op: 'mul', value: 1.1 }],
  },
];
