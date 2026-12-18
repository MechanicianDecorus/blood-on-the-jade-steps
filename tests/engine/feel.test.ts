/**
 * M3 gate (docs/08, docs/05 §9 "feel"): the pure battle-feel modules. The
 * hit-stop clock holds for 90 / 140 (+50 heavy) ms and then catches up at
 * 1.15× without drift; trauma shake is bounded and decays; the beat
 * choreographer turns a counter into the counter shot, a 140 ms stop and a 反
 * pop, a posture break into 崩, and a backlash on the hero into the red
 * vignette; the stage director fires beats on the stopped clock.
 */
import { describe, expect, it } from 'vitest';
import type { BattleEvent, CombatantId, IntentClass, Side } from '../../src/core/schema';
import { choreograph, choreographyLength, TIMING, type Beat, type BeatContext } from '../../src/engine/feel/beats';
import { CATCH_UP_RATE, HIT_STOP_MS, advanceFeelClock, createFeelClock, hitStop, stopped } from '../../src/engine/feel/clock';
import { actorOverride, createStageDirector, enqueueBeats, resetStage, tickStage } from '../../src/engine/feel/director';
import { SHAKE_MAX, addTrauma, decayTrauma, shake } from '../../src/engine/feel/trauma';

const HERO = 'cbt.hero' as CombatantId;
const FOE = 'cbt.foe' as CombatantId;

function ctx(shown: Partial<Record<CombatantId, IntentClass>> = {}): BeatContext {
  const sides: Record<string, Side> = { [HERO]: 'allies', [FOE]: 'enemies' };
  return { sideOf: (id) => sides[id], shownClass: (id) => shown[id], protagonist: HERO };
}

const of = <K extends Beat['kind']>(beats: readonly Beat[], kind: K) => beats.filter((b): b is Extract<Beat, { kind: K }> => b.kind === kind);

describe('feel clock', () => {
  it('holds for the stop, then repays it at 1.15× with no drift', () => {
    expect(HIT_STOP_MS).toEqual({ hit: 90, counter: 140, heavyExtra: 50 });
    const c = createFeelClock();
    hitStop(c, HIT_STOP_MS.counter);
    expect(stopped(c)).toBe(true);
    expect(advanceFeelClock(c, 0.1)).toBe(0);
    expect(advanceFeelClock(c, 0.04)).toBeCloseTo(0, 9);
    expect(stopped(c)).toBe(false);
    // Catching up: faster than real time until the 140 ms are repaid.
    expect(advanceFeelClock(c, 0.1)).toBeCloseTo(0.1 * CATCH_UP_RATE, 9);
    let real = 0.24;
    for (let i = 0; i < 180; i++) {
      advanceFeelClock(c, 1 / 60);
      real += 1 / 60;
    }
    expect(c.debt).toBe(0);
    expect(c.time).toBeCloseTo(real, 6);
  });

  it('overlapping stops do not add up: the longer one wins', () => {
    const c = createFeelClock();
    hitStop(c, 90);
    hitStop(c, 140);
    hitStop(c, 50);
    expect(c.stopLeft).toBeCloseTo(0.14, 9);
  });
});

describe('trauma shake', () => {
  it('is zero at rest, bounded by SHAKE_MAX and decays to nothing', () => {
    expect(shake(0, 1.3)).toEqual({ x: 0, y: 0, roll: 0 });
    let t = addTrauma(0, 0.9);
    t = addTrauma(t, 0.9);
    expect(t).toBe(1);
    for (let time = 0; time < 2; time += 0.013) {
      const s = shake(t, time);
      expect(Math.abs(s.x)).toBeLessThanOrEqual(SHAKE_MAX.offset + 1e-9);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(SHAKE_MAX.offset + 1e-9);
      expect(Math.abs(s.roll)).toBeLessThanOrEqual(SHAKE_MAX.roll + 1e-9);
    }
    expect(decayTrauma(t, 1)).toBeLessThan(t);
    expect(decayTrauma(t, 10)).toBe(0);
  });
});

