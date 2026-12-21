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
 *   2 → 3 (M5)  the Living Sect: rivals gain exposure/sabotage counters, paranoia,
 *               stones, idle and pill; traces gain site/suspected/lookedAt/spent;
 *               the world gains present/sabotage/bribes/stakeout/looked; every
 *               appraisal gains `suspected: []`; a pending expedition gains
 *               `ambush: null`.
 *   3 → 4 (M6)  the cRPG layer: the run gains `dialogue: null` (no conversation
 *               open) and `assessment: null` (Day 30 not begun); a recorded
 *               Assessment result marks every entry `eligible: true`.
 *   4 → 5 (M7)  Qiyu & Samsara: the run gains hidden `deeds: []` (what the Wheel
 *               reads at its end) and `stats.sparsWon: 0` (Ring Champion).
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
  2: (old) => {
    const appraised = (item: unknown): unknown =>
      isRecord(item) && Array.isArray(item.appraisals)
        ? { ...item, appraisals: item.appraisals.map((a) => (isRecord(a) ? { suspected: [], ...a } : a)) }
        : item;
    const inventory = isRecord(old.inventory) && Array.isArray(old.inventory.items)
      ? { ...old.inventory, items: old.inventory.items.map(appraised) }
      : old.inventory;
    const rivals = isRecord(old.rivals)
      ? Object.fromEntries(
          Object.entries(old.rivals).map(([id, r]) => [
            id,
            isRecord(r) ? { exposures: 0, sabotages: 0, paranoia: 0, stones: 0, idle: 0, pill: false, ...r } : r,
          ]),
        )
      : old.rivals;
    const w = isRecord(old.world) ? old.world : {};
    const traces = Array.isArray(w.traces)
      ? w.traces.map((t) =>
          isRecord(t) ? { site: 'obj.unknown', suspected: false, lookedAt: null, spent: false, ...t } : t,
        )
      : [];
    const merchants = isRecord(w.merchants)
      ? Object.fromEntries(
          Object.entries(w.merchants).map(([id, m]) => [
            id,
            isRecord(m) && Array.isArray(m.stock) ? { ...m, stock: m.stock.map(appraised) } : m,
          ]),
        )
      : {};
    const world = { ...w, traces, merchants, present: [], sabotage: [], bribes: [], stakeout: null, looked: {} };
    let pending = old.pending;
    if (isRecord(pending) && pending.kind === 'expedition') pending = { ambush: null, ...pending };
    return { ...old, inventory, rivals, world, pending, schemaVersion: 3 };
  },
  3: (old) => {
    let ended = old.ended;
    if (isRecord(ended) && isRecord(ended.assessment) && Array.isArray(ended.assessment.entries))
      ended = {
        ...ended,
        assessment: {
          ...ended.assessment,
          entries: ended.assessment.entries.map((e) => (isRecord(e) ? { eligible: true, ...e } : e)),
        },
      };
    return { ...old, dialogue: null, assessment: null, ended, schemaVersion: 4 };
  },
  4: (old) => {
    const stats = isRecord(old.stats) ? old.stats : {};
    return { ...old, deeds: [], stats: { sparsWon: 0, ...stats }, schemaVersion: 5 };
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
