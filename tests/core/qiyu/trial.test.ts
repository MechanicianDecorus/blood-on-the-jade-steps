/**
 * The Mirror of the Drowned Moon (docs/04 §8.3, docs/08 M7 gate): the mirror
 * rule, double strokes 5–7, pass at mistakes = tolerance and fail at tolerance
 * + 1, the moonlight running out, clue bonuses, replay determinism, and the
 * whole trial through the reducer (commit → resolve → choose each reward).
 */
import { describe, expect, it } from 'vitest';
import { slotIndexOf } from '../../../src/core/calendar/time';
import {
  RIPPLE_TICKS,
  drawStrokes,
  initTrial,
  mirror,
  perceiveTrial,
  replayTrial,
  stepTrial,
  trialParams,
  trialResult,
  type TrialParams,
} from '../../../src/core/qiyu/trial';
import { reduce } from '../../../src/core/run/reduce';
import { applyEffects } from '../../../src/core/rules/effects';
import type { ClueId, RngState, RunSaveState } from '../../../src/core/schema';
import { stateHash } from '../../../src/core/util/json';
import { content, deepFreeze, draftOf, newRun } from '../../helpers/run';
import { playTrial, type StrokePlan } from '../../helpers/trial';

const MOON = content.qiyu.get('qiyu.drowned_moon');
const BASE = trialParams(MOON, ['clue.sweepers_lament', 'clue.pavilion_marginalia'], content);
const SEED: RngState = [11, 22, 33, 44];

describe('the mirror and the strokes', () => {
  it('swaps left and right; up and down are unchanged', () => {
    expect(mirror('left')).toBe('right');
    expect(mirror('right')).toBe('left');
    expect(mirror('up')).toBe('up');
    expect(mirror('down')).toBe('down');
  });

  it('draws seven strokes; strokes 5–7 are double strokes of two different directions', () => {
    for (let i = 1; i <= 50; i++) {
      const strokes = drawStrokes(BASE, [i, i * 7, i * 13, 99]);
      expect(strokes).toHaveLength(7);
      strokes.forEach((s, k) => {
        expect(s, `stroke ${k + 1}`).toHaveLength(k + 1 >= 5 ? 2 : 1);
        if (s.length === 2) expect(s[0]).not.toBe(s[1]);
      });
    }
    expect(drawStrokes(BASE, SEED)).toEqual(drawStrokes(BASE, SEED));
  });

  it('the base trial: 7 strokes, 40-tick show, 18-tick window, tolerance 1, 2,400 moonlight, no preview', () => {
    expect(BASE).toEqual({ strokes: 7, showTicks: 40, windowTicks: 18, tolerance: 1, moonlight: 2400, preview: 0, doubleFrom: 5, cloudTicks: 480 });
  });

  it('clues add their bonuses: stele +600 moonlight, scale +1 tolerance, ballad +1 preview', () => {
    const all = trialParams(MOON, MOON.clues, content);
    expect(all).toMatchObject({ tolerance: 2, moonlight: 3000, preview: 1 });
    expect(trialParams(MOON, ['clue.sweepers_lament', 'clue.silver_scale'], content)).toMatchObject({ tolerance: 2, moonlight: 2400, preview: 0 });
  });
});

