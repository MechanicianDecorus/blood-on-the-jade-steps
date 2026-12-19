/**
 * @module core/minigames/bodyTempering
 * Martial Forms 锻体 (docs/04 §4.2): prompt glyphs scroll to a strike line at
 * `bpm`. A tap wants `confirm` pressed on its beat; a hold wants `confirm`
 * pressed on its beat and kept down until it ends, while `left`/`right` counter
 * a drifting tension needle.
 *
 *   beats      one prompt per beat after a lead-in; a hold lasts 1½ beats and
 *              the next prompt waits two beats. The first prompt is a tap.
 *   judging    |press − beat| ≤ perfectWindow → perfect, ≤ goodWindow → good;
 *              an unpressed prompt past its window is a miss; releasing a hold
 *              more than goodWindow before its end is a miss.
 *   tension    during a hold the needle drifts by bias ± noise (both scaled by
 *              `tensionDriftPerTick`; the bias flips every BIAS_PERIOD ticks),
 *              and `left`/`right` push it back at COUNTER × drift. Beyond
 *              ±`tensionLimit` the muscle tears: the hold is a miss, injury +1,
 *              and a second tear strains a leg meridian.
 *   score      (perfect + 0.6 · good) ÷ beats.
 *   yield      temperingProgress {S 40, A 32, B 25, C 15, F 0} × Π yield; as the
 *              Martial Forms chore, merit (ChoreDef.merit × grade multiplier).
 */
import { Rng } from '../rng/prng.ts';
import type { BodyTemperingParams, ChoreId, Effect, Grade, Meridian, MinigameContext, RngState } from '../schema/index.ts';
import { LEG_MERIDIANS } from '../schema/index.ts';
import { clamp01, GRADE_YIELD, gradeFor, isAbort, pressed, released, routineScore, type MinigameSim } from './framework.ts';

export const TEMPERING_YIELD: Readonly<Record<Grade, number>> = { S: 40, A: 32, B: 25, C: 15, F: 0 };
export const TEMPERING_LEAD_IN = 90;
export const TEMPERING_TAIL = 45;
export const HOLD_BEATS = 1.5;
export const BIAS_PERIOD = 24;
export const COUNTER = 2.5;
export const GOOD_SHARE = 0.6;

export type PromptKind = 'tap' | 'hold';
export type Judgement = 'pending' | 'perfect' | 'good' | 'miss';

export interface TemperingPrompt {
  readonly tick: number;
  readonly kind: PromptKind;
  /** Tick a hold must be kept until (= tick for taps). */
  readonly end: number;
}

export interface BodyTemperingState {
  readonly params: BodyTemperingParams;
  readonly chore: ChoreId | null;
  readonly yieldMult: number;
  readonly rng: RngState;
  readonly interval: number;
  readonly prompts: readonly TemperingPrompt[];
  readonly judged: readonly Judgement[];
  readonly endTick: number;
  readonly tick: number;
  readonly confirmDown: boolean;
  readonly leftDown: boolean;
  readonly rightDown: boolean;
  /** The hold in progress: its prompt and the quality of its press. */
  readonly hold: { readonly prompt: number; readonly quality: 'perfect' | 'good' } | null;
  readonly tension: number;
  readonly bias: number;
  readonly tears: number;
  readonly tearMeridian: Meridian;
  /** The Assessment's final hold: scored for steps, pays no tempering and tears nothing. */
  readonly ascent: boolean;
  readonly lastJudged: { readonly prompt: number; readonly judgement: Judgement; readonly tick: number } | null;
  readonly aborted: boolean;
  readonly done: boolean;
}

