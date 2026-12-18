/**
 * @module data/setbacks
 * The six setbacks and the limb rules of meridian damage (docs/04 §6), read by
 * core/rules/setbacks.ts (apply/cure), core/setbacks/* (rest, treatment,
 * meditation, Dawn decay) and core/combat/setup.ts (stage combat rules).
 *
 * Cures (CureOption): `rest` cures once `consecutive` rests in a row are
 * reached and only while the value is ≤ `whileAtMost`; `item` names the pill
 * that cures (its own effects do the curing); `treatment` is the `treatment`
 * activity with that physician, paying `cost`; `meditation` is the Dawn
 * Willpower check of `cultivate` purpose 'still_heart'; `natural_decay` runs
 * at Dawn.
 *
 * "Value" per setback (core/rules/afflictions.ts → afflictionValue):
 *   qi_deviation, heart_demon, injury → the stored counter
 *   pill_toxicity      → toxicity 0..100
 *   impure_foundation  → 100 − foundationPurity
 *   meridian_damage    → meridians that are blocked or fractured
 * Only the highest stage whose `atLeast` the value reaches is active.
 */
import { HEART_DEMON_MAX, INJURY_MAX, TOXICITY_MAX } from '../core/constants.ts';
import type { MeridianRuleDef, SetbackDef, SetbackStageDef } from '../core/schema/index.ts';
import { MERIDIANS } from '../core/schema/index.ts';

/** Blocked meridians cost 5% cultivation each (docs/04 §6.2). */
const MERIDIAN_STAGES: readonly SetbackStageDef[] = MERIDIANS.map((_, i) => {
  const blocked = i + 1;
  return {
    atLeast: blocked,
    label: blocked === 1 ? 'One channel blocked' : `${blocked} channels blocked`,
    modifiers: [{ target: { kind: 'cultivation_gain' }, op: 'mul', value: (100 - 5 * blocked) / 100 }],
    combat: [],
  };
});

