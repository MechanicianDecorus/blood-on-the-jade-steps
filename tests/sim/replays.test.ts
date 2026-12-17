/**
 * Golden replays (docs/01 §7.2, docs/08 M1 gate): each fixture is
 * `{ seed, creation, commands, expectHash }`; replaying it must reproduce
 * `expectHash = stateHash(finalRun)`. A deliberate balance change updates the
 * hash in the same commit, with a one-line reason in the message:
 *   node tools/run-sim.ts --seed <seed> --bot <bot> --record tests/fixtures/replays/<bot>-<seed>.json
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertRunInvariants, jsonEqual } from '../../src/core';
import { deserializeRun, serializeRun } from '../../src/core/persistence/serialize';
import { replay, type GoldenReplay } from '../../src/core/run/replay';
import { buildContentDB } from '../../src/data';
import { resumeRun, simulateRun } from '../../tools/lib/sim';

const DIR = join(import.meta.dirname, '..', 'fixtures', 'replays');
const content = buildContentDB();
const fixtures = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((file) => [file, JSON.parse(readFileSync(join(DIR, file), 'utf8')) as GoldenReplay] as const);

describe('golden replays', () => {
  it('there are exactly three, one per bot', () => {
    expect(fixtures.map(([f]) => f)).toEqual(['cautious-jade-0001.json', 'greedy-jade-0002.json', 'random-jade-0006.json']);
  });

  it.each(fixtures)('%s reproduces its hash', (_file, golden) => {
    const r = replay(golden, content);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.hash).toBe(golden.expectHash);
    expect(r.run.ended).not.toBeNull();
    assertRunInvariants(r.run, content);
  });

  it.each(fixtures)('%s matches a fresh simulation of the same bot', (file, golden) => {
    const bot = file.split('-')[0] as 'cautious' | 'greedy' | 'random';
    const sim = simulateRun(golden.seed, bot, content, golden.creation);
    expect(sim.capsule.commands).toEqual(golden.commands);
    expect(sim.summary.hash).toBe(golden.expectHash);
  });

  it('replaying twice is bit-identical', () => {
    const golden = fixtures[0]![1];
    const a = replay(golden, content);
    const b = replay(golden, content);
    expect(a.ok && b.ok && jsonEqual(a.run, b.run)).toBe(true);
  });

  it('refuses a capsule whose seed disagrees with its creation', () => {
    const golden = fixtures[0]![1];
    expect(replay({ ...golden, seed: 'jade-9999' }, content)).toMatchObject({ ok: false });
  });

  it('a mid-run save exported to JSON resumes headlessly to the end (run-sim --load)', () => {
    const golden = fixtures[0]![1];
    const half = replay({ ...golden, commands: golden.commands.slice(0, 80) }, content);
    if (!half.ok) throw new Error(half.errors.join('; '));
    const loaded = deserializeRun(serializeRun(half.run));
    if (!loaded.ok) throw new Error(loaded.errors.join('; '));
    const { run, summary } = resumeRun(loaded.value, 'cautious', content);
    expect(run.ended).not.toBeNull();
    expect(summary.slot).toBeGreaterThan(half.run.calendar.slot);
  });
});