describe('the verdict', () => {
  it('a mirrored log passes clean (S); its replay is the same trial, tick for tick', () => {
    const play = playTrial(BASE, SEED);
    expect(play.state.phase).toBe('passed');
    expect(play.state.results).toEqual(Array(7).fill('clean'));
    expect(trialResult(play.state)).toMatchObject({ kind: 'inheritance_trial', grade: 'S', score: 1, catastrophic: false });
    const replayed = replayTrial(BASE, SEED, play.log, play.endTick);
    expect(stateHash(replayed)).toBe(stateHash(play.state));
    // The same log from another seed is a different trial.
    expect(replayTrial(BASE, [5, 6, 7, 8], play.log, play.endTick).phase).not.toBe('passed');
  });

  it('passes with mistakes === tolerance (A); fails at tolerance + 1', () => {
    const one: StrokePlan[] = ['miss'];
    const pass = playTrial(BASE, SEED, one);
    expect(pass.state).toMatchObject({ phase: 'passed', mistakes: 1 });
    expect(trialResult(pass.state).grade).toBe('A');
    const fail = playTrial(BASE, SEED, ['miss', 'clean', 'miss']);
    expect(fail.state).toMatchObject({ phase: 'failed', mistakes: 2, failCause: 'mistakes' });
    expect(fail.state.results).toEqual(['miss', 'clean', 'miss']);
    expect(trialResult(fail.state)).toMatchObject({ grade: 'F', catastrophic: true });
    // The silver scale's extra tolerance carries the same log through.
    const scaled = { ...BASE, tolerance: 2 };
    expect(playTrial(scaled, SEED, ['miss', 'clean', 'miss']).state.phase).toBe('passed');
  });

  it('classifies mistakes: a miss, a wrong direction, an un-mirrored answer, half a double stroke', () => {
    const strokes = drawStrokes(BASE, SEED);
    const lr = strokes.findIndex((s) => s[0] === 'left' || s[0] === 'right');
    expect(lr).toBeGreaterThanOrEqual(0);
    const plans: StrokePlan[] = Array(7).fill('clean');
    plans[lr] = 'unmirrored';
    const tolerant = { ...BASE, tolerance: 9 };
    expect(playTrial(tolerant, SEED, plans).state.results[lr]).toBe('unmirrored');
    expect(playTrial(tolerant, SEED, ['wrong']).state.results[0]).toBe('wrong');
    const halves: StrokePlan[] = ['clean', 'clean', 'clean', 'clean', 'half'];
    expect(playTrial(tolerant, SEED, halves).state.results[4]).toBe('miss'); // a double stroke needs both inputs
  });

  it('every mistake clouds the moon by cloudTicks', () => {
    const tolerant = { ...BASE, tolerance: 9 };
    const clean = playTrial(tolerant, SEED);
    const twice = playTrial(tolerant, SEED, ['wrong', 'wrong']);
    // A wrong press ends its window on the same tick a right one would: only the clouds differ.
    expect(twice.state.tick).toBe(clean.state.tick);
    expect(clean.state.moonlight - twice.state.moonlight).toBe(2 * BASE.cloudTicks);
    expect(twice.state.mistakes).toBe(2);
  });

  it('fails when the moonlight reaches 0: waiting too long at the bank', () => {
    const idle = playTrial(BASE, SEED, [], { waitTicks: 99_999 });
    expect(idle.state).toMatchObject({ phase: 'failed', failCause: 'moonlight', moonlight: 0, tick: BASE.moonlight });
    // Dawdling then playing clean: the moon sets before the seventh stroke.
    const slow = playTrial(BASE, SEED, [], { waitTicks: 2000 });
    expect(slow.state).toMatchObject({ phase: 'failed', failCause: 'moonlight' });
    // The stele's +600 buys that time back.
    expect(playTrial({ ...BASE, moonlight: BASE.moonlight + 600 }, SEED, [], { waitTicks: 2000 }).state.phase).toBe('passed');
  });

  it('presses outside the answer window are ignored; an abort abandons', () => {
    let s = initTrial(BASE, SEED);
    s = stepTrial(s, [{ kind: 'press', key: 'left', tick: 0 }]);
    expect(s).toMatchObject({ phase: 'still', mistakes: 0, results: [] });
    s = stepTrial(s, [{ kind: 'press', key: 'confirm', tick: 1 }]);
    s = stepTrial(s, [{ kind: 'press', key: 'up', tick: 2 }]); // during the show
    expect(s).toMatchObject({ phase: 'show', mistakes: 0 });
    expect(stepTrial(s, [{ kind: 'abort' }]).phase).toBe('abandoned');
    expect(trialResult(stepTrial(s, [{ kind: 'abort' }])).grade).toBe('F');
    // A log that stops early replays as abandoned.
    expect(replayTrial(BASE, SEED, [{ kind: 'press', key: 'confirm', tick: 0 }], 30).phase).toBe('abandoned');
  });

  it('the perceived trial shows only the stroke on the water, and the next one with the ballad', () => {
    let s = initTrial(BASE, SEED);
    expect(perceiveTrial(s).current).toBeNull();
    s = stepTrial(s, [{ kind: 'press', key: 'confirm', tick: 0 }]);
    for (let i = 0; i < BASE.showTicks; i++) s = stepTrial(s, []);
    expect(s.phase).toBe('answer');
    const strokes = drawStrokes(BASE, SEED);
    expect(perceiveTrial(s)).toMatchObject({ phase: 'answer', current: strokes[0], next: null, stroke: 0, strokes: 7 });
    const ballad = { ...s, params: { ...s.params, preview: 1 } };
    expect(perceiveTrial(ballad).next).toEqual(strokes[1]);
    expect(RIPPLE_TICKS).toBeGreaterThan(0);
  });
});