export const SETBACKS: readonly SetbackDef[] = [
  {
    id: 'qi_deviation',
    name: 'Qi Deviation',
    hanzi: '走火入魔',
    description: 'Qi running against its channels. Each stage worse; the fourth cripples.',
    max: 4,
    fatalAt: 4,
    stages: [
      {
        atLeast: 1,
        label: 'Restless Qi',
        modifiers: [{ target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.9 }],
        combat: [{ kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.04 }],
      },
      {
        atLeast: 2,
        label: 'Inverted Flow',
        modifiers: [
          { target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.8 },
          { target: { kind: 'minigame', minigame: 'qi_gathering', param: 'timing_window' }, op: 'mul', value: 0.85 },
        ],
        combat: [
          { kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.08 },
          { kind: 'technique_power_mult', mult: 0.9 },
        ],
      },
      {
        atLeast: 3,
        label: 'Burning Meridians',
        modifiers: [{ target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.7 }],
        combat: [
          { kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.15 },
          { kind: 'technique_power_mult', mult: 0.85 },
        ],
      },
    ],
    cures: [
      { kind: 'rest', amount: 1, consecutive: 2 },
      { kind: 'item', item: 'item.pill_heart_protecting', amount: 1 },
      { kind: 'treatment', npc: 'npc.physician_su', amount: 1, cost: [{ kind: 'spirit_stones', delta: -20 }] },
      { kind: 'treatment', npc: 'npc.elder_wen', amount: 2, cost: [{ kind: 'favor', npc: 'npc.elder_wen', delta: -1 }] },
      { kind: 'treatment', npc: 'npc.elder_wen', amount: 2, cost: [{ kind: 'merit', delta: -40, reason: 'Elder Wen’s counsel' }] },
    ],
  },
  {
    id: 'meridian_damage',
    name: 'Meridian Damage',
    hanzi: '经脉受损',
    description: 'Each channel runs open → strained → blocked → fractured. Fractured limbs lock counters.',
    max: MERIDIANS.length,
    fatalAt: null,
    stages: MERIDIAN_STAGES,
    cures: [
      { kind: 'item', item: 'item.pill_meridian_mending', amount: 1 },
      { kind: 'treatment', npc: 'npc.physician_su', amount: 1, cost: [{ kind: 'spirit_stones', delta: -30 }] },
    ],
  },
  {
    id: 'pill_toxicity',
    name: 'Pill Toxicity',
    hanzi: '丹毒',
    description: 'Residue of every pill swallowed. Caps Qi and slows cultivation; at 100, Toxic Collapse.',
    max: TOXICITY_MAX,
    fatalAt: null,
    stages: [
      {
        atLeast: 60,
        label: 'Ringing Ears',
        modifiers: [{ target: { kind: 'minigame', minigame: 'pill_refining', param: 'heat_stability' }, op: 'mul', value: 0.85 }],
        combat: [],
      },
      {
        atLeast: 90,
        label: 'Saturated',
        modifiers: [{ target: { kind: 'minigame', minigame: 'pill_refining', param: 'heat_stability' }, op: 'mul', value: 0.7 }],
        // Beyond the (1 − tox/200) cap: saturated channels choke a further tenth in battle (docs/05 §6).
        combat: [{ kind: 'max_qi_mult', mult: 0.9 }],
      },
    ],
    cures: [
      { kind: 'natural_decay', perDay: 5 },
      { kind: 'item', item: 'item.pill_detoxifying', amount: 30 },
      { kind: 'treatment', npc: 'npc.physician_su', amount: 25, cost: [{ kind: 'spirit_stones', delta: -15 }] },
    ],
  },
  {
    id: 'impure_foundation',
    name: 'Impure Foundation',
    hanzi: '根基不稳',
    description: 'Shortcuts leave cracks. Below 60 purity breakthroughs are harder; the Examiner reads it on Day 30.',
    max: 100,
    fatalAt: null,
    stages: [
      { atLeast: 41, label: 'Cracked Foundation', modifiers: [], combat: [] },
      { atLeast: 71, label: 'Crumbling Foundation', modifiers: [], combat: [] },
    ],
    cures: [],
  },
  {
    id: 'heart_demon',
    name: 'Heart Demon',
    hanzi: '心魔',
    description: 'Guilt and doubt given a voice. From three stacks it lies to you in battle.',
    max: HEART_DEMON_MAX,
    fatalAt: null,
    stages: [
      { atLeast: 1, label: 'Whispers', modifiers: [], combat: [] },
      {
        atLeast: 2,
        label: 'Doubt',
        modifiers: [{ target: { kind: 'minigame', minigame: 'scripture_study', param: 'hint_count' }, op: 'add', value: -1 }],
        combat: [],
      },
      { atLeast: 3, label: 'Phantoms', modifiers: [], combat: [{ kind: 'phantom_intents', perBattle: 1 }] },
      { atLeast: 4, label: 'Legion', modifiers: [], combat: [{ kind: 'phantom_intents', perBattle: 2 }] },
      { atLeast: 5, label: 'Tribulation', modifiers: [], combat: [{ kind: 'phantom_intents', perBattle: 3 }] },
    ],
    cures: [
      { kind: 'treatment', npc: 'npc.elder_wen', amount: 1, cost: [{ kind: 'favor', npc: 'npc.elder_wen', delta: -1 }] },
      { kind: 'meditation', check: 50, amount: 1 },
    ],
  },
  {
    id: 'injury',
    name: 'Injury',
    hanzi: '伤',
    description: 'Flesh and bone. −10% max HP per level; past the third, you are crippled.',
    max: INJURY_MAX + 1,
    fatalAt: INJURY_MAX + 1,
    stages: [
      { atLeast: 1, label: 'Bruised', modifiers: [], combat: [] },
      { atLeast: 2, label: 'Torn', modifiers: [], combat: [] },
      { atLeast: 3, label: 'Broken', modifiers: [], combat: [] },
    ],
    cures: [
      { kind: 'rest', amount: 1, whileAtMost: 1 },
      { kind: 'item', item: 'item.pill_bone_knitting', amount: 1 },
      { kind: 'treatment', npc: 'npc.physician_su', amount: 1, cost: [{ kind: 'spirit_stones', delta: -10 }] },
    ],
  },
];

/** ≥ 2 fractured leg meridians lock the evade counter; ≥ 2 arm ones the guard counter (docs/04 §6.2). */
export const MERIDIAN_RULES: readonly MeridianRuleDef[] = [
  { group: 'leg', fracturedAtLeast: 2, combat: [{ kind: 'downgrade_counter', stance: 'evade' }] },
  {
    group: 'arm',
    fracturedAtLeast: 2,
    combat: [
      { kind: 'downgrade_counter', stance: 'guard' },
      { kind: 'technique_power_mult', mult: 0.9 },
    ],
  },
];
