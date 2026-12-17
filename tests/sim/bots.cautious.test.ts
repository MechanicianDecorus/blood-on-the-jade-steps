/**
 * M1 gate (docs/08): the cautious bot completes 1,000 seeds with zero
 * InvariantErrors and zero uncaught exceptions.
 */
import { describe, expect, it } from 'vitest';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('cautious bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('cautious');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(116);
    // The careful path through the month reaches the stub promotion: the loop is winnable.
    expect(ends.promoted ?? 0).toBeGreaterThan(FLEET_SEEDS * 0.9);
    for (const s of summaries.filter((x) => x.endKind === 'promoted')) {
      expect(s.layer).toBeGreaterThanOrEqual(4);
      expect(s.netMerit).toBeGreaterThanOrEqual(s.promotedCutoff);
    }
  });
});