// ── Through the reducer ──────────────────────────────────────────────────────
const ALL_CLUES: readonly ClueId[] = MOON.clues;

/** Kneeling at a found pool on Night 15, the trial pending. */
function kneeling(clues: readonly ClueId[] = ['clue.sweepers_lament', 'clue.stele_rubbing']): RunSaveState {
  const d = draftOf(newRun());
  d.calendar.slot = slotIndexOf(15, 'night');
  d.calendar.weather[14] = 'clear';
  d.world.clues = [...clues];
  d.world.qiyu[MOON.id] = 'triggered';
  d.world.location = { zone: 'zone.mountain_gate', tile: { x: 24, y: 3 }, facing: 'n' };
  const r = reduce(deepFreeze(d), { type: 'commit_qiyu', qiyu: MOON.id }, content);
  expect(r.run.pending?.kind).toBe('minigame');
  return r.run;
}

function params(run: RunSaveState): { params: TrialParams; seed: RngState } {
  const p = run.pending;
  if (p?.kind !== 'minigame') throw new Error('no trial pending');
  return { params: trialParams(MOON, run.world.clues, content), seed: p.seed };
}

function resolved(run: RunSaveState, plans: StrokePlan[] = []): ReturnType<typeof reduce> {
  const { params: tp, seed } = params(run);
  const play = playTrial(tp, seed, plans);
  return reduce(run, { type: 'resolve_minigame', inputs: play.log, endTick: play.endTick }, content);
}

