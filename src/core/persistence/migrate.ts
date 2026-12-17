/**
 * @module core/persistence/migrate
 * Save-version upgrades (docs/01 §5). `MIGRATIONS[v]` turns a version-v root
 * into version v+1; `migrate` chains them up to the current version. A save
 * from a NEWER version is refused (the caller keeps it as `key.bak`); a gap
 * in the chain is a bug and is reported, not guessed around.
 *
 * Version 1 is the first persisted shape, so both tables start empty. Add an
 * entry, bump RUN_SCHEMA_VERSION / META_SCHEMA_VERSION and add a fixture test
 * in the same change.
 */
import { META_SCHEMA_VERSION, RUN_SCHEMA_VERSION } from '../constants.ts';
import { isRecord } from './guards.ts';

export type SaveRoot = Record<string, unknown>;
export type Migration = (old: SaveRoot) => SaveRoot;
export type MigrationTable = Readonly<Record<number, Migration>>;

export const RUN_MIGRATIONS: MigrationTable = {};
export const META_MIGRATIONS: MigrationTable = {};

export type MigrateResult =
  | { readonly ok: true; readonly value: SaveRoot; readonly from: number }
  | { readonly ok: false; readonly reason: 'future' | 'invalid'; readonly errors: readonly string[] };

export function migrate(value: unknown, current: number, table: MigrationTable): MigrateResult {
  if (!isRecord(value)) return { ok: false, reason: 'invalid', errors: ['save root is not an object'] };
  const from = value.schemaVersion;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1)
    return { ok: false, reason: 'invalid', errors: [`schemaVersion ${JSON.stringify(from)} is not a version`] };
  if (from > current)
    return { ok: false, reason: 'future', errors: [`save version ${from} is newer than this build (${current})`] };
  let root: SaveRoot = value;
  for (let v = from; v < current; v++) {
    const step = table[v];
    if (!step) return { ok: false, reason: 'invalid', errors: [`no migration from version ${v}`] };
    root = step(root);
    if (root.schemaVersion !== v + 1)
      return { ok: false, reason: 'invalid', errors: [`migration ${v} produced version ${String(root.schemaVersion)}`] };
  }
  return { ok: true, value: root, from };
}

export const migrateRun = (value: unknown, table: MigrationTable = RUN_MIGRATIONS): MigrateResult =>
  migrate(value, RUN_SCHEMA_VERSION, table);
export const migrateMeta = (value: unknown, table: MigrationTable = META_MIGRATIONS): MigrateResult =>
  migrate(value, META_SCHEMA_VERSION, table);
