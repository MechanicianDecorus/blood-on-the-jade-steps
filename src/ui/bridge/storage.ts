/**
 * @module ui/bridge/storage
 * The save write protocol over a key-value store (docs/01 §5). Core persistence
 * stays pure; this module owns the side effects. `KeyValueStore` is the subset
 * of `Storage` it needs, so tests drive it with `memoryStore()`.
 *
 * Save:  serialise → validate (round-trip through the loader) → write `key.tmp`
 *        → write `key` → delete `key.tmp`.
 * Load:  `key.tmp` is only ever the newest write (it is written first and
 *        deleted last), so a valid `.tmp` wins and is promoted to `key`. This
 *        is the recovery path for an unparsable or missing `key`.
 *        A save from a newer build is refused and moved to `key.bak`; a
 *        corrupt or invalid save is moved to `key.bak` too, for bug reports.
 * Writes that throw (quota, private mode) report `{ ok: false }`; nothing here
 * throws.
 */
import { STORAGE_KEYS } from '../../core/constants.ts';
import {
  deserializeMeta,
  deserializeRun,
  serializeMeta,
  serializeRun,
  type LoadFailure,
  type LoadResult,
} from '../../core/persistence/serialize.ts';
import type { ReincarnationMetaState, RunSaveState } from '../../core/schema/index.ts';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const tmpKey = (key: string): string => `${key}.tmp`;
export const bakKey = (key: string): string => `${key}.bak`;

export interface MemoryStore extends KeyValueStore {
  readonly data: Map<string, string>;
}

export function memoryStore(initial: Record<string, string> = {}): MemoryStore {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/** `window.localStorage`, or null where it is unavailable (SSR, sandboxed iframes). */
export function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export type SaveResult = { readonly ok: true; readonly bytes: number } | { readonly ok: false; readonly errors: readonly string[] };

export type StoredLoad<T> =
  | { readonly status: 'empty' }
  | { readonly status: 'loaded'; readonly value: T; readonly recovered: boolean; readonly migratedFrom: number | null }
  | { readonly status: 'refused'; readonly reason: LoadFailure; readonly errors: readonly string[] };

interface Codec<T> {
  readonly key: string;
  readonly serialize: (value: T) => string;
  readonly deserialize: (text: string) => LoadResult<T>;
}

const RUN: Codec<RunSaveState> = { key: STORAGE_KEYS.run, serialize: serializeRun, deserialize: (t) => deserializeRun(t) };
const META: Codec<ReincarnationMetaState> = {
  key: STORAGE_KEYS.meta,
  serialize: serializeMeta,
  deserialize: (t) => deserializeMeta(t),
};

function attempt(fn: () => void): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

function save<T>(store: KeyValueStore, codec: Codec<T>, value: T): SaveResult {
  let text: string;
  try {
    text = codec.serialize(value);
  } catch (e) {
    return { ok: false, errors: [`serialise failed: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const check = codec.deserialize(text);
  if (!check.ok) return { ok: false, errors: check.errors };
  const err =
    attempt(() => store.setItem(tmpKey(codec.key), text)) ??
    attempt(() => store.setItem(codec.key, text)) ??
    attempt(() => store.removeItem(tmpKey(codec.key)));
  return err === null ? { ok: true, bytes: text.length } : { ok: false, errors: [`write failed: ${err}`] };
}

function read(store: KeyValueStore, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function load<T>(store: KeyValueStore, codec: Codec<T>): StoredLoad<T> {
  const { key } = codec;
  const tmpText = read(store, tmpKey(key));
  if (tmpText !== null) {
    const tmp = codec.deserialize(tmpText);
    attempt(() => store.removeItem(tmpKey(key)));
    if (tmp.ok) {
      attempt(() => store.setItem(key, tmpText));
      return { status: 'loaded', value: tmp.value, recovered: true, migratedFrom: tmp.migratedFrom };
    }
  }
  const text = read(store, key);
  if (text === null) return { status: 'empty' };
  const main = codec.deserialize(text);
  if (main.ok) return { status: 'loaded', value: main.value, recovered: false, migratedFrom: main.migratedFrom };
  attempt(() => store.setItem(bakKey(key), text));
  attempt(() => store.removeItem(key));
  return { status: 'refused', reason: main.reason, errors: main.errors };
}

function clear(store: KeyValueStore, key: string): void {
  attempt(() => store.removeItem(key));
  attempt(() => store.removeItem(tmpKey(key)));
}

export const saveRun = (store: KeyValueStore, run: RunSaveState): SaveResult => save(store, RUN, run);
export const loadRun = (store: KeyValueStore): StoredLoad<RunSaveState> => load(store, RUN);
/** On run end the run save is deleted (docs/01 §5): the life is over. */
export const clearRun = (store: KeyValueStore): void => clear(store, RUN.key);
export const saveMeta = (store: KeyValueStore, meta: ReincarnationMetaState): SaveResult => save(store, META, meta);
export const loadMeta = (store: KeyValueStore): StoredLoad<ReincarnationMetaState> => load(store, META);
