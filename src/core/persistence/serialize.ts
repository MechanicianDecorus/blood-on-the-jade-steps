/**
 * @module core/persistence/serialize
 * Saves are plain JSON (docs/01 §5): copyable, diffable, pasteable into a bug
 * report. Loading parses, migrates and validates in that order and never
 * throws; the result says why a save was refused so the storage bridge can
 * recover from `.tmp` or keep a `.bak`.
 *
 *   corrupt  not parseable JSON
 *   future   written by a newer build (refused; keep as .bak)
 *   invalid  parseable but structurally wrong (or an unmigratable version)
 */
import type { ReincarnationMetaState, RunSaveState } from '../schema/index.ts';
import { migrateMeta, migrateRun, type MigrateResult, type MigrationTable } from './migrate.ts';
import { validateMetaSave, validateRunSave } from './validate.ts';

export type LoadFailure = 'corrupt' | 'future' | 'invalid';

export type LoadResult<T> =
  | { readonly ok: true; readonly value: T; readonly migratedFrom: number | null }
  | { readonly ok: false; readonly reason: LoadFailure; readonly errors: readonly string[] };

export function serializeRun(run: RunSaveState): string {
  return JSON.stringify(run);
}

export function serializeMeta(meta: ReincarnationMetaState): string {
  return JSON.stringify(meta);
}

export function parseJson(text: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  if (typeof text !== 'string') return { ok: false, error: 'save text is not a string' };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (e) {
    return { ok: false, error: `not JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
}

function load<T>(
  text: unknown,
  migrateFn: (v: unknown) => MigrateResult,
  validate: (v: unknown) => string[],
): LoadResult<T> {
  const parsed = parseJson(text);
  if (!parsed.ok) return { ok: false, reason: 'corrupt', errors: [parsed.error] };
  const migrated = migrateFn(parsed.value);
  if (!migrated.ok) return { ok: false, reason: migrated.reason, errors: migrated.errors };
  const errors = validate(migrated.value);
  if (errors.length > 0) return { ok: false, reason: 'invalid', errors };
  const current = (migrated.value as { schemaVersion: number }).schemaVersion;
  return { ok: true, value: migrated.value as T, migratedFrom: migrated.from === current ? null : migrated.from };
}

export function deserializeRun(text: unknown, migrations?: MigrationTable): LoadResult<RunSaveState> {
  return load<RunSaveState>(text, (v) => migrateRun(v, migrations), validateRunSave);
}

export function deserializeMeta(text: unknown, migrations?: MigrationTable): LoadResult<ReincarnationMetaState> {
  return load<ReincarnationMetaState>(text, (v) => migrateMeta(v, migrations), validateMetaSave);
}
