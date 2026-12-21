/**
 * @module data/traits
 * The twelve creation traits (docs/06 §2.5, `TRAIT_POINTS = 3`). Positive
 * traits cost points; flaws refund them. `exclusiveWith` pairs are refused at
 * creation. Ledger Eye's bonus is flaw-specific, so it is knowledge
 * (`know.ledger_columns`). Light Sleeper and Tone-Deaf work by rule, not modifier:
 * core/world/social.ts (dorm eavesdrops at Night) and the perceived dialogue
 * (odds hidden on social checks).
 */
import type { TraitDef } from '../core/schema/index.ts';

export const TRAITS: readonly TraitDef[] = [
  {
    id: 'trait.keen_nose',
    name: 'Keen Nose',
    description: '+15 to alchemical scrutiny.',
    cost: 2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'alchemical' }, op: 'add', value: 15 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.iron_stomach',
    name: 'Iron Stomach',
    description: 'Pill toxicity accrues 30% slower.',
    cost: 2,
    modifiers: [{ target: { kind: 'setback_gain', setback: 'pill_toxicity' }, op: 'mul', value: 0.7 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.steady_hands',
    name: 'Steady Hands',
    description: 'The cauldron forgives you: Pill Refining heat stability ×1.2.',
    cost: 2,
    modifiers: [{ target: { kind: 'minigame', minigame: 'pill_refining', param: 'heat_stability' }, op: 'mul', value: 1.2 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.light_sleeper',
    name: 'Light Sleeper',
    description: 'Night eavesdrops in the dormitories succeed on a near miss. You hear more than you would like.',
    cost: 1,
    modifiers: [],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.silver_tongue',
    name: 'Silver Tongue',
    description: '+10 to social skill checks in conversation.',
    cost: 2,
    modifiers: [{ target: { kind: 'skill_check', skill: 'social_perception' }, op: 'add', value: 10 }],
    exclusiveWith: ['trait.tone_deaf'],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.deep_lungs',
    name: 'Deep Lungs',
    description: 'Qi Gathering tolerates greed a little longer (+5%).',
    cost: 2,
    modifiers: [{ target: { kind: 'minigame', minigame: 'qi_gathering', param: 'greed_tolerance' }, op: 'add', value: 0.05 }],
    exclusiveWith: ['trait.greedy_breath'],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.ledger_eye',
    name: 'Ledger Eye',
    description: '+20 to social scrutiny against falsified entries and forged seals. A past life spent counting.',
    cost: 1,
    modifiers: [],
    knowledge: ['know.ledger_columns'],
    exclusiveWith: ['trait.gullible'],
    unlock: { kind: 'echo', echo: 'echo.ledger_sight' },
  },
  {
    id: 'trait.cold_eyes',
    name: 'Cold Eyes',
    description: '+10 to intimidation; −5 to social scrutiny. A past life that looked through people.',
    cost: 1,
    modifiers: [
      { target: { kind: 'intimidation' }, op: 'add', value: 10 },
      { target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: -5 },
    ],
    exclusiveWith: [],
    unlock: { kind: 'echo', echo: 'echo.cold_eyes' },
  },
  {
    id: 'trait.gullible',
    name: 'Gullible',
    description: '−15 to social scrutiny. Refunds 2 points.',
    cost: -2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: -15 }],
    exclusiveWith: ['trait.ledger_eye'],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.frail',
    name: 'Frail',
    description: 'Maximum HP ×0.9. Refunds 2 points.',
    cost: -2,
    modifiers: [{ target: { kind: 'derived', stat: 'max_hp' }, op: 'mul', value: 0.9 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.greedy_breath',
    name: 'Greedy Breath',
    description: 'Deep Draw backlash bites a quarter harder. Refunds 1 point.',
    cost: -1,
    modifiers: [{ target: { kind: 'minigame', minigame: 'qi_gathering', param: 'greed_tolerance' }, op: 'mul', value: 0.8 }],
    exclusiveWith: ['trait.deep_lungs'],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.indebted',
    name: 'Indebted',
    description: 'You start owing Lame Feng two favors. He collects. Refunds 2 points.',
    cost: -2,
    modifiers: [],
    exclusiveWith: [],
    startingFavors: [{ npc: 'npc.lame_feng', favors: -2 }],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.tone_deaf',
    name: 'Tone-Deaf to Lies',
    description: 'You never know your odds on a social check. Refunds 1 point.',
    cost: -1,
    modifiers: [],
    exclusiveWith: ['trait.silver_tongue'],
    unlock: { kind: 'base' },
  },
];
