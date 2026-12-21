/**
 * @module data/inheritance
 * The three rewards of the Inheritance of the Drowned Moon (docs/04 §8.3): the
 * hidden Drowned Moon Canon and its techniques, the bound Moon-Drinking
 * Scabbard, and the forbidden Reflected Moon Counter. The Qiyu and its clues
 * live in data/qiyu.ts.
 *
 * Tide-Reversal Guard answers `qi` in Iron Deflect (mitigate → counter); Iron
 * Deflect already counters `heavy`, so the art fires on heavy blows without
 * having to answer them (an art never answers a class it already counters,
 * docs/05 §4.3). The Reflected Moon is the one art allowed to touch an exposed
 * read: it never makes a counter, it turns exposure into mitigation and reflects
 * half the blow (core/combat/formulas.ts resolveOutcome).
 */
import type { ItemDef, ManualDef, StatusId, TechniqueDef } from '../core/schema/index.ts';

const ANY_STANCE = ['sword', 'guard', 'evade', 'disrupt'] as const;
/** Afflictions the scabbard may wash off (never the bearer's own guarded or focused). */
const AFFLICTIONS: readonly StatusId[] = ['bleed', 'poison', 'burn', 'chill', 'shock', 'stagger', 'sealed', 'slowed'];

export const INHERITANCE_MANUALS: readonly ManualDef[] = [
  {
    id: 'manual.drowned_moon_canon',
    name: 'Drowned Moon Canon',
    tier: 'mid_spirit',
    element: 'ice',
    source: 'inheritance',
    unlocks: [
      { technique: 'tech.moon_sinking_palm', mastery: 0 },
      { technique: 'tech.tide_reversal_guard', mastery: 0 },
      { technique: 'tech.still_water_heart', mastery: 0 },
    ],
    puzzle: { size: 5, givens: 7, glyphs: 'wuxing', masteryPerSolve: 15 },
    lore: 'Yue Chenzhou wrote it on the water with her sword, and the water remembered. Read it the way the moon reads the pool: reversed.',
  },
];

export const INHERITANCE_TECHNIQUES: readonly TechniqueDef[] = [
  {
    id: 'tech.moon_sinking_palm',
    name: 'Moon-Sinking Palm',
    manual: 'manual.drowned_moon_canon',
    role: 'active',
    stances: ['disrupt', 'evade'],
    element: 'ice',
    qiCost: 10,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 58, element: 'ice', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'chill', turns: 2, chance: 0.5 },
    ],
    delayMult: 1.0,
    tags: ['debuff'],
    description: 'A palm pressed down as the moon presses on still water. The cold goes in and does not come out.',
  },
  {
    id: 'tech.tide_reversal_guard',
    name: 'Tide-Reversal Guard',
    manual: 'manual.drowned_moon_canon',
    role: 'counter_art',
    stances: ['guard'],
    element: 'water',
    qiCost: 6,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 42, element: 'water', scaling: 'qi_attack' },
      { kind: 'reflect_qi', ratio: 0.3 },
    ],
    delayMult: 1.0,
    tags: [],
    // Upgrades Iron Deflect vs Qi strikes; Iron Deflect already counters heavy blows, and the art fires on those too.
    answers: ['qi'],
    description: 'The tide does not resist the moon; it turns. Answers Qi strikes in Iron Deflect and rides every heavy counter.',
  },
  {
    id: 'tech.still_water_heart',
    name: 'Still Water Heart',
    manual: 'manual.drowned_moon_canon',
    role: 'passive',
    stances: [...ANY_STANCE],
    element: 'water',
    qiCost: 0,
    target: 'self',
    effects: [],
    delayMult: 1.0,
    tags: ['buff'],
    modifiers: [{ target: { kind: 'derived', stat: 'qi_defense' }, op: 'mul', value: 1.08 }],
    outOfCombat: [{ target: { kind: 'setback_gain', setback: 'heart_demon' }, op: 'add', value: -1 }],
    description: '+8% Qi defense while slotted; slotted in any stance, each Heart Demon gain is one stack lighter.',
  },
  {
    id: 'tech.reflected_moon_counter',
    name: 'Reflected Moon Counter',
    manual: null,
    role: 'counter_art',
    stances: [...ANY_STANCE],
    element: 'ice',
    qiCost: 0,
    target: 'single_enemy',
    effects: [{ kind: 'damage', power: 40, element: 'ice', scaling: 'qi_attack' }],
    delayMult: 1.0,
    tags: ['forbidden'],
    // Forbidden: never upgrades a read to a counter; it answers the class its stance is exposed to.
    answers: ['heavy', 'feint', 'qi', 'chant'],
    description:
      'Forbidden. Where you would be exposed, the blow lands mitigated and half of it returns to the striker. Each time, the reflection may smile back (20%: Heart Demon +1).',
  },
];

export const INHERITANCE_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.relic_moon_drinking_scabbard',
    kind: 'relic',
    name: 'Moon-Drinking Scabbard',
    tier: 'mid_spirit',
    value: 0,
    stackable: false,
    description: 'Bound. In Iron Deflect, each counter restores 8 Qi and washes off one affliction.',
    tags: ['inheritance', 'bound'],
    modifiers: [{ target: { kind: 'counter_power', stance: 'guard' }, op: 'mul', value: 1.1 }],
    bound: true,
    onCounter: { stance: 'guard', restoreQi: 8, cleanseOne: AFFLICTIONS },
  },
];
