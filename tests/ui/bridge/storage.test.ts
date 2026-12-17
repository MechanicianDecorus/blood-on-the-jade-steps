/**
 * The save write protocol over an in-memory store (docs/01 §5):
 * serialise → validate → key.tmp → key → delete tmp; .tmp recovery; .bak keeping.
 */
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS, createMeta, reduce } from '../../../src/core';
import { serializeRun } from '../../../src/core/persistence/serialize';
import {
  bakKey,
  clearRun,
  loadMeta,
  loadRun,
  memoryStore,
  saveMeta,
  saveRun,
  tmpKey,
  type KeyValueStore,
} from '../../../src/ui/bridge/storage';
import { content, newRun } from '../../helpers/run';

const KEY = STORAGE_KEYS.run;
const rested = () => reduce(newRun(), { type: 'commit_activity', params: { activity: 'rest' } }, content).run;

/** Records the order of writes so the protocol itself can be asserted. */
function recordingStore(): KeyValueStore & { log: string[] } {
  const inner = memoryStore();
  const log: string[] = [];
  return {
    log,
    getItem: (k) => inner.getItem(k),
    setItem: (k, v) => (log.push(`set ${k}`), inner.setItem(k, v)),
    removeItem: (k) => (log.push(`remove ${k}`), inner.removeItem(k)),
  };
}

describe('saveRun / loadRun', () => {
  it('writes tmp, then key, then deletes tmp', () => {
    const store = recordingStore();
    expect(saveRun(store, newRun())).toMatchObject({ ok: true });
    expect(store.log).toEqual([`set ${tmpKey(KEY)}`, `set ${KEY}`, `remove ${tmpKey(KEY)}`]);
  });

  it('round-trips through the store', () => {
    const store = memoryStore();
    const run = rested();
    saveRun(store, run);
    expect(loadRun(store)).toEqual({ status: 'loaded', value: run, recovered: false, migratedFrom: null });
    expect([...store.data.keys()]).toEqual([KEY]);
  });

  it('reports an empty store', () => {
    expect(loadRun(memoryStore())).toEqual({ status: 'empty' });
  });

  it('recovers from a valid .tmp when the main key is torn', () => {
    const run = rested();
    const store = memoryStore({ [KEY]: '{"schemaVersion":1,"ru', [tmpKey(KEY)]: serializeRun(run) });
    expect(loadRun(store)).toMatchObject({ status: 'loaded', recovered: true, value: run });
    expect(store.data.get(KEY)).toBe(serializeRun(run));
    expect(store.data.has(tmpKey(KEY))).toBe(false);
  });

  it('prefers a valid .tmp: it is always the newest write', () => {
    const older = newRun();
    const newer = rested();
    const store = memoryStore({ [KEY]: serializeRun(older), [tmpKey(KEY)]: serializeRun(newer) });
    expect(loadRun(store)).toMatchObject({ status: 'loaded', recovered: true, value: newer });
  });

  it('ignores a torn .tmp and keeps the main save', () => {
    const run = rested();
    const store = memoryStore({ [KEY]: serializeRun(run), [tmpKey(KEY)]: '{"half' });
    expect(loadRun(store)).toMatchObject({ status: 'loaded', recovered: false, value: run });
    expect(store.data.has(tmpKey(KEY))).toBe(false);
  });

  it('refuses a save from a newer build and keeps it as .bak', () => {
    const future = JSON.stringify({ ...newRun(), schemaVersion: 9 });
    const store = memoryStore({ [KEY]: future });
    expect(loadRun(store)).toMatchObject({ status: 'refused', reason: 'future' });
    expect(store.data.get(bakKey(KEY))).toBe(future);
    expect(store.data.has(KEY)).toBe(false);
  });

  it('moves a corrupt save to .bak instead of throwing', () => {
    const store = memoryStore({ [KEY]: 'not json at all' });
    expect(loadRun(store)).toMatchObject({ status: 'refused', reason: 'corrupt' });
    expect(store.data.get(bakKey(KEY))).toBe('not json at all');
  });

  it('refuses to write an invalid run and leaves the old save intact', () => {
    const store = memoryStore();
    saveRun(store, newRun());
    const before = store.data.get(KEY);
    const broken = { ...newRun(), calendar: { slot: -5, weather: [] } };
    expect(saveRun(store, broken as never)).toMatchObject({ ok: false });
    expect(store.data.get(KEY)).toBe(before);
  });

  it('reports a failing store (quota) without throwing', () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(saveRun(full, newRun())).toEqual({ ok: false, errors: ['write failed: QuotaExceededError'] });
  });

  it('clearRun deletes the save and any tmp', () => {
    const store = memoryStore({ [KEY]: 'x', [tmpKey(KEY)]: 'y', [bakKey(KEY)]: 'z' });
    clearRun(store);
    expect([...store.data.keys()]).toEqual([bakKey(KEY)]);
  });
});

describe('saveMeta / loadMeta', () => {
  it('round-trips under its own key', () => {
    const store = memoryStore();
    const meta = createMeta('profile.x');
    saveMeta(store, meta);
    expect(store.data.has(STORAGE_KEYS.meta)).toBe(true);
    expect(loadMeta(store)).toEqual({ status: 'loaded', value: meta, recovered: false, migratedFrom: null });
  });
});
