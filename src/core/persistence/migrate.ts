/**
 * @module core/persistence/migrate
 * Save-version upgrades (docs/01 §5). `MIGRATIONS[v]` turns a version-v root
 * into version v+1; `migrate` chains them up to the current version. A save
 * from a NEWER version is refused (the caller keeps it as `key.bak`); a gap
 * in the chain is a bug and is reported, not guessed around.
 *
 * Add an entry, bump RUN_SCHEMA_VERSION / META_SCHEMA_VERSION and add a
 * fixture test in the same change.
 *
 * Run saves:
 *   1 → 2 (M4)  stats.practiced (the Practiced Routine, docs/04 §3.4) starts at 0
 *               for every minigame; a pending Body Tempering session gains
 *               `chore: null`.
 */
import { META_SCHEMA_VERSION, RUN_SCHEMA_VERSION } from '../constants.ts';
import { MINIGAME_KINDS } from '../schema/index.ts';
import { isRecord } from './guards.ts';

export type SaveRoot = Record<string, unknown>;
export type Migration = (old: SaveRoot) => SaveRoot;
export type MigrationTable = Readonly<Record<number, Migration>>;

export const RUN_MIGRATIONS: MigrationTable = {
  1: (old) => {
    const stats = isRecord(old.stats) ? old.stats : {};
    const practiced = Object.fromEntries(MINIGAME_KINDS.map((k) => [k, 0]));
    let pending = old.pending;
    if (isRecord(pending) && isRecord(pending.context) && pending.context.kind === 'body_tempering')
      pending = { ...pending, context: { ...pending.context, chore: null } };
    return { ...old, pending, stats: { ...stats, practiced }, schemaVersion: 2 };
  },
};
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
