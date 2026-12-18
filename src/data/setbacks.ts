/**
 * @module data/setbacks
 * The six setbacks (docs/04 §6). Qi Deviation is the sample in samples.ts; the
 * other five are authored here so the M1 effects pipeline has a complete
 * registry. M4 (`core/setbacks/*`) tunes stages and adds item cures.
 *
 * "Value" per setback (core/rules/afflictions.ts → afflictionValue):
 *   qi_deviation, heart_demon, injury → the stored counter
 *   pill_toxicity      → toxicity 0..100
 *   impure_foundation  → 100 − foundationPurity
 *   meridian_damage    → meridians that are blocked or fractured
 * Only the highest stage whose `atLeast` the value reaches is active.
 */
import { HEART_DEMON_MAX, INJURY_MAX, TOXICITY_MAX } from '../core/constants.ts';
import type { SetbackDef, SetbackStageDef } from '../core/schema/index.ts';
import { MERIDIANS } from '../core/schema/index.ts';
import { SAMPLE_SETBACKS } from './samples.ts';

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

export const M1_SETBACKS: readonly SetbackDef[] = [
  {
    id: 'meridian_damage',
    name: 'Meridian Damage',
    hanzi: '经脉受损',
    description: 'Each channel runs open → strained → blocked → fractured. Fractured limbs lock counters.',
    max: MERIDIANS.length,
    fatalAt: null,
    stages: MERIDIAN_STAGES,
    cures: [
      {
        kind: 'treatment',
        npc: 'npc.physician_su',
        amount: 1,
        cost: [{ kind: 'spirit_stones', delta: -30 }],
      },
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
      {
        kind: 'treatment',
        npc: 'npc.physician_su',
        amount: 25,
        cost: [{ kind: 'spirit_stones', delta: -15 }],
      },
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
      {
        kind: 'treatment',
        npc: 'npc.elder_wen',
        amount: 1,
        cost: [{ kind: 'favor', npc: 'npc.elder_wen', delta: -1 }],
      },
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
      { kind: 'rest', amount: 1 },
      {
        kind: 'treatment',
        npc: 'npc.physician_su',
        amount: 1,
        cost: [{ kind: 'spirit_stones', delta: -10 }],
      },
    ],
  },
];

export const SETBACKS: readonly SetbackDef[] = [...SAMPLE_SETBACKS, ...M1_SETBACKS];
