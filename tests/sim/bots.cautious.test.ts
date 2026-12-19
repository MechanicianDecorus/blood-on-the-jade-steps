/**
 * M1 gate (docs/08), grown into the M6 sweep: the cautious bot completes 1,000
 * seeds with zero InvariantErrors and zero uncaught exceptions, from creation
 * (four origins, every base root, trait sets and spreads) through 116 slots
 * with conversations and quests to the whole Day 30 Assessment, real summit
 * duels included. Since M4 it plays real minigame sessions (perfect play,
 * then the Practiced Routine) and the cultivation pacing is pinned to the M1 band.
 */
import { describe, expect, it } from 'vitest';
import { buildContentDB } from '../../src/data';
import { FLEET_SEEDS, FLEET_TIMEOUT_MS, runFleet } from './fleet';

describe('cautious bot fleet', () => {
  it(`completes ${FLEET_SEEDS} seeds cleanly, creation → 116 slots → the Assessment`, { timeout: FLEET_TIMEOUT_MS }, () => {
    const { errors, ends, summaries } = runFleet('cautious');
    expect(errors).toEqual([]);
    expect(summaries).toHaveLength(FLEET_SEEDS);
    for (const s of summaries) expect(s.slot).toBeLessThanOrEqual(119);
    // The careful month reaches the verdict, and a seat more often than not (docs/06 §7).
    expect(summaries.filter((s) => s.rank !== null).length).toBeGreaterThan(FLEET_SEEDS * 0.98);
    expect(ends.promoted ?? 0).toBeGreaterThan(FLEET_SEEDS * 0.6);
    for (const s of summaries.filter((x) => x.endKind === 'promoted')) {
      expect(s.layer).toBeGreaterThanOrEqual(4);
      expect(s.rank).toBeLessThanOrEqual(3);
    }
    // Pacing with real minigames (M4): a diligent month of mostly practiced routines lands in upper
    // Qi Condensation, as at M1 (docs/02 §4; the rival bands of M5 tune the competitive line).
    const layers = summaries.map((s) => s.layer).sort((a, b) => a - b);
    const median = layers[Math.floor(layers.length / 2)] ?? 0;
    expect(median).toBeGreaterThanOrEqual(6);
    expect(median).toBeLessThanOrEqual(9);
    // The cRPG layer is exercised (M6): conversations, quests to both ends, real summit duels.
    expect(summaries.reduce((n, s) => n + s.talks, 0)).toBeGreaterThan(FLEET_SEEDS * 5);
    expect(summaries.reduce((n, s) => n + s.answers, 0)).toBeGreaterThan(FLEET_SEEDS * 5);
    expect(summaries.filter((s) => s.summitDuels > 0).length).toBeGreaterThan(FLEET_SEEDS * 0.9);
    expect(summaries.reduce((n, s) => n + s.summitWins, 0)).toBeGreaterThan(FLEET_SEEDS);
    const statuses = new Map<string, Set<string>>();
    for (const s of summaries) for (const [q, st] of Object.entries(s.quests)) statuses.set(q, (statuses.get(q) ?? new Set()).add(st));
    expect([...statuses.keys()].sort()).toEqual(buildContentDB().quests.all.map((q) => q.id).sort());
    const all = new Set([...statuses.values()].flatMap((s) => [...s]));
    expect(all.has('success') && all.has('failure')).toBe(true);
  });
});
