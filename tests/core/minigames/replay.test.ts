/**
 * Replay determinism (docs/04 §3, docs/08 M4 gate, risk R3): for every
 * minigame, over 1,000 session seeds, the session a player stepped tick by tick
 * (as the UI does) and core's `replaySession` of the same input log end in the
 * same state hash, and replaying again — from copies — gives the same result.
 * Every fifth seed is played by the perfect player, the rest by the fuzzer.
 */
import { describe, expect, it } from 'vitest';
import { replaySession, sessionHash } from '../../../src/core/minigames/session';
import { reduce } from '../../../src/core/run/reduce';
import { cloneJson, stateHash } from '../../../src/core/util/json';
import { PLAYABLE_KINDS, pendingRun, played, reseeded } from '../../helpers/minigames';
import { content } from '../../helpers/run';

const SEEDS = 1_000;

describe('minigame replay determinism', () => {
  it.each(PLAYABLE_KINDS)(`%s: ${SEEDS.toLocaleString('en')} seeds replay bit-identically`, (kind) => {
    const base = pendingRun(kind);
    const problems: string[] = [];
    const hashes = new Set<string>();
    for (let i = 0; i < SEEDS && problems.length < 5; i++) {
      const run = reseeded(base, `replay-${kind}-${i}`);
      const p = played(run, i % 5 === 0 ? 'perfect' : 'random', `fuzz-${i}`);
      const a = replaySession(run, content, p.inputs, p.endTick);
      const b = replaySession(cloneJson(run), content, cloneJson(p.inputs), p.endTick);
      if (typeof a === 'string' || typeof b === 'string') {
        problems.push(`seed ${i}: ${String(a)} / ${String(b)}`);
        continue;
      }
      const h = sessionHash(p.session);
      if (sessionHash(a.session) !== h) problems.push(`seed ${i}: the stepped session and its replay diverge`);
      if (sessionHash(b.session) !== h || stateHash(a.result) !== stateHash(b.result)) problems.push(`seed ${i}: two replays differ`);
      hashes.add(h);
    }
    expect(problems).toEqual([]);
    // The seed matters: sessions are not all alike. (A manual's lattice is fixed per reading, not
    // per session, so scripture sessions differ only by what the fuzzer did.)
    expect(hashes.size).toBeGreaterThan(SEEDS * (kind === 'scripture_study' ? 0.5 : 0.9));
  });

  it.each(PLAYABLE_KINDS)('%s: resolve_minigame applies the same result twice', (kind) => {
    const run = reseeded(pendingRun(kind), `resolve-${kind}`);
    const p = played(run, 'perfect');
    const cmd = { type: 'resolve_minigame', inputs: p.inputs, endTick: p.endTick } as const;
    const a = reduce(run, cmd, content);
    const b = reduce(cloneJson(run), cloneJson(cmd), content);
    expect(a.events.find((e) => e.type === 'denied')).toBeUndefined();
    expect(a.run.pending).toBeNull();
    expect(stateHash(a.run)).toBe(stateHash(b.run));
    expect(a.events).toEqual(b.events);
  });
});
