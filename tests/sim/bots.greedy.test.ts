/**
 * M1 gate (docs/08), grown into the M6 sweep: the greedy bot completes 1,000
 * seeds with zero InvariantErrors and zero uncaught exceptions. It buys ledger
 * lines from the Steward, goes out at night, and faces the Dawn audit for it.
 */
import { describe, expect, it } from 'vitest';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('greedy bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('greedy');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(119);
    // Greed pays, and sometimes kills: both ends must occur; so does the audit's expulsion (M6).
    expect(ends.promoted ?? 0).toBeGreaterThan(0);
    expect(ends.crippled ?? 0).toBeGreaterThan(0);
    expect(ends.expelled ?? 0).toBeGreaterThan(0);
    expect(summaries.reduce((n, s) => n + s.answers, 0)).toBeGreaterThan(FLEET_SEEDS * 3);
    expect(summaries.filter((s) => s.summitDuels > 0).length).toBeGreaterThan(FLEET_SEEDS * 0.25);
  });
});
