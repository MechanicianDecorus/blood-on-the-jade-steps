/**
 * @module data/stances
 * The four Combat Stances, the counter matrix and outcome multipliers
 * (docs/05 §4). Invariant (tested): each telegraphed intent class has exactly
 * one countering stance and exactly one exposed stance, and vice versa.
 */
import type { CounterMatrix, CounterOutcomeDef, StanceDef } from '../core/schema/index.ts';

export const STANCE_DEFS: readonly StanceDef[] = [
  {
    id: 'sword',
    name: 'Aggressive Strike',
    hanzi: '剑势',
    summary: 'Seize the initiative. Counters chants; crushed by heavy blows.',
    baseCounter: [{ kind: 'interrupt' }, { kind: 'damage', power: 30, element: 'none', scaling: 'attack' }],
    modifiers: [{ target: { kind: 'stance_power', stance: 'sword' }, op: 'mul', value: 1.15 }],
  },
  {
    id: 'guard',
    name: 'Iron Deflect',
    hanzi: '铁壁',
    summary: 'Brace and parry. Turns heavy blows into posture breaks; feints slip past.',
    baseCounter: [
      { kind: 'posture_damage', amount: 35 },
      { kind: 'damage', power: 20, element: 'none', scaling: 'attack' },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'defense' }, op: 'mul', value: 1.2 }],
  },
  {
    id: 'evade',
    name: 'Cloud Footwork',
    hanzi: '云步',
    summary: 'Read and slip. Dodges feints and sweeps into a counter-step; Qi strikes find you.',
    baseCounter: [
      { kind: 'damage', power: 25, element: 'none', scaling: 'attack' },
      { kind: 'hasten', ticks: 150 },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'speed' }, op: 'mul', value: 1.1 }],
  },
  {
    id: 'disrupt',
    name: 'Qi Disruption',
    hanzi: '截脉',
    summary: 'Sever and seal. Reflects Qi techniques; a completed chant floods your open channels.',
    baseCounter: [
      { kind: 'reflect_qi', ratio: 0.5 },
      { kind: 'apply_status', status: 'sealed', turns: 1, chance: 1 },
    ],
    modifiers: [{ target: { kind: 'derived', stat: 'qi_attack' }, op: 'mul', value: 1.1 }],
  },
];

/** Rows: incoming intent class. Columns: defender's stance when it lands. */
export const COUNTER_MATRIX: CounterMatrix = {
  heavy: { sword: 'exposed', guard: 'counter', evade: 'mitigate', disrupt: 'neutral' },
  feint: { sword: 'mitigate', guard: 'exposed', evade: 'counter', disrupt: 'neutral' },
  qi: { sword: 'neutral', guard: 'mitigate', evade: 'exposed', disrupt: 'counter' },
  chant: { sword: 'counter', guard: 'mitigate', evade: 'neutral', disrupt: 'exposed' },
  strike: { sword: 'neutral', guard: 'mitigate', evade: 'mitigate', disrupt: 'neutral' },
};

export const COUNTER_OUTCOME_DEFS: readonly CounterOutcomeDef[] = [
  { id: 'counter', label: 'Countered!', damageTakenMult: 0, postureTakenMult: 0, triggersCounterArt: true },
  { id: 'mitigate', label: 'Mitigated', damageTakenMult: 0.5, postureTakenMult: 0.5, triggersCounterArt: false },
  { id: 'neutral', label: '', damageTakenMult: 1, postureTakenMult: 1, triggersCounterArt: false },
  { id: 'exposed', label: 'Exposed!', damageTakenMult: 1.5, postureTakenMult: 2, triggersCounterArt: false },
];
