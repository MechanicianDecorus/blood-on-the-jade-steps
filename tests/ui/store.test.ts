/**
 * The State Bridge (docs/01 §4, docs/08 M1): dispatch → reduce → event ring
 * buffer (cap 256, monotonic eventSeq) → autosave on slot_advanced, battle start
 * and end, and run_ended;
 * the capsule replays to the live state.
 */
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS, stateHash, type GameCommand } from '../../src/core';
import { replay } from '../../src/core/run/replay';
import { tmpKey, memoryStore } from '../../src/ui/bridge/storage';
import { selectPerceived } from '../../src/ui/bridge/selectors';
import { devSetSlot, devStartBattle, devTeleport } from '../../src/core/run/devTools';
import { devCreation } from '../../src/ui/devRun';
import { CAPSULE_KEY, EVENT_BUFFER_CAP, createGameStore } from '../../src/ui/store';
import { content } from '../helpers/run';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const STEP: GameCommand = { type: 'step', dir: 'n' };

function fresh() {
  const storage = memoryStore();
  const store = createGameStore({ content, storage });
  store.getState().newRun(devCreation('jade-0001'));
  return { store, storage };
}

describe('game store', () => {
  it('starts empty and denies commands without a run', () => {
    const store = createGameStore({ content, storage: memoryStore() });
    expect(store.getState().run).toBeNull();
    expect(store.getState().dispatch(REST)).toEqual([{ type: 'denied', reason: 'no run in progress' }]);
    expect(store.getState().eventSeq).toBe(1);
  });

  it('newRun creates, autosaves and opens a capsule', () => {
    const { store, storage } = fresh();
    expect(store.getState().run?.calendar.slot).toBe(0);
    expect(storage.data.has(STORAGE_KEYS.run)).toBe(true);
    expect(store.getState().capsule).toEqual({ seed: 'jade-0001', creation: devCreation('jade-0001'), commands: [] });
  });

  it('dispatch reduces, stamps events and autosaves only at slot boundaries', () => {
    const { store, storage } = fresh();
    const saved = storage.data.get(STORAGE_KEYS.run);
    const stepEvents = store.getState().dispatch(STEP);
    expect(stepEvents.map((e) => e.type)).toEqual(['moved']);
    expect(storage.data.get(STORAGE_KEYS.run)).toBe(saved);
    store.getState().dispatch(REST);
    expect(storage.data.get(STORAGE_KEYS.run)).not.toBe(saved);
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.run)!).calendar.slot).toBe(1);
    expect(storage.data.has(tmpKey(STORAGE_KEYS.run))).toBe(false);
    const seqs = store.getState().events.map((e) => e.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
  });

  it('keeps at most 256 events with a monotonic eventSeq', () => {
    const { store } = fresh();
    for (let i = 0; i < 400; i++) store.getState().dispatch(STEP);
    const { events, eventSeq } = store.getState();
    expect(events).toHaveLength(EVENT_BUFFER_CAP);
    expect(eventSeq).toBe(400);
    expect(events[0]!.seq).toBe(400 - EVENT_BUFFER_CAP + 1);
    expect(events.at(-1)!.seq).toBe(400);
  });

  it('the capsule logs every command, denials included, and replays to the live run', () => {
    const { store } = fresh();
    const cmds: GameCommand[] = [STEP, REST, { type: 'talk', npc: 'npc.steward_pang' }, REST, { type: 'abandon_run' }, REST];
    for (const c of cmds) store.getState().dispatch(c);
    const { capsule, run } = store.getState();
    expect(capsule?.commands).toEqual(cmds);
    const r = replay(capsule!, content);
    expect(r.ok && r.hash).toBe(stateHash(run));
  });

  it('autosaves the ended run and its capsule; resume restores both', () => {
    const { store, storage } = fresh();
    store.getState().dispatch(REST);
    store.getState().dispatch({ type: 'abandon_run' });
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.run)!).ended.kind).toBe('abandoned');
    expect(JSON.parse(storage.data.get(CAPSULE_KEY)!).commands).toHaveLength(2);

    const again = createGameStore({ content, storage });
    expect(again.getState().resume()).toBe('loaded');
    expect(again.getState().run).toEqual(store.getState().run);
    expect(again.getState().capsule).toEqual(store.getState().capsule);
  });

  it('resume reports an empty store and a refused save', () => {
    expect(createGameStore({ content, storage: memoryStore() }).getState().resume()).toBe('empty');
    const broken = memoryStore({ [STORAGE_KEYS.run]: '{"schemaVersion":99}' });
    expect(createGameStore({ content, storage: broken }).getState().resume()).toBe('refused');
  });

  it('devPatch applies a dev patch and drops the capsule; a refused patch changes nothing', () => {
    const { store, storage } = fresh();
    store.getState().dispatch(REST);
    expect(storage.data.has(CAPSULE_KEY)).toBe(true);
    const before = store.getState().run;
    expect(store.getState().devPatch((r) => devSetSlot(r, 999)).ok).toBe(false);
    expect(store.getState().run).toBe(before);
    expect(store.getState().capsule).not.toBeNull();

    const moved = store.getState().devPatch((r) => devTeleport(r, 'zone.outer_courtyard', null, content));
    expect(moved.ok).toBe(true);
    expect(store.getState().run?.world.location.zone).toBe('zone.outer_courtyard');
    expect(store.getState().capsule).toBeNull();
    expect(storage.data.has(CAPSULE_KEY)).toBe(false);
  });

  it('autosaves when a battle ends, not on every blow', () => {
    const { store, storage } = fresh();
    expect(store.getState().devPatch((r) => devStartBattle(r, 'enc.spar_zhao', content)).ok).toBe(true);
    const saved = storage.data.get(STORAGE_KEYS.run);
    let ended = false;
    for (let i = 0; i < 200 && !ended; i++) {
      const battle = selectPerceived(store.getState().run)?.battle;
      const foe = battle?.combatants.find((c) => c.side === 'enemies' && !c.defeated);
      if (!foe) break;
      const events = store.getState().dispatch({ type: 'battle', command: { kind: 'basic_attack', target: foe.id } });
      ended = events.some((e) => e.type === 'battle_ended');
      if (!ended) expect(storage.data.get(STORAGE_KEYS.run)).toBe(saved);
    }
    expect(ended).toBe(true);
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.run)!).battle).toBeNull();
  });

  it('selectors serve the perceived view, memoised per run', () => {
    const { store } = fresh();
    const run = store.getState().run;
    const a = selectPerceived(run);
    expect(a).toBe(selectPerceived(run));
    expect(a?.calendar.slot).toBe(0);
    expect(JSON.stringify(a)).not.toMatch(/"(flaws|falsified|rng)"/);
    expect(selectPerceived(null)).toBeNull();
  });
});
