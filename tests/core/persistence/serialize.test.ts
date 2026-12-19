/**
 * Save round-trips and refusals (docs/01 §5, docs/08 M1 gate: "a save
 * round-trip deep-equals"; corrupt JSON gives errors, never throws; a future
 * schemaVersion is refused).
 */
import { describe, expect, it } from 'vitest';
import { createMeta, reduce } from '../../../src/core';
import { deserializeMeta, deserializeRun, parseJson, serializeMeta, serializeRun } from '../../../src/core/persistence/serialize';
import { applyEffects } from '../../../src/core/rules/effects';
import type { GameCommand, RunSaveState } from '../../../src/core/schema';
import { FLAW_HEAVY_METAL } from '../../../src/data/flaws';
import { content, newRun, restToVerdict } from '../../helpers/run';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const TRAIN: GameCommand = { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'train' } };

/** A run with every kind of state worth persisting: secrets, pending work, history. */
function busyRun(): RunSaveState {
  let run = applyEffects(
    newRun(),
    [
      { kind: 'give_item', item: 'item.pill_qi_gathering', qty: 2, source: 'black_market', flaws: [FLAW_HEAVY_METAL] },
      { kind: 'merit', delta: 40, reason: 'forged chit', falsified: true },
      { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'liver', cause: 'test' },
    ],
    content,
  ).run;
  for (let i = 0; i < 12; i++) {
    run = reduce(run, i % 2 ? REST : TRAIN, content).run;
    if (run.pending) run = reduce(run, { type: 'auto_resolve_minigame' }, content).run;
  }
  return reduce(run, { type: 'commit_activity', params: { activity: 'expedition', expedition: 'exp.misty_foothills' } }, content).run;
}

describe('run saves', () => {
  it.each([
    ['a fresh run', () => newRun()],
    ['a busy run with a pending expedition', busyRun],
    ['an ended run', () => reduce(busyRun(), { type: 'abandon_run' }, content).run],
  ])('%s round-trips deep-equal', (_label, make) => {
    const run = make();
    const loaded = deserializeRun(serializeRun(run));
    expect(loaded).toMatchObject({ ok: true, migratedFrom: null });
    if (loaded.ok) expect(loaded.value).toEqual(run);
  });

  it('a loaded run plays on exactly like the original', () => {
    const run = busyRun();
    const loaded = deserializeRun(serializeRun(run));
    if (!loaded.ok) throw new Error(loaded.errors.join());
    const cmd: GameCommand = { type: 'expedition_choice', option: 0 };
    expect(reduce(loaded.value, cmd, content)).toEqual(reduce(run, cmd, content));
  });

  it.each(['', '{', 'null', '[1,2]', '{"schemaVersion":1}', 'NaN', '{"schemaVersion":"1"}'])(
    'refuses %j without throwing',
    (text) => {
      const r = deserializeRun(text);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
    },
  );

  it('names the failure kind', () => {
    expect(deserializeRun('{oops').ok || deserializeRun('{oops')).toMatchObject({ reason: 'corrupt' });
    const future = { ...newRun(), schemaVersion: 99 };
    expect(deserializeRun(JSON.stringify(future))).toMatchObject({ ok: false, reason: 'future' });
    const broken = { ...newRun(), calendar: { slot: -1, weather: [] } };
    expect(deserializeRun(JSON.stringify(broken))).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('never throws on non-string input', () => {
    for (const v of [undefined, null, 7, {}, []]) expect(() => deserializeRun(v)).not.toThrow();
    expect(parseJson(undefined)).toEqual({ ok: false, error: 'save text is not a string' });
  });

  it('a 116-slot save stays far below the 200 KB budget', () => {
    let run = newRun();
    run = restToVerdict(run);
    expect(run.ended?.assessment).not.toBeNull();
    expect(serializeRun(run).length).toBeLessThan(200_000);
  });
});

describe('meta saves', () => {
  it('round-trip deep-equal', () => {
    const meta = { ...createMeta('profile.x'), echoes: ['echo.cinnabar_memory' as const], totalRuns: 3 };
    const loaded = deserializeMeta(serializeMeta(meta));
    expect(loaded).toEqual({ ok: true, value: meta, migratedFrom: null });
  });

  it('refuse a future version', () => {
    expect(deserializeMeta(JSON.stringify({ ...createMeta('p'), schemaVersion: 2 }))).toMatchObject({ ok: false, reason: 'future' });
  });
});
