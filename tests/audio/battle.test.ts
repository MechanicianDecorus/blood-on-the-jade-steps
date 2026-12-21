/**
 * M3 gate (docs/08, docs/02 §10): battle sound. The strike patches (parry
 * clang, Qi burst, talisman ignition, impact, war drum) render bounded,
 * deterministic, decaying buffers; the cue table answers a counter with a
 * clang, a landed blow with an impact, an elemental blow with a Qi burst and a
 * talisman with an ignition, timed to the stage's beats and held back by the
 * same hit-stops; tension rises as the hero bleeds and a heavy blow comes in.
 */
import { describe, expect, it } from 'vitest';
import { STRIKE_SECONDS, renderStrike, type StrikePatch } from '../../src/audio/patches/strike';
import { BATTLE_STOPS, BATTLE_TIMING, TELL_GAIN, battleCues, battleTension, stageToReal, type BattleSoundContext } from '../../src/audio/score/battle';
import { composePhrase, scoreRng } from '../../src/audio/score/compose';
import { cuesFor, presentationRng } from '../../src/audio/score/cues';
import { arrange } from '../../src/audio/score/tension';
import { applyEffects } from '../../src/core/rules/effects';
import { perceiveBattle, type PerceivedBattle } from '../../src/core/scrutiny/perceiveBattle';
import type { BattleEvent, CombatantId } from '../../src/core/schema';
import { TIMING } from '../../src/engine/feel/beats';
import { CATCH_UP_RATE, HIT_STOP_MS, advanceFeelClock, createFeelClock, hitStop } from '../../src/engine/feel/clock';
import { content, deepFreeze, draftOf, newRun } from '../helpers/run';

const SR = 44100;
const HERO = 'cbt.hero' as CombatantId;
const FOE = 'cbt.foe' as CombatantId;
const ctx = (heavy = false): BattleSoundContext => ({ sideOf: (id) => (id === HERO ? 'allies' : id === FOE ? 'enemies' : undefined), heavy: () => heavy });

function rms(x: Float32Array, from: number, to: number): number {
  let s = 0;
  for (let i = from; i < to; i++) s += (x[i] ?? 0) ** 2;
  return Math.sqrt(s / Math.max(1, to - from));
}

describe('strike patches', () => {
  const PATCHES: StrikePatch[] = ['clang', 'qi', 'ignite', 'impact', 'drum'];

  it('render bounded, finite, click-free buffers of their own length, peaking at 0.9', () => {
    for (const patch of PATCHES) {
      const x = renderStrike({ patch, sampleRate: SR });
      expect(x.length, patch).toBe(Math.round(STRIKE_SECONDS[patch] * SR));
      expect(x.every(Number.isFinite), patch).toBe(true);
      let peak = 0;
      for (const v of x) peak = Math.max(peak, Math.abs(v));
      expect(peak, patch).toBeCloseTo(0.9, 5);
      expect(Math.abs(x[0] ?? 1), patch).toBeLessThan(0.01);
    }
  });

  it('are deterministic per seed and decay', () => {
    for (const patch of PATCHES) {
      const a = renderStrike({ patch, sampleRate: SR, seed: 3 });
      expect(renderStrike({ patch, sampleRate: SR, seed: 3 }), patch).toEqual(a);
      const n = a.length;
      expect(rms(a, Math.round(n * 0.85), n), patch).toBeLessThan(rms(a, 0, Math.round(n * 0.25)) * 0.5);
    }
  });
});

