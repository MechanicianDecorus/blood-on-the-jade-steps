/**
 * @module data/assessment
 * The Day 30 Inner Sect Assessment's numbers (docs/06 §7): three seats, Layer
 * IV to stand, ninety-nine steps, the score weights, the Dawn audit, the final
 * hold's bonus, the endorsement bar and the eight-seed bracket on the summit.
 */
import type { AssessmentConfig } from '../core/schema/index.ts';

export const ASSESSMENT: AssessmentConfig = {
  seats: 3,
  minLayer: 4,
  steps: 99,
  weights: { merit: 1, step: 3, duelWin: 150, layer: 40, endorsement: 100 },
  auditBaseChance: 0.35,
  audit: { ledgerBuyerBonus: 0.1, whistleblowerBonus: 0.2, perFavorOwed: 0.15, minChance: 0.05, rivalEntry: 30, expelAt: 100 },
  holdBonus: { S: 15, A: 10, B: 5, C: 0, F: -10 },
  endorsementStanding: 60,
  bracketSize: 8,
  arena: 'arena.jade_summit',
  foundation: { penaltyBelow: 50, penalty: -100, bonusAtLeast: 90, bonus: 50 },
};
