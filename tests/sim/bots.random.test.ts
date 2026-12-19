/**
 * M1 gate (docs/08): the random bot completes 1,000 seeds with zero
 * InvariantErrors and zero uncaught exceptions. Since M3 it also fuzzes
 * battles, so lethal fights add the 'killed' ending; since M6 it walks up to
 * folk and answers anything, disabled choices included.
 */
import { describe, expect, it } from 'vitest';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('random bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('random');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(119);
    // Fuzzing reaches the endings, and lethal battles (M3) kill.
    for (const kind of ['abandoned', 'crippled', 'killed', 'missed_cutoff']) expect(ends[kind as never] ?? 0, kind).toBeGreaterThan(0);
    expect(summaries.reduce((n, s) => n + s.answers, 0)).toBeGreaterThan(FLEET_SEEDS);
    // Free actions never advance the slot, so the fuzzer spends many commands per slot.
    expect(summaries.reduce((n, s) => n + s.deniedAttempts, 0)).toBeGreaterThan(FLEET_SEEDS * 10);
  });
});
