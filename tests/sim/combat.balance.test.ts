/**
 * M3 gate (docs/08): the 1,000-seed combat balance harness. Reading telegraphs
 * must matter: a perfect-read policy (tools/lib/battleBots.ts `reader`, which
 * sees only the perceived battle) beats a uniform-random policy by at least
 * 50 percentage points in the outer-court spar, the foothill ambush and the
 * Assessment-tier duel, with zero battle invariant errors.
 */
import { describe, expect, it } from 'vitest';
import type { EncounterId } from '../../src/core/schema';
import { buildContentDB } from '../../src/data';
import { randomPolicy, reader } from '../../tools/lib/battleBots';
import { winRate, type DiscipleSpec } from '../../tools/lib/battleSim';

const SEEDS = Array.from({ length: 1000 }, (_, i) => `balance-${String(i).padStart(4, '0')}`);
const MIN_GAP = 0.5;

const BANDS: readonly { readonly name: string; readonly encounter: EncounterId; readonly spec: DiscipleSpec }[] = [
  // Week one: a fresh Layer 1 disciple against Zhao at Layer 2 in the stone ring.
  { name: 'outer-court spar', encounter: 'enc.spar_zhao', spec: { layer: 1, mastery: 0, rivalLayer: 2 } },
  // The first expedition: two bandits on the foothill road.
  { name: 'foothill ambush', encounter: 'enc.foothill_ambush', spec: { layer: 2, mastery: 0 } },
  // Assessment tier: Layer 4 with the Riposte against Zhao at Layer 5.
  { name: 'Assessment-tier duel', encounter: 'enc.duel_zhao', spec: { layer: 4, mastery: 40, rivalLayer: 5 } },
];

describe('combat balance (1,000 seeds per band)', () => {
  const content = buildContentDB();
  for (const band of BANDS) {
    it(`${band.name}: perfect read beats random by ≥ ${MIN_GAP * 100}pp`, { timeout: 120_000 }, () => {
      const read = winRate(content, band.encounter, band.spec, reader, SEEDS);
      const rand = winRate(content, band.encounter, band.spec, randomPolicy, SEEDS);
      expect(read.errors).toEqual([]);
      expect(rand.errors).toEqual([]);
      expect(read.runs).toBe(SEEDS.length);
      expect(read.rate - rand.rate).toBeGreaterThanOrEqual(MIN_GAP);
      // Reading wins most fights; flailing loses most of them.
      expect(read.rate).toBeGreaterThanOrEqual(0.8);
      expect(rand.rate).toBeLessThanOrEqual(0.45);
    });
  }
});
