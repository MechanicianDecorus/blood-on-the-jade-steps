/**
 * M1 gate (docs/08): the greedy bot completes 1,000 seeds with zero
 * InvariantErrors and zero uncaught exceptions.
 */
import { describe, expect, it } from 'vitest';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('greedy bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('greedy');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(116);
    // Greed pays, and sometimes kills: both ends must occur.
    expect(ends.promoted ?? 0).toBeGreaterThan(0);
    expect(ends.crippled ?? 0).toBeGreaterThan(0);
  });
});
