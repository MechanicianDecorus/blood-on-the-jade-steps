/**
 * @module data/originGear
 * Starting gear the sample origins hand out (docs/06 §2.4), authored in M1 so
 * every origin can start a run. Resolves pending `item.wpn_rusted_dagger`,
 * `item.manual_nameless_fragment` and `manual.nameless_fragment`.
 */
import type { ItemDef, ManualDef } from '../core/schema/index.ts';

export const ORIGIN_GEAR_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.wpn_rusted_dagger',
    kind: 'weapon',
    name: 'Rusted Dagger',
    tier: 'cracked',
    value: 4,
    stackable: false,
    description: 'Your master’s herb knife. More rust than edge, but it was his.',
    tags: ['origin'],
    weaponKind: 'dagger',
    power: 9,
    postureDamage: 6,
    element: 'none',
    delayMult: 0.9,
    stanceBonus: { evade: 1.05 },
    modifiers: [],
  },
  {
    id: 'item.manual_nameless_fragment',
    kind: 'manual',
    name: 'Nameless Fragment',
    tier: 'low_spirit',
    value: 0,
    stackable: false,
    description: 'Half a page in a hand older than the sect. Someone wants it back.',
    tags: ['manual', 'origin', 'stolen'],
    manual: 'manual.nameless_fragment',
  },
];

export const ORIGIN_GEAR_MANUALS: readonly ManualDef[] = [
  {
    id: 'manual.nameless_fragment',
    name: 'Nameless Fragment',
    tier: 'low_spirit',
    element: 'none',
    source: 'origin',
    // Its techniques are lost with the missing pages (quest.whose_scroll, M6).
    unlocks: [],
    puzzle: { size: 5, givens: 9, glyphs: 'wuxing', masteryPerSolve: 10 },
    lore: 'Water-stained verses that circle a single unnamed meridian, then simply stop.',
  },
];
