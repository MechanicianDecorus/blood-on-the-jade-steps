/**
 * The State Bridge (docs/01 §4, docs/08 M1): dispatch → reduce → event ring
 * buffer (cap 256, monotonic eventSeq) → autosave on slot_advanced, battle start
 * and end; the capsule replays to the live state. Since M7 a run's end turns
 * the Wheel: the profile is saved, then the run save is deleted.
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

const REST: GameCommand = {
  type: 'commit_activity',
  params: { activity: 'rest' },
};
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
    expect(store.getState().capsule).toEqual({
      seed: 'jade-0001',
      creation: devCreation('jade-0001'),
      commands: [],
    });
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

  it('the autosave and its capsule resume together', () => {
    const { store, storage } = fresh();
    store.getState().dispatch(REST);
    store.getState().dispatch(STEP);
    store.getState().dispatch(REST);
    expect(JSON.parse(storage.data.get(CAPSULE_KEY)!).commands).toHaveLength(3);
    const again = createGameStore({ content, storage });
    expect(again.getState().resume()).toBe('loaded');
    expect(again.getState().run).toEqual(store.getState().run);
    expect(again.getState().capsule).toEqual(store.getState().capsule);
  });

  it('a life that ends turns the Wheel: meta saved first, then the run save and capsule deleted (M7)', () => {
    const { store, storage } = fresh();
    store.getState().dispatch(REST);
    store.getState().dispatch({ type: 'abandon_run' });
    const { run, meta, lastLife } = store.getState();
    expect(run?.ended?.kind).toBe('abandoned'); // the ended run stays in memory for its end screens
    expect(storage.data.has(STORAGE_KEYS.run)).toBe(false);
    expect(storage.data.has(CAPSULE_KEY)).toBe(false);
    const saved = JSON.parse(storage.data.get(STORAGE_KEYS.meta)!);
    expect(saved).toEqual(meta);
    expect(meta.totalRuns).toBe(1);
    expect(meta.history[0]?.runId).toBe(run?.runId);
    expect(lastLife?.summary.epitaph).toMatch(
      /^Here lies Lin Yue, who set down the broom and walked away\. Day 1, Morning\.$/,
    );

    // The next session starts from the turned Wheel, with no run to resume.
    const again = createGameStore({ content, storage });
    expect(again.getState().resume()).toBe('empty');
    expect(again.getState().meta).toEqual(meta);
    // The next life is created against the profile, and its capsule carries it.
    expect(again.getState().newRun(devCreation('jade-0002')).ok).toBe(true);
    expect(again.getState().capsule?.meta).toEqual(meta);
    const r = replay(again.getState().capsule!, content);
    expect(r.ok && r.hash).toBe(stateHash(again.getState().run));
  });

  it('if the meta write fails, the ended run is kept and the next resume concludes it', () => {
    const storage = memoryStore();
    const flaky = {
      ...storage,
      setItem: (k: string, v: string) =>
        k.startsWith(STORAGE_KEYS.meta)
          ? (() => {
              throw new Error('quota');
            })()
          : storage.setItem(k, v),
    };
    const store = createGameStore({ content, storage: flaky });
    store.getState().newRun(devCreation('jade-0001'));
    store.getState().dispatch({ type: 'abandon_run' });
    expect(store.getState().metaSave?.ok).toBe(false);
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.run)!).ended.kind).toBe('abandoned');
    expect(storage.data.has(STORAGE_KEYS.meta)).toBe(false);

    const healed = createGameStore({ content, storage });
    expect(healed.getState().resume()).toBe('loaded');
    expect(healed.getState().run?.ended?.kind).toBe('abandoned');
    expect(healed.getState().meta.totalRuns).toBe(1);
    expect(healed.getState().lastLife?.summary.end).toBe('abandoned');
    expect(storage.data.has(STORAGE_KEYS.run)).toBe(false);
    expect(JSON.parse(storage.data.get(STORAGE_KEYS.meta)!).totalRuns).toBe(1);
    // Concluding again changes nothing (idempotent by runId).
    expect(createGameStore({ content, storage }).getState().meta.history).toHaveLength(1);
  });

  it('a corrupt profile is set aside and a fresh one begins', () => {
    const storage = memoryStore({
      [STORAGE_KEYS.meta]: '{"schemaVersion":1,"profileId":7}',
    });
    const store = createGameStore({ content, storage });
    expect(store.getState().meta.totalRuns).toBe(0);
    expect(storage.data.has(`${STORAGE_KEYS.meta}.bak`)).toBe(true);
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
      const events = store.getState().dispatch({
        type: 'battle',
        command: { kind: 'basic_attack', target: foe.id },
      });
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