describe('battle cues', () => {
  it('mirror the stage choreography timing and hit-stop clock', () => {
    expect(BATTLE_TIMING).toEqual(TIMING);
    expect({ hit: BATTLE_STOPS.hit * 1000, counter: BATTLE_STOPS.counter * 1000, heavyExtra: BATTLE_STOPS.heavyExtra * 1000 }).toEqual(HIT_STOP_MS);
    expect(BATTLE_STOPS.catchUp).toBe(CATCH_UP_RATE);
  });

  it('stageToReal agrees with the stage clock across stops', () => {
    const stops = [
      { at: 0.2, seconds: 0.14 },
      { at: 0.28, seconds: 0.09 },
      { at: 0.28, seconds: 0.05 },
    ];
    for (const at of [0.1, 0.2, 0.25, 0.28, 0.5, 1, 3]) {
      // Run the real clock at 1 ms steps, applying each stop when it is reached.
      const c = createFeelClock();
      const pending = [...stops];
      let real = 0;
      while (c.time < at - 1e-9) {
        for (const s of pending.filter((p) => p.at <= c.time + 1e-9)) {
          hitStop(c, s.seconds * 1000);
          pending.splice(pending.indexOf(s), 1);
        }
        advanceFeelClock(c, 0.001);
        real += 0.001;
      }
      expect(stageToReal(stops, at), `at ${at}`).toBeCloseTo(real, 2);
    }
    expect(stageToReal([], 0.7)).toBeCloseTo(0.7, 12);
  });

  it('a Counter-Art clangs with its blow at the impact; a second hit waits out the 140 ms stop', () => {
    const events: BattleEvent[] = [
      { kind: 'intent_executed', actor: FOE, intent: 'intent.x' as never },
      { kind: 'counter', defender: HERO, attacker: FOE, stance: 'guard', outcome: 'counter' },
      { kind: 'damage', target: FOE, amount: 14, posture: 12, element: 'none' },
      { kind: 'damage', target: FOE, amount: 6, posture: 4, element: 'none' },
    ];
    const cues = battleCues(events, ctx(true));
    expect(cues.find((c) => c.patch === 'clang')).toMatchObject({ delay: BATTLE_TIMING.windup, pan: 0.45 });
    const impacts = cues.filter((c) => c.patch === 'impact');
    expect(impacts.map((c) => c.pan)).toEqual([-0.45, -0.45]);
    expect(impacts[0]?.delay).toBe(BATTLE_TIMING.windup);
    // The clock holds 140 ms, then covers the 80 ms gap at 1.15×.
    expect(impacts[1]?.delay).toBeCloseTo(BATTLE_TIMING.windup + BATTLE_STOPS.counter + BATTLE_TIMING.gap / BATTLE_STOPS.catchUp, 3);
  });

  it('elemental blows add a Qi burst, talismans ignite, mitigations ring dull', () => {
    const fire = battleCues(
      [
        { kind: 'basic_attack', actor: HERO, target: FOE },
        { kind: 'damage', target: FOE, amount: 9, posture: 4, element: 'fire' },
      ],
      ctx(),
    );
    expect(fire.map((c) => c.patch).sort()).toEqual(['impact', 'qi']);
    const talisman = battleCues([{ kind: 'item_used', actor: HERO, item: 'item.x' as never }], ctx());
    expect(talisman.map((c) => c.patch)).toEqual(['ignite']);
    const mitigated = battleCues(
      [
        { kind: 'intent_executed', actor: FOE, intent: 'intent.x' as never },
        { kind: 'counter', defender: HERO, attacker: FOE, stance: 'evade', outcome: 'mitigate' },
      ],
      ctx(),
    );
    expect(mitigated[0]).toMatchObject({ patch: 'clang' });
    expect(mitigated[0]!.gain).toBeLessThan(0.5);
    expect(battleCues([{ kind: 'waited', actor: HERO }], ctx())).toEqual([]);
  });

  it('a battle opens on a low gong and ends by outcome', () => {
    const rand = presentationRng(1);
    expect(cuesFor({ type: 'battle_started', encounter: 'enc.spar_zhao', arena: 'arena.stone_ring' }, 'dawn', rand)[0]).toMatchObject({ patch: 'bowl', delay: 0 });
    expect(cuesFor({ type: 'battle_ended', outcome: 'victory' }, 'dawn', rand).length).toBeGreaterThan(3);
    expect(cuesFor({ type: 'battle_ended', outcome: 'defeat' }, 'dawn', rand)).toEqual([expect.objectContaining({ patch: 'bowl' })]);
    expect(cuesFor({ type: 'battle_ended', outcome: 'fled' }, 'dawn', rand).every((c) => c.patch === 'guzheng')).toBe(true);
  });
});

