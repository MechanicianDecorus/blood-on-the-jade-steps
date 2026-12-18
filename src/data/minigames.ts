/**
 * @module data/minigames
 * The five daily minigames with parameters for tiers 1–5 (docs/04 §3–§5). The
 * pure sims in src/core/minigames/ read them after tier selection and
 * `minigame` modifiers; grades are the MVP thresholds (docs/04 §3.2) and every
 * game offers the Practiced Routine (best B at the tier → auto-resolve at C).
 */
import type { AnyMinigameDef, GradeThresholds } from '../core/schema/index.ts';

const GRADES: GradeThresholds = { C: 0.5, B: 0.7, A: 0.85, S: 0.95 };
const PRACTICED = { requiresBest: 'B', yields: 'C' } as const;

export const MINIGAMES: readonly AnyMinigameDef[] = [
  {
    id: 'qi_gathering',
    name: 'Qi Gathering — Respiration',
    hanzi: '吐纳',
    family: 'timing',
    activity: 'cultivate',
    grades: GRADES,
    tiers: [
      { tier: 1, params: { durationTicks: 2400, pulsePeriodTicks: [180, 220], pulseJitter: 0.05, harmonyBand: 14, greedThreshold: 0.8, backlashLimit: 100 } },
      { tier: 2, params: { durationTicks: 2550, pulsePeriodTicks: [160, 210], pulseJitter: 0.08, harmonyBand: 12, greedThreshold: 0.78, backlashLimit: 95 } },
      { tier: 3, params: { durationTicks: 2700, pulsePeriodTicks: [140, 200], pulseJitter: 0.12, harmonyBand: 10, greedThreshold: 0.75, backlashLimit: 90 } },
      { tier: 4, params: { durationTicks: 2850, pulsePeriodTicks: [120, 190], pulseJitter: 0.16, harmonyBand: 8, greedThreshold: 0.72, backlashLimit: 85 } },
      { tier: 5, params: { durationTicks: 3000, pulsePeriodTicks: [100, 180], pulseJitter: 0.2, harmonyBand: 7, greedThreshold: 0.7, backlashLimit: 80 } },
    ],
    autoResolve: PRACTICED,
    description: 'Match your breath to the spirit vein’s pulse. Greedy Deep Draws double the gain and feed backlash.',
  },
  {
    id: 'body_tempering',
    name: 'Body Tempering — Martial Forms',
    hanzi: '锻体',
    family: 'timing',
    activity: 'sect_chore',
    grades: GRADES,
    tiers: [
      { tier: 1, params: { beats: 24, bpm: 80, perfectWindowTicks: 4, goodWindowTicks: 9, holdShare: 0.2, tensionDriftPerTick: 0.5, tensionLimit: 24 } },
      { tier: 2, params: { beats: 28, bpm: 90, perfectWindowTicks: 4, goodWindowTicks: 8, holdShare: 0.26, tensionDriftPerTick: 0.6, tensionLimit: 23 } },
      { tier: 3, params: { beats: 32, bpm: 100, perfectWindowTicks: 3, goodWindowTicks: 7, holdShare: 0.32, tensionDriftPerTick: 0.7, tensionLimit: 22 } },
      { tier: 4, params: { beats: 40, bpm: 110, perfectWindowTicks: 3, goodWindowTicks: 7, holdShare: 0.38, tensionDriftPerTick: 0.8, tensionLimit: 21 } },
      { tier: 5, params: { beats: 48, bpm: 120, perfectWindowTicks: 2, goodWindowTicks: 6, holdShare: 0.45, tensionDriftPerTick: 0.9, tensionLimit: 20 } },
    ],
    autoResolve: PRACTICED,
    description: 'Strike on the beat; hold the stance and keep the tension needle steady, or tear muscle.',
  },
  {
    id: 'pill_refining',
    name: 'Pill Refining — The Cauldron',
    hanzi: '炼丹',
    family: 'timing',
    activity: 'refine_pill',
    grades: GRADES,
    tiers: [
      { tier: 1, params: { heatDriftPerTick: 1.2, bellowsHeat: 45, blowoutHeat: 900, dropWindowTicks: 120, drossPerOffBandTick: 1 } },
      { tier: 2, params: { heatDriftPerTick: 1.4, bellowsHeat: 45, blowoutHeat: 880, dropWindowTicks: 100, drossPerOffBandTick: 1 } },
      { tier: 3, params: { heatDriftPerTick: 1.6, bellowsHeat: 50, blowoutHeat: 860, dropWindowTicks: 80, drossPerOffBandTick: 1.2 } },
      { tier: 4, params: { heatDriftPerTick: 1.8, bellowsHeat: 50, blowoutHeat: 840, dropWindowTicks: 65, drossPerOffBandTick: 1.4 } },
      { tier: 5, params: { heatDriftPerTick: 2, bellowsHeat: 55, blowoutHeat: 820, dropWindowTicks: 50, drossPerOffBandTick: 1.5 } },
    ],
    autoResolve: PRACTICED,
    description: 'Ride the heat curve with the bellows and drop each herb while the fire sits in its band.',
  },
  {
    id: 'meridian_circulation',
    name: 'Meridian Circulation — The Small Heavenly Circuit',
    hanzi: '周天',
    family: 'puzzle',
    activity: 'cultivate',
    grades: GRADES,
    tiers: [
      { tier: 1, params: { nodes: 10, blockages: 1, moveLimit: 14, fragileEdges: 1, edgeCapacity: 2 } },
      { tier: 2, params: { nodes: 13, blockages: 2, moveLimit: 18, fragileEdges: 2, edgeCapacity: 2 } },
      { tier: 3, params: { nodes: 16, blockages: 3, moveLimit: 22, fragileEdges: 3, edgeCapacity: 1 } },
      { tier: 4, params: { nodes: 19, blockages: 4, moveLimit: 25, fragileEdges: 4, edgeCapacity: 1 } },
      { tier: 5, params: { nodes: 22, blockages: 5, moveLimit: 28, fragileEdges: 5, edgeCapacity: 1 } },
    ],
    autoResolve: PRACTICED,
    description: 'Route Qi from the dantian through every blockage and home again before the circuit cools.',
  },
  {
    id: 'scripture_study',
    name: 'Dao Comprehension — Scripture Study',
    hanzi: '悟道',
    family: 'puzzle',
    activity: 'study_scripture',
    grades: GRADES,
    tiers: [
      { tier: 1, params: { mistakesAllowed: 4, hints: 3, givensDelta: 1 } },
      { tier: 2, params: { mistakesAllowed: 3, hints: 3, givensDelta: 0 } },
      { tier: 3, params: { mistakesAllowed: 3, hints: 2, givensDelta: 0 } },
      { tier: 4, params: { mistakesAllowed: 2, hints: 2, givensDelta: -1 } },
      { tier: 5, params: { mistakesAllowed: 2, hints: 1, givensDelta: -2 } },
    ],
    autoResolve: PRACTICED,
    description: 'Deduce the manual’s glyph lattice from its verses. Doctored copies hide a false line.',
  },
];
