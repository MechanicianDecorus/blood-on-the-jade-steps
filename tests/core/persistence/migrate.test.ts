/**
 * Migrations (docs/01 §5): MIGRATIONS[v] lifts v → v+1; chains run in order;
 * newer saves are refused; gaps and bad steps are reported.
 */
import { describe, expect, it } from 'vitest';
import { META_MIGRATIONS, RUN_MIGRATIONS, migrate, type MigrationTable } from '../../../src/core/persistence/migrate';
import { deserializeRun, serializeRun } from '../../../src/core/persistence/serialize';
import { newRun } from '../../helpers/run';

/** A pretend history: v1 had `gold`, v2 renamed it `stones`, v3 added `tags`. */
const FAKE: MigrationTable = {
  1: ({ gold, ...rest }) => ({ ...rest, stones: gold, schemaVersion: 2 }),
  2: (old) => ({ ...old, tags: [], schemaVersion: 3 }),
};

describe('migrate', () => {
  it('chains every step up to the current version', () => {
    expect(migrate({ schemaVersion: 1, gold: 5 }, 3, FAKE)).toEqual({
      ok: true,
      from: 1,
      value: { schemaVersion: 3, stones: 5, tags: [] },
    });
    expect(migrate({ schemaVersion: 2, stones: 1 }, 3, FAKE)).toMatchObject({ ok: true, from: 2, value: { tags: [] } });
  });

  it('leaves a current save alone', () => {
    const v3 = { schemaVersion: 3, stones: 1, tags: ['x'] };
    expect(migrate(v3, 3, FAKE)).toEqual({ ok: true, from: 3, value: v3 });
  });

  it('refuses a save from a newer build', () => {
    expect(migrate({ schemaVersion: 4 }, 3, FAKE)).toMatchObject({ ok: false, reason: 'future' });
  });

  it('reports gaps, bad steps and bad versions', () => {
    expect(migrate({ schemaVersion: 1 }, 3, { 2: FAKE[2]! })).toMatchObject({ ok: false, errors: ['no migration from version 1'] });
    expect(migrate({ schemaVersion: 1 }, 2, { 1: (o) => o })).toMatchObject({ ok: false, errors: ['migration 1 produced version 1'] });
    for (const bad of [null, [], { schemaVersion: 0 }, { schemaVersion: 1.5 }, { schemaVersion: '1' }])
      expect(migrate(bad, 3, FAKE)).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('the real run table lifts 1 → 2 (M4) → 3 (M5) → 4 (M6) → 5 (M7); the meta table is still empty', () => {
    expect(Object.keys(RUN_MIGRATIONS)).toEqual(['1', '2', '3', '4']);
    expect(Object.keys(META_MIGRATIONS)).toEqual([]);
  });

  it('a version-1 save (no stats.practiced, an old tempering context) loads as the current version', () => {
    const run = newRun();
    const v1 = JSON.parse(serializeRun(run)) as Record<string, unknown> & { stats: Record<string, unknown> };
    delete v1.stats.practiced;
    delete v1.stats.sparsWon;
    delete v1.deeds;
    delete v1.dialogue;
    delete v1.assessment;
    v1.schemaVersion = 1;
    v1.pending = { kind: 'minigame', activity: 'cultivate', minigame: 'body_tempering', tier: 1, seed: [1, 2, 3, 4], context: { kind: 'body_tempering' } };
    const loaded = deserializeRun(JSON.stringify(v1));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 1 });
    if (!loaded.ok) return;
    expect(loaded.value.schemaVersion).toBe(5);
    expect(Object.values(loaded.value.stats.practiced)).toEqual([0, 0, 0, 0, 0]);
    expect(loaded.value.pending).toMatchObject({ context: { kind: 'body_tempering', chore: null } });
  });

  it('a version-2 save (no rival counters, old traces and appraisals) loads as the current version', () => {
    const run = newRun();
    const v2 = JSON.parse(serializeRun(run)) as Record<string, any>;
    v2.schemaVersion = 2;
    delete v2.deeds;
    delete v2.stats.sparsWon;
    delete v2.dialogue;
    delete v2.assessment;
    for (const r of Object.values(v2.rivals) as Record<string, unknown>[])
      for (const k of ['exposures', 'sabotages', 'paranoia', 'stones', 'idle', 'pill']) delete r[k];
    for (const k of ['present', 'sabotage', 'bribes', 'stakeout', 'looked']) delete v2.world[k];
    v2.world.traces = [
      { id: 'tr.1', slot: 3, actor: 'npc.zhao_tiehan', method: 'false_rumor', target: 'player', zone: 'zone.outer_courtyard', check: { domain: 'social', concealment: 40 }, discovered: false },
    ];
    v2.inventory.items = [
      { id: 'ii.1', def: 'item.wpn_iron_sabre', qty: 1, flaws: [], provenance: { source: 'starting', slot: 0 }, appraisals: [{ by: 'self', slot: 0, outcome: 'revealed', verdict: 'genuine', revealed: [] }], bound: false },
    ];
    v2.pending = { kind: 'expedition', expedition: 'exp.misty_foothills', nodes: ['herbs'], cursor: 0 };
    const loaded = deserializeRun(JSON.stringify(v2));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 2 });
    if (!loaded.ok) return;
    const v3 = loaded.value;
    expect(v3.schemaVersion).toBe(5);
    expect(Object.values(v3.rivals)[0]).toMatchObject({ exposures: 0, sabotages: 0, paranoia: 0, stones: 0, idle: 0, pill: false });
    expect(v3.world).toMatchObject({ present: [], sabotage: [], bribes: [], stakeout: null, looked: {} });
    expect(v3.world.traces[0]).toMatchObject({ suspected: false, lookedAt: null, spent: false });
    expect(v3.inventory.items[0]?.appraisals[0]?.suspected).toEqual([]);
    expect(v3.pending).toMatchObject({ kind: 'expedition', ambush: null });
  });

  it('a version-3 save (no dialogue, no Assessment, old verdict entries) loads as the current version', () => {
    const v3 = JSON.parse(serializeRun(newRun())) as Record<string, any>;
    v3.schemaVersion = 3;
    delete v3.deeds;
    delete v3.stats.sparsWon;
    delete v3.dialogue;
    delete v3.assessment;
    v3.ended = {
      kind: 'missed_cutoff',
      slot: 116,
      cause: 'Net merit 120 is below 400',
      assessment: {
        entries: [{ candidate: 'player', merit: 120, steps: 0, duelWins: 0, layer: 5, endorsements: 0, foundationAdjust: 0, disqualified: false, score: 120 }],
        promoted: [],
        playerRank: 1,
      },
    };
    const loaded = deserializeRun(JSON.stringify(v3));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 3 });
    if (!loaded.ok) return;
    expect(loaded.value).toMatchObject({ schemaVersion: 5, dialogue: null, assessment: null });
    expect(loaded.value.ended?.assessment?.entries[0]).toMatchObject({ candidate: 'player', eligible: true, score: 120 });
  });

  it('a version-4 save (no deeds, no sparsWon) loads as version 5 with none of either', () => {
    const v4 = JSON.parse(serializeRun(newRun())) as Record<string, any>;
    v4.schemaVersion = 4;
    delete v4.deeds;
    delete v4.stats.sparsWon;
    const loaded = deserializeRun(JSON.stringify(v4));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: 4 });
    if (!loaded.ok) return;
    expect(loaded.value).toMatchObject({ schemaVersion: 5, deeds: [] });
    expect(loaded.value.stats.sparsWon).toBe(0);
  });

  it('deserializeRun leaves a current save unmigrated', () => {
    const loaded = deserializeRun(serializeRun(newRun()));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: null });
  });
});