function buildPrompts(p: BodyTemperingParams, rng: Rng, interval: number, ascent: boolean): TemperingPrompt[] {
  const out: TemperingPrompt[] = [];
  let t = TEMPERING_LEAD_IN;
  for (let i = 0; i < p.beats; i++) {
    // The Jade Steps' final ascent is holds only (docs/06 §7.3).
    const hold = ascent || (i > 0 && rng.chance(p.holdShare));
    if (hold) {
      out.push({ tick: t, kind: 'hold', end: t + Math.round(interval * HOLD_BEATS) });
      t += interval * 2;
    } else {
      out.push({ tick: t, kind: 'tap', end: t });
      t += interval;
    }
  }
  return out;
}

function judge(s: BodyTemperingState, prompt: number, judgement: Judgement): BodyTemperingState {
  const judged = s.judged.slice();
  judged[prompt] = judgement;
  return { ...s, judged, lastJudged: { prompt, judgement, tick: s.tick } };
}

/** The pending prompt whose window holds `tick`, nearest first. */
function promptAt(s: BodyTemperingState, tick: number): number {
  let best = -1;
  let gap = Number.POSITIVE_INFINITY;
  s.prompts.forEach((p, i) => {
    if (s.judged[i] !== 'pending') return;
    const d = Math.abs(p.tick - tick);
    if (d <= s.params.goodWindowTicks && d < gap) {
      best = i;
      gap = d;
    }
  });
  return best;
}

