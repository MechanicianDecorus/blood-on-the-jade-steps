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

  it('the real tables are empty at version 1', () => {
    expect(Object.keys(RUN_MIGRATIONS)).toEqual([]);
    expect(Object.keys(META_MIGRATIONS)).toEqual([]);
  });

  it('deserializeRun migrates before it validates', () => {
    const run = newRun();
    const v0ish = { ...JSON.parse(serializeRun(run)), schemaVersion: 1 };
    // A fake table at the real version: a no-op that proves the hook is wired.
    const loaded = deserializeRun(JSON.stringify(v0ish), {});
    expect(loaded).toMatchObject({ ok: true, migratedFrom: null });
  });
});
