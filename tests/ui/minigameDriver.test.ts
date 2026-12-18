/**
 * The minigame half of the State Bridge (ui/bridge/minigame.ts, docs/08 M4,
 * risk R3): the driver opens the pending session, stamps queued key changes
 * with the tick that consumes them, and resolves with exactly the log it
 * simulated, so the session hash the UI saw equals core's replay of the log.
 */
import { describe, expect, it } from 'vitest';
import { replaySession, sessionClock, sessionHash } from '../../src/core/minigames/session';
import { devStartMinigame, DEV_MINIGAMES, type DevMinigame } from '../../src/core/run/devTools';
import { createMinigameDriver } from '../../src/ui/bridge/minigame';
import { memoryStore } from '../../src/ui/bridge/storage';
import { selectPerceivedSession } from '../../src/ui/bridge/selectors';
import { devCreation } from '../../src/ui/devRun';
import { accumulate, MAX_STEPS_PER_FRAME, STEP_SECONDS } from '../../src/ui/minigames/fixedStep';
import { createGameStore } from '../../src/ui/store';
import { makePlayer } from '../../tools/lib/players';
import { Rng } from '../../src/core/rng/prng';
import { content } from '../helpers/run';

function setup(kind: DevMinigame | null = 'qi_gathering') {
  const game = createGameStore({ content, storage: memoryStore() });
  game.getState().newRun(devCreation('jade-0001'));
  if (kind) game.getState().devPatch((run) => devStartMinigame(run, kind, 1, content));
  const driver = createMinigameDriver(game, content);
  game.subscribe(() => driver.getState().sync());
  driver.getState().sync();
  return { game, driver };
}

describe('minigame driver', () => {
  it('opens the pending session and closes when there is none', () => {
    const { driver } = setup();
    expect(driver.getState().session?.kind).toBe('qi_gathering');
    expect(setup(null).driver.getState().session).toBeNull();
  });

  it('stamps key changes with the tick that consumes them; repeats and same-tick reversals wait', () => {
    const { driver } = setup();
    const d = () => driver.getState();
    d().tick();
    d().tick();
    d().press('breath');
    d().press('breath'); // key repeat: ignored
    d().release('breath'); // same key, same tick: waits a tick
    d().tick();
    d().tick();
    expect(d().log).toEqual([
      { kind: 'press', key: 'breath', tick: 2 },
      { kind: 'release', key: 'breath', tick: 3 },
    ]);
    expect(d().queued).toEqual([]);
  });

  it.each(DEV_MINIGAMES)('%s: a played session resolves with the hash core replays (R3)', (kind) => {
    const { game, driver } = setup(kind);
    const run = game.getState().run;
    if (!run) throw new Error('no run');
    const player = makePlayer('perfect', Rng.fromSeed('driver'));
    const d = () => driver.getState();
    for (let guard = 0; guard < 40_000 && !d().outcome; guard++) {
      const view = selectPerceivedSession(d().session, game.getState().run);
      if (!view) break;
      for (const act of player(view)) {
        if (act.kind === 'press') d().press(act.key);
        else if (act.kind === 'release') d().release(act.key);
        else d().move(act);
      }
      if (d().session?.family === 'timing') d().tick();
      // The cauldron's keys are momentary: a hand lets go of the key the player only taps.
      if (kind === 'pill_refining') for (const k of d().down) d().release(k);
    }
    const s = d();
    expect(s.outcome?.grade).toBe('S');
    expect(s.error).toBeNull();
    const replayed = replaySession(run, content, s.log, s.endTick);
    if (typeof replayed === 'string') throw new Error(replayed);
    expect(sessionHash(replayed.session)).toBe(s.hash);
    expect(replayed.result.score).toBe(s.outcome?.score);
    expect(game.getState().lastEvents).toEqual(s.outcome?.events);
    // The result screen stays until dismissed, then the driver follows the run again.
    expect(game.getState().run?.pending).toBeNull();
    d().dismiss();
    expect(d().session).toBeNull();
  });

  it('abandoning resolves where the session stands (graded F) and replays to the same hash', () => {
    const { game, driver } = setup('body_tempering');
    const run = game.getState().run;
    if (!run) throw new Error('no run');
    for (let i = 0; i < 200; i++) driver.getState().tick();
    driver.getState().abandon();
    const s = driver.getState();
    expect(s.outcome?.grade).toBe('F');
    expect(s.endTick).toBe(200);
    const replayed = replaySession(run, content, s.log, s.endTick);
    if (typeof replayed === 'string') throw new Error(replayed);
    expect(sessionHash(replayed.session)).toBe(s.hash);
    expect(sessionClock(replayed.session)).toBeGreaterThanOrEqual(200);
  });

  it('a refused Practiced Routine leaves the session playing, with a notice', () => {
    const { driver } = setup();
    driver.getState().autoResolve();
    expect(driver.getState().outcome).toBeNull();
    expect(driver.getState().session).not.toBeNull();
    expect(driver.getState().notice).toMatch(/not yet a practiced routine/);
  });

  it('the Practiced Routine resolves at C once the tier is practiced', () => {
    const { game, driver } = setup(null);
    game.getState().devPatch((run) => {
      const r = devStartMinigame(run, 'qi_gathering', 1, content);
      if (r.ok) r.run.stats.practiced.qi_gathering = 1;
      return r;
    });
    driver.getState().autoResolve();
    expect(driver.getState().outcome).toMatchObject({ grade: 'C', auto: true });
  });
});

describe('fixed step', () => {
  it('turns wall time into whole ticks and clamps stalls', () => {
    expect(accumulate(0, STEP_SECONDS)).toEqual({ steps: 1, carry: expect.closeTo(0, 9) });
    expect(accumulate(0, STEP_SECONDS / 2)).toEqual({ steps: 0, carry: STEP_SECONDS / 2 });
    const a = accumulate(0, STEP_SECONDS / 2);
    expect(accumulate(a.carry, STEP_SECONDS / 2).steps).toBe(1);
    expect(accumulate(0, 5).steps).toBe(MAX_STEPS_PER_FRAME);
    expect(accumulate(0, 5).carry).toBeLessThanOrEqual(STEP_SECONDS);
    expect(accumulate(0, -1)).toEqual({ steps: 0, carry: 0 });
    // A 60 Hz display runs one tick per frame over a second, give or take float drift.
    let carry = 0;
    let steps = 0;
    for (let f = 0; f < 60; f++) {
      const r = accumulate(carry, 1 / 60);
      carry = r.carry;
      steps += r.steps;
    }
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });
});
