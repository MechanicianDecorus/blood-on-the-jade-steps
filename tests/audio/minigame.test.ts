/**
 * Minigame sound (docs/02 §10, docs/08 M4): the craft patches render bounded,
 * decaying, deterministic buffers, and the cue map turns perceived session
 * frames into crackle, hiss, blowout, breath chimes and bamboo ticks.
 */
import { describe, expect, it } from 'vitest';
import { CRAFT_PATCHES, CRAFT_SECONDS, renderCraft } from '../../src/audio/patches/craft';
import { CRACKLE_EVERY, minigameCues } from '../../src/audio/score/minigame';
import { stepSession, type MinigameSession } from '../../src/core/minigames/session';
import { openSession } from '../../src/core/minigames/session';
import { perceiveSession, type PerceivedSession } from '../../src/core/scrutiny/perceiveMinigame';
import { devStartMinigame, type DevMinigame } from '../../src/core/run/devTools';
import type { RunSaveState } from '../../src/core/schema';
import { content, newRun } from '../helpers/run';

const SR = 44100;

function opened(kind: DevMinigame): { run: RunSaveState; session: MinigameSession } {
  const r = devStartMinigame(newRun(), kind, 1, content);
  if (!r.ok) throw new Error(r.reason);
  const session = openSession(r.run, content);
  if (typeof session === 'string') throw new Error(session);
  return { run: r.run, session };
}

describe('craft patches', () => {
  it.each(CRAFT_PATCHES)('%s renders a bounded, decaying, deterministic buffer', (patch) => {
    const a = renderCraft({ patch, sampleRate: SR });
    expect(a.length).toBe(Math.round(CRAFT_SECONDS[patch] * SR));
    let peak = 0;
    for (const s of a) {
      expect(Number.isFinite(s)).toBe(true);
      peak = Math.max(peak, Math.abs(s));
    }
    expect(peak).toBeCloseTo(0.9, 5);
    const tail = a.subarray(Math.floor(a.length * 0.9));
    expect(Math.max(...Array.from(tail, Math.abs))).toBeLessThan(0.5);
    expect(renderCraft({ patch, sampleRate: SR })).toEqual(a);
  });
});

describe('minigame cues', () => {
  it('a harmonious breath chimes; a discordant one knocks', () => {
    const { run, session } = opened('qi_gathering');
    let s = session;
    const first = perceiveSession(s, run, content);
    if (first.kind !== 'qi_gathering') throw new Error('not qi');
    const trough = first.events.find((e) => e.kind === 'trough')?.tick ?? 0;
    const crest = first.events.find((e) => e.kind === 'crest' && e.tick > trough)?.tick ?? 0;
    const script = new Map([
      [2, { kind: 'press', key: 'breath' }],
      [3, { kind: 'release', key: 'breath' }],
      [trough, { kind: 'press', key: 'breath' }],
      [crest, { kind: 'release', key: 'breath' }],
    ] as const);
    const frames: PerceivedSession[] = [first];
    for (let t = 0; t <= crest; t++) {
      const k = script.get(t);
      s = stepSession(s, k ? [{ ...k, tick: t }] : []);
      frames.push(perceiveSession(s, run, content));
    }
    const cues = frames.slice(1).flatMap((f, i) => minigameCues(frames[i] ?? null, f));
    expect(cues.map((c) => `${c.patch}@${c.pitch}`)).toEqual(['tick@0.55', 'tick@0.55', 'chime@1', 'chime@0.75']);
    // An unchanged frame is silent.
    const last = frames.at(-1) as PerceivedSession;
    expect(minigameCues(last, last)).toEqual([]);
  });

  it('the cauldron crackles on its beat while the fire burns, and a blowout roars', () => {
    const { run, session } = opened('pill_refining');
    let s = session;
    let prev = perceiveSession(s, run, content);
    const patches: string[] = [];
    for (let t = 0; t < 400 && !perceiveSession(s, run, content).done; t++) {
      // A steady hand for 200 ticks, then the bellows worked without pause.
      s = stepSession(s, t % 8 === 0 || t > 200 ? [{ kind: 'press', key: 'bellows', tick: t }] : []);
      const next = perceiveSession(s, run, content);
      patches.push(...minigameCues(prev, next).map((c) => c.patch));
      prev = next;
    }
    expect(patches).toContain('crackle');
    expect(patches.filter((p) => p === 'blowout')).toHaveLength(1);
    expect(CRACKLE_EVERY).toBeGreaterThan(1);
  });

  it('puzzle moves tick; a closed circuit and a solved lattice chime', () => {
    const { run, session } = opened('scripture_study');
    const before = perceiveSession(session, run, content);
    const s = stepSession(session, [{ kind: 'hint' }]);
    expect(minigameCues(before, perceiveSession(s, run, content)).map((c) => c.patch)).toEqual(['tick']);
    const shown = perceiveSession(s, run, content);
    if (shown.kind !== 'scripture_study') throw new Error('not scripture');
    expect(minigameCues(shown, { ...shown, outcome: 'solved' }).map((c) => c.patch)).toEqual(['chime']);
  });
});