describe('beat choreography', () => {
  it('a Counter-Art cuts to the counter shot with a 140 ms stop, vermilion sparks and 反', () => {
    const events: BattleEvent[] = [
      { kind: 'intent_executed', actor: FOE, intent: 'intent.x' as never },
      { kind: 'counter', defender: HERO, attacker: FOE, stance: 'guard', outcome: 'counter' },
      { kind: 'damage', target: FOE, amount: 12, posture: 10, element: 'none' },
    ];
    const beats = choreograph(events, ctx({ [FOE]: 'heavy' }));
    const impact = TIMING.windup;
    expect(of(beats, 'shot')).toEqual([{ at: impact, kind: 'shot', shot: 'counter', seconds: TIMING.counterShot, focus: FOE }]);
    // The counter's own stop replaces the blow's.
    expect(of(beats, 'hitstop')).toEqual([{ at: impact, kind: 'hitstop', ms: HIT_STOP_MS.counter }]);
    expect(of(beats, 'sparks').some((b) => b.palette === 'vermilion' && b.target === HERO)).toBe(true);
    expect(of(beats, 'pop').map((p) => p.text)).toEqual(['反', '12']);
    // The enemy lunges right (toward the allies).
    expect(of(beats, 'anim')[0]).toMatchObject({ actor: FOE, anim: 'attack', lunge: 1 });
    expect(choreographyLength(beats)).toBeGreaterThanOrEqual(impact + TIMING.counterShot);
  });

  it('a landed heavy blow stops 140 ms; a light one 90 ms; posture-only hits pop gold', () => {
    const blow = (shown: IntentClass): Beat[] =>
      choreograph(
        [
          { kind: 'intent_executed', actor: FOE, intent: 'intent.x' as never },
          { kind: 'damage', target: HERO, amount: 20, posture: 8, element: 'none' },
          { kind: 'damage', target: HERO, amount: 0, posture: 6, element: 'none' },
        ],
        ctx({ [FOE]: shown }),
      );
    expect(of(blow('heavy'), 'hitstop').map((b) => b.ms)).toEqual([HIT_STOP_MS.hit + HIT_STOP_MS.heavyExtra, HIT_STOP_MS.hit + HIT_STOP_MS.heavyExtra]);
    const light = blow('strike');
    expect(of(light, 'hitstop').map((b) => b.ms)).toEqual([HIT_STOP_MS.hit, HIT_STOP_MS.hit]);
    expect(of(light, 'pop').map((p) => [p.text, p.tone])).toEqual([
      ['20', 'damage'],
      ['势−6', 'posture'],
    ]);
    // Multi-hit blows land a gap apart.
    const hurts = of(light, 'anim').filter((a) => a.anim === 'hurt');
    expect((hurts[1]?.at ?? 0) - (hurts[0]?.at ?? 0)).toBeCloseTo(TIMING.gap, 9);
  });

  it('a posture break staggers with 崩; a backlash on the hero bleeds in the vignette', () => {
    const beats = choreograph(
      [
        { kind: 'basic_attack', actor: HERO, target: FOE },
        { kind: 'damage', target: FOE, amount: 9, posture: 30, element: 'none' },
        { kind: 'posture_broken', target: FOE },
        { kind: 'stance_shifted', actor: HERO, stance: 'sword', backlash: 7 },
      ],
      ctx(),
    );
    expect(of(beats, 'anim')[0]).toMatchObject({ actor: HERO, lunge: -1 });
    expect(of(beats, 'pop').map((p) => p.text)).toContain('崩');
    expect(of(beats, 'shudder')).toHaveLength(1);
    expect(of(beats, 'vignette')).toHaveLength(1);
    // Beats come sorted by time.
    for (let i = 1; i < beats.length; i++) expect(beats[i]!.at).toBeGreaterThanOrEqual(beats[i - 1]!.at);
    // A backlash on an enemy does not redden the player's screen.
    const theirs = choreograph([{ kind: 'backlash', target: FOE, amount: 5 }], ctx());
    expect(of(theirs, 'vignette')).toHaveLength(0);
  });
});

describe('stage director', () => {
  it('fires beats in order on its clock and holds the clock on a hit-stop', () => {
    const d = createStageDirector();
    const beats = choreograph(
      [
        { kind: 'basic_attack', actor: HERO, target: FOE },
        { kind: 'damage', target: FOE, amount: 9, posture: 4, element: 'none' },
        { kind: 'defeated', target: FOE },
      ],
      ctx(),
    );
    enqueueBeats(d, beats, choreographyLength(beats));
    const fired: Beat['kind'][] = [];
    let lunged = 0;
    for (let i = 0; i < 12; i++) {
      fired.push(...tickStage(d, 1 / 60).map((b) => b.kind));
      lunged = Math.min(lunged, actorOverride(d, HERO, -1).dx);
    }
    expect(fired[0]).toBe('anim');
    expect(lunged).toBeLessThan(-0.3);
    // Reach the impact: the stop holds the clock still.
    while (!fired.includes('hitstop')) fired.push(...tickStage(d, 1 / 60).map((b) => b.kind));
    const held = d.clock.time;
    tickStage(d, 0.05);
    expect(d.clock.time).toBe(held);
    expect(actorOverride(d, FOE, 1).flash).toBeGreaterThan(0.5);
    for (let i = 0; i < 120; i++) tickStage(d, 1 / 60);
    expect(d.queue).toHaveLength(0);
    expect(actorOverride(d, FOE, 1).opacity).toBe(0);
    resetStage(d);
    expect(actorOverride(d, FOE, 1).opacity).toBe(1);
  });

  it('queues a second batch after the first, but never more than the backlog behind', () => {
    const d = createStageDirector();
    enqueueBeats(d, [{ at: 0, kind: 'trauma', amount: 0.2 }], 5);
    enqueueBeats(d, [{ at: 0, kind: 'trauma', amount: 0.2 }], 1);
    expect(d.queue[1]!.at).toBeGreaterThan(0);
    expect(d.queue[1]!.at).toBeLessThanOrEqual(1.2);
  });
});