describe('the Inheritance through the reducer', () => {
  it('the trial cannot be skipped by the Practiced Routine', () => {
    expect(reduce(kneeling(), { type: 'auto_resolve_minigame' }, content).events).toEqual([{ type: 'denied', reason: 'the Inheritance Trial cannot be skipped' }]);
  });

  it('passing opens the altar (the slot waits for the choice); failing darkens the pool with its backlash', () => {
    const run = kneeling();
    const pass = resolved(run);
    expect(pass.events).toContainEqual(expect.objectContaining({ type: 'minigame_resolved', minigame: 'inheritance_trial', grade: 'S' }));
    expect(pass.run.world.qiyu[MOON.id]).toBe('succeeded');
    expect(pass.run.pending).toEqual({ kind: 'inheritance_choice', qiyu: MOON.id });
    expect(pass.run.calendar.slot).toBe(run.calendar.slot);

    const fail = resolved(run, ['miss', 'miss']);
    expect(fail.run.world.qiyu[MOON.id]).toBe('failed');
    expect(fail.run.pending).toBeNull();
    expect(fail.run.calendar.slot).toBe(run.calendar.slot + 1);
    const a = fail.run.character.afflictions;
    const before = run.character.afflictions;
    expect(a.qiDeviation).toBe(before.qiDeviation + 1);
    expect(a.heartDemon).toBe(before.heartDemon + 1);
    expect(fail.run.character.meridians.pericardium).not.toBe('open');
  });

  it('the canon: learned with its three techniques, foundation steadied by 20, Heart Demon gains one lighter', () => {
    const d = draftOf(resolved(kneeling()).run);
    d.character.afflictions.foundationPurity = 70;
    const r = reduce(deepFreeze(d), { type: 'choose_inheritance', reward: 0 }, content);
    expect(r.events).toContainEqual({ type: 'inheritance', qiyu: MOON.id, reward: 0 });
    expect(r.run.pending).toBeNull();
    expect(r.run.calendar.slot).toBe(d.calendar.slot + 1);
    expect(r.run.character.manuals['manual.drowned_moon_canon']).toMatchObject({ mastery: 0, corrupted: false });
    const learned = r.run.character.techniques.map((t) => t.technique);
    expect(learned).toEqual(expect.arrayContaining(['tech.moon_sinking_palm', 'tech.tide_reversal_guard', 'tech.still_water_heart']));
    expect(r.run.character.afflictions.foundationPurity).toBe(90);
    // Still Water Heart, slotted: a +1 Heart Demon setback lands as nothing.
    const slotted = draftOf(r.run);
    slotted.character.loadout.stances.guard.passive = 'tech.still_water_heart';
    const hd = slotted.character.afflictions.heartDemon;
    const hit = applyEffects(slotted, [{ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'test' }], content).run;
    expect(hit.character.afflictions.heartDemon).toBe(hd);
    const two = applyEffects(slotted, [{ kind: 'setback', setback: 'heart_demon', amount: 2, cause: 'test' }], content).run;
    expect(two.character.afflictions.heartDemon).toBe(hd + 1);
  });

  it('the scabbard: given bound and worn in a free relic slot', () => {
    const r = reduce(resolved(kneeling()).run, { type: 'choose_inheritance', reward: 1 }, content);
    const inst = r.run.inventory.items.find((i) => i.def === 'item.relic_moon_drinking_scabbard');
    expect(inst).toMatchObject({ bound: true, provenance: { source: 'qiyu' } });
    expect(r.run.character.loadout.relics).toContain(inst!.id);
  });

  it('the forbidden art: learned, a Counter-Art in every empty stance', () => {
    const r = reduce(resolved(kneeling(ALL_CLUES)).run, { type: 'choose_inheritance', reward: 2 }, content);
    expect(r.run.character.techniques).toContainEqual({ technique: 'tech.reflected_moon_counter', corrupted: false });
    const arts = Object.values(r.run.character.loadout.stances).map((s) => s.counterArt);
    expect(arts).toContain('tech.reflected_moon_counter');
  });

  it('the altar refuses what it does not hold; the choice is made once', () => {
    const run = resolved(kneeling()).run;
    expect(reduce(run, { type: 'choose_inheritance', reward: 3 }, content).events[0]).toEqual({ type: 'denied', reason: 'the altar holds no such gift' });
    expect(reduce(run, { type: 'step', dir: 'n' }, content).events[0]).toEqual({ type: 'denied', reason: 'finish the current activity first' });
    const chosen = reduce(run, { type: 'choose_inheritance', reward: 0 }, content).run;
    expect(reduce(chosen, { type: 'choose_inheritance', reward: 1 }, content).events[0]).toEqual({ type: 'denied', reason: 'no inheritance is offered' });
    expect(reduce(chosen, { type: 'commit_qiyu', qiyu: MOON.id }, content).events[0]).toMatchObject({ type: 'denied' });
  });

  it('the whole trial replays: the same log gives the same run', () => {
    const run = kneeling(ALL_CLUES);
    expect(stateHash(resolved(run, ['miss']).run)).toBe(stateHash(resolved(run, ['miss']).run));
  });
});
