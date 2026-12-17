/**
 * @module data/minigames
 * Minigame definitions beyond the Qi Gathering sample. M1 auto-resolves every
 * session (docs/08 M1), so only grades and tier selection are read; the M4
 * puzzle sims consume the params. Spec: docs/04 §3 + §5.1.
 */
import type { AnyMinigameDef } from '../core/schema/index.ts';
import { SAMPLE_MINIGAMES } from './samples.ts';

export const M1_MINIGAMES: readonly AnyMinigameDef[] = [
  {
    id: 'meridian_circulation',
    name: 'Meridian Circulation — The Small Heavenly Circuit',
    hanzi: '周天',
    family: 'puzzle',
    activity: 'cultivate',
    grades: { C: 0.5, B: 0.7, A: 0.85, S: 0.95 },
    tiers: [
      { tier: 1, params: { nodes: 10, blockages: 1, moveLimit: 14, fragileEdges: 1, edgeCapacity: 2 } },
      { tier: 3, params: { nodes: 16, blockages: 3, moveLimit: 22, fragileEdges: 3, edgeCapacity: 1 } },
      { tier: 5, params: { nodes: 22, blockages: 5, moveLimit: 28, fragileEdges: 5, edgeCapacity: 1 } },
    ],
    autoResolve: { requiresBest: 'B', yields: 'C' },
    description: 'Route Qi from the dantian through every blockage and home again before the circuit cools.',
  },
];

export const MINIGAMES: readonly AnyMinigameDef[] = [...SAMPLE_MINIGAMES, ...M1_MINIGAMES];
