/**
 * M1 gate (docs/08): the random bot completes 1,000 seeds with zero
 * InvariantErrors and zero uncaught exceptions. Since M3 it also fuzzes
 * battles, so lethal fights add the 'killed' ending.
 */
import { describe, expect, it } from 'vitest';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('random bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('random');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(116);
    // Fuzzing reaches every M1 ending, and lethal battles (M3) kill.
    expect(Object.keys(ends).sort()).toEqual(['abandoned', 'crippled', 'killed', 'missed_cutoff', 'promoted']);
    // Free actions never advance the slot, so the fuzzer spends many commands per slot.
    expect(summaries.reduce((n, s) => n + s.deniedAttempts, 0)).toBeGreaterThan(FLEET_SEEDS * 10);
  });
});