export const bodyTemperingSim: MinigameSim<'body_tempering', BodyTemperingState> = {
  kind: 'body_tempering',
  family: 'timing',

  init(params, seed, ctx: MinigameContext, mods) {
    const rng = Rng.fromState(seed).fork('body_tempering');
    const interval = Math.max(12, Math.round((60 * 60) / Math.max(1, params.bpm)));
    const ascent = ctx.kind === 'body_tempering' && ctx.ascent === true;
    const prompts = buildPrompts(params, rng, interval, ascent);
    const last = prompts.at(-1);
    const tearMeridian = rng.pick(LEG_MERIDIANS);
    return {
      params,
      chore: ctx.kind === 'body_tempering' ? ctx.chore : null,
      ascent,
      yieldMult: mods.yield,
      rng: rng.state(),
      interval,
      prompts,
      judged: prompts.map((): Judgement => 'pending'),
      endTick: (last ? last.end : TEMPERING_LEAD_IN) + params.goodWindowTicks + TEMPERING_TAIL,
      tick: 0,
      confirmDown: false,
      leftDown: false,
      rightDown: false,
      hold: null,
      tension: 0,
      bias: 1,
      tears: 0,
      tearMeridian,
      lastJudged: null,
      aborted: false,
      done: prompts.length === 0,
    };
  },

  step(state, inputs) {
    if (state.done) return state;
    if (isAbort(inputs)) return { ...state, aborted: true, done: true };
    let s = state;
    const t = s.tick;
    const leftDown = pressed(inputs, 'left') ? true : released(inputs, 'left') ? false : s.leftDown;
    const rightDown = pressed(inputs, 'right') ? true : released(inputs, 'right') ? false : s.rightDown;
    s = { ...s, leftDown, rightDown };

    if (!s.confirmDown && pressed(inputs, 'confirm')) {
      s = { ...s, confirmDown: true };
      const i = promptAt(s, t);
      const p = s.prompts[i];
      if (p) {
        const quality = Math.abs(p.tick - t) <= s.params.perfectWindowTicks ? 'perfect' : 'good';
        if (p.kind === 'tap') s = judge(s, i, quality);
        else {
          const rng = Rng.fromState(s.rng);
          s = { ...s, hold: { prompt: i, quality }, tension: 0, bias: rng.chance(0.5) ? 1 : -1, rng: rng.state() };
        }
      }
    } else if (s.confirmDown && released(inputs, 'confirm')) {
      s = { ...s, confirmDown: false };
      const h = s.hold;
      const p = h ? s.prompts[h.prompt] : undefined;
      if (h && p) s = { ...judge(s, h.prompt, t >= p.end - s.params.goodWindowTicks ? h.quality : 'miss'), hold: null, tension: 0 };
    }

    // The needle, while a hold is kept.
    const h = s.hold;
    const hp = h ? s.prompts[h.prompt] : undefined;
    if (h && hp) {
      const rng = Rng.fromState(s.rng);
      const drift = s.params.tensionDriftPerTick;
      const bias = (t - hp.tick) % BIAS_PERIOD === BIAS_PERIOD - 1 ? (rng.chance(0.5) ? 1 : -1) : s.bias;
      let tension = s.tension + bias * drift + (rng.float() * 2 - 1) * drift;
      if (s.leftDown) tension -= COUNTER * drift;
      if (s.rightDown) tension += COUNTER * drift;
      s = { ...s, rng: rng.state(), bias, tension };
      if (Math.abs(tension) > s.params.tensionLimit) s = { ...judge(s, h.prompt, 'miss'), hold: null, tension: 0, tears: s.tears + 1 };
      else if (t >= hp.end) s = { ...judge(s, h.prompt, h.quality), hold: null, tension: 0 };
    }

    // Prompts that slid past the strike line unanswered.
    s.prompts.forEach((p, i) => {
      if (s.judged[i] === 'pending' && s.hold?.prompt !== i && t > p.tick + s.params.goodWindowTicks) s = judge(s, i, 'miss');
    });

    const tick = t + 1;
    return { ...s, tick, done: tick >= s.endTick };
  },

  done: (s) => s.done,
  clock: (s) => s.tick,
  score: temperingScore,

  result(s, _run, content, routine) {
    const def = content.minigames.get('body_tempering');
    const score = routine ? routineScore(def.grades, routine) : temperingScore(s);
    const grade = routine ?? (s.aborted ? 'F' : gradeFor(score, def.grades));
    const tears = routine ? 0 : s.tears;
    const counts = tally(s);
    const effects: Effect[] = [];
    const summary = [
      routine ? 'The forms, practised by rote' : `${counts.perfect} perfect, ${counts.good} good, ${counts.miss} missed of ${s.prompts.length} forms`,
    ];
    if (s.ascent) {
      summary.push('The last steps, held or not; the Examiner counts either way.');
      return { kind: 'body_tempering', grade, score, catastrophic: false, effects, summary };
    }
    const tempering = Math.round(TEMPERING_YIELD[grade] * s.yieldMult);
    if (tempering > 0) effects.push({ kind: 'tempering', amount: tempering });
    if (tears > 0) {
      effects.push({ kind: 'setback', setback: 'injury', amount: tears, cause: 'a torn muscle' });
      summary.push(tears === 1 ? 'A muscle tore under the strain.' : 'Muscles tore twice; the leg channel strained.');
    }
    if (tears > 1) effects.push({ kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: s.tearMeridian, cause: 'a torn muscle' });
    const chore = s.chore ? content.chores.find(s.chore) : undefined;
    if (chore) {
      const roll = Rng.fromState(s.rng).fork('merit').range(chore.merit);
      const merit = Math.round(roll * GRADE_YIELD[grade]);
      if (merit > 0) effects.push({ kind: 'merit', delta: merit, reason: chore.name });
      if (chore.skill && chore.skillXp > 0) effects.push({ kind: 'skill_xp', skill: chore.skill, amount: chore.skillXp });
      if (chore.effects) effects.push(...chore.effects);
    }
    return { kind: 'body_tempering', grade, score, catastrophic: tears > 0, effects, summary };
  },
};

export function tally(s: BodyTemperingState): Record<Judgement, number> {
  const out: Record<Judgement, number> = { pending: 0, perfect: 0, good: 0, miss: 0 };
  for (const j of s.judged) out[j] += 1;
  return out;
}

function temperingScore(s: BodyTemperingState): number {
  if (s.aborted || s.prompts.length === 0) return 0;
  const c = tally(s);
  return clamp01((c.perfect + GOOD_SHARE * c.good) / s.prompts.length);
}