describe('battle tension', () => {
  function spar(): PerceivedBattle {
    const r = applyEffects(deepFreeze(draftOf(newRun({ seed: 'jade-0001' }))), [{ kind: 'start_battle', encounter: 'enc.spar_zhao' }], content);
    return perceiveBattle(r.run, content)!;
  }

  it('rises as the hero bleeds and when a heavy blow is aimed at them', () => {
    const b = spar();
    const calm = battleTension(b);
    expect(calm).toBeGreaterThan(0);
    expect(calm).toBeLessThan(0.6);
    const hurt: PerceivedBattle = { ...b, combatants: b.combatants.map((c) => (c.kind === 'protagonist' ? { ...c, hp: Math.round(c.stats.maxHp * 0.15) } : c)) };
    expect(battleTension(hurt)).toBeGreaterThan(calm + 0.3);
    const hero = b.combatants.find((c) => c.kind === 'protagonist')!;
    const foe = b.combatants.find((c) => c.side === 'enemies')!;
    const telegraph = { shown: 'intent.x' as never, name: 'Cleave', class: 'heavy' as const, telegraph: '', targets: [hero.id], chargeLeft: 0, interruptible: false, vsStance: {} as never };
    const menaced: PerceivedBattle = { ...b, combatants: b.combatants.map((c) => (c.id === foe.id ? { ...c, telegraph } : { ...c, telegraph: c.side === 'enemies' ? null : c.telegraph })) };
    expect(battleTension(menaced)).toBeGreaterThan(battleTension({ ...menaced, combatants: menaced.combatants.map((c) => ({ ...c, telegraph: null })) }));
    for (const v of [calm, battleTension(hurt), battleTension(menaced)]) expect(v).toBeLessThanOrEqual(1);
  });

  it('the battle score drums harder as tension rises (ghost notes from intensity 0.6)', () => {
    const arr = arrange(3, 'night', 'danger', 'battle');
    const drums = (intensity: number) => composePhrase(arr, 0, scoreRng('jade-0001', 3), intensity).events.filter((e) => e.voice === 'drum');
    expect(drums(0.9).length).toBeGreaterThan(drums(0.2).length);
    expect(Math.max(...drums(0.9).map((e) => e.gain))).toBeGreaterThan(Math.max(...drums(0.2).map((e) => e.gain)));
  });
});

describe('the phantom tell and reduced-motion timing (M8, docs/02 §10.4)', () => {
  const PHANTOM = 'intent.lunge' as never;
  const REAL = 'intent.guard' as never;
  const declare = (actor: CombatantId, shown: never): BattleEvent => ({ kind: 'intent_declared', actor, shown });
  const haunted = (tell: (actor: CombatantId, shown: unknown) => boolean): BattleSoundContext => ({ ...ctx(), tell });

  it('a declared phantom rings one quiet reversed bell; real telegraphs and no context ring nothing', () => {
    const tells = battleCues([declare(FOE, PHANTOM)], haunted((_, shown) => shown === PHANTOM)).filter((c) => c.patch === 'tell');
    expect(tells).toHaveLength(1);
    expect(tells[0]).toMatchObject({ delay: 0, pan: -0.45 });
    expect(tells[0]!.gain).toBe(TELL_GAIN);
    expect(TELL_GAIN).toBeLessThan(0.3);
    expect(battleCues([declare(FOE, REAL)], haunted((_, shown) => shown === PHANTOM))).toEqual([]);
    expect(battleCues([declare(FOE, PHANTOM)], ctx())).toEqual([]);
  });

  it("only an actor's standing (last) declaration in a batch can ring", () => {
    const cues = battleCues(
      [declare(FOE, PHANTOM), { kind: 'intent_executed', actor: FOE, intent: PHANTOM }, declare(FOE, REAL)],
      haunted((_, shown) => shown === PHANTOM),
    );
    expect(cues.filter((c) => c.patch === 'tell')).toEqual([]);
  });

  it('reduced motion halves every hit-stop, and the cues follow the stage', () => {
    const blows: BattleEvent[] = [
      { kind: 'intent_executed', actor: FOE, intent: REAL },
      { kind: 'counter', defender: HERO, attacker: FOE, stance: 'guard', outcome: 'counter' },
      { kind: 'damage', target: FOE, amount: 14, posture: 12, element: 'none' },
      { kind: 'damage', target: FOE, amount: 6, posture: 4, element: 'none' },
    ];
    const second = (stopScale: number) => battleCues(blows, { ...ctx(true), stopScale }).filter((c) => c.patch === 'impact')[1]!.delay;
    expect(second(1)).toBeCloseTo(BATTLE_TIMING.windup + BATTLE_STOPS.counter + BATTLE_TIMING.gap / BATTLE_STOPS.catchUp, 3);
    expect(second(0.5)).toBeCloseTo(BATTLE_TIMING.windup + BATTLE_STOPS.counter * 0.5 + BATTLE_TIMING.gap / BATTLE_STOPS.catchUp, 3);
  });
});
