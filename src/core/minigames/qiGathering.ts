/**
 * @module core/minigames/qiGathering
 * Respiration 吐纳 (docs/04 §4.1): a spirit-vein pulse swells and ebbs; hold
 * `breath` to inhale while it swells (press on the trough), release to exhale
 * as it ebbs (release on the crest).
 *
 *   pulses     each period drawn from `pulsePeriodTicks`; the crest is jittered by
 *              ±`pulseJitter` of the period. The wave is an integer LUT curve
 *              (core/math/lut.ts): −cos over the rise, +cos over the fall.
 *   harmony    a press within `harmonyBand` ticks of an unmatched trough, or a
 *              release within the band of an unmatched crest, matches it.
 *              score = matched events ÷ pulse events in the session.
 *   lungs      fill 0..FILL_ONE; inhaling adds `fillRate`, exhaling drains it.
 *              A whole rise of honest breathing fills to ≈ 85% of the threshold.
 *   Deep Draw  inhaling above `greedThreshold` counts double and feeds backlash
 *              2 + 6·(fill − threshold)/(1 − threshold) per tick; a harmonious
 *              exhale bleeds 8. Backlash ≥ `backlashLimit` ends the session in
 *              catastrophe: grade F, Qi Deviation +1 (+2 under a full moon).
 *   yield      base[grade] × (1 + deepShare) × moon × Dawn × weather × Qi pill ×
 *              Π yield; the `cultivation` effect then applies root speed,
 *              toxicity (1 − tox/200) and cultivation-gain modifiers.
 */
import { moonPhaseOf } from '../calendar/time.ts';
import { cosTurn, SIN_ONE } from '../math/lut.ts';
import { Rng } from '../rng/prng.ts';
import { currentDay, currentTimeSlot, todayWeather } from '../run/selectors.ts';
import { MOON_CULTIVATION, QI_GATHERING_BASE, QI_PILL, slotCultivation, weatherCultivation } from '../run/yields.ts';
import type { Effect, MinigameContext, QiGatheringParams, RunSaveState } from '../schema/index.ts';
import { clamp01, gradeFor, isAbort, pressed, released, routineScore, type MinigameSim } from './framework.ts';

export const FILL_ONE = 10_000;
/** Ticks of still water before the first pulse. */
export const QI_LEAD_IN = 30;
/** Honest breathing fills the lungs to this share of the greed threshold by the crest. */
export const HONEST_FILL = 0.85;
export const BACKLASH = { base: 2, greed: 6, bleed: 8 } as const;

export interface QiPulse {
  readonly start: number;
  readonly crest: number;
  readonly end: number;
}

export type BreathEvent = { readonly tick: number; readonly kind: 'trough' | 'crest' };

export interface QiGatheringState {
  readonly params: QiGatheringParams;
  readonly ctx: MinigameContext;
  readonly yieldMult: number;
  readonly pulses: readonly QiPulse[];
  /** Troughs and crests inside the session, in tick order. */
  readonly events: readonly BreathEvent[];
  readonly matched: readonly number[];
  readonly fillRate: number;
  readonly drainRate: number;
  readonly threshold: number;
  readonly tick: number;
  readonly holding: boolean;
  readonly fill: number;
  readonly backlash: number;
  readonly inhaleTicks: number;
  readonly deepTicks: number;
  readonly lastBreath: { readonly tick: number; readonly kind: 'press' | 'release'; readonly harmonious: boolean } | null;
  readonly catastrophic: boolean;
  readonly aborted: boolean;
  readonly done: boolean;
}

function buildPulses(p: QiGatheringParams, rng: Rng): QiPulse[] {
  const out: QiPulse[] = [];
  let t = QI_LEAD_IN;
  while (t < p.durationTicks) {
    const period = Math.max(8, rng.range(p.pulsePeriodTicks));
    const half = Math.floor(period / 2);
    const swing = Math.floor(period * p.pulseJitter);
    const jitter = swing > 0 ? rng.int(-swing, swing) : 0;
    const crest = t + Math.min(period - 4, Math.max(4, half + jitter));
    out.push({ start: t, crest, end: t + period });
    t += period;
  }
  return out;
}

/** The pulse wave at `tick` in Q12: −1 at a trough, +1 at a crest (before the first pulse, a trough). */
export function pulseWave(pulses: readonly QiPulse[], tick: number): number {
  const p = pulses.find((x) => tick >= x.start && tick < x.end);
  if (!p) return -SIN_ONE;
  if (tick < p.crest) return -cosTurn(tick - p.start, 2 * (p.crest - p.start));
  return cosTurn(tick - p.crest, 2 * (p.end - p.crest));
}

function matchEvent(s: QiGatheringState, kind: 'trough' | 'crest', band: number): number {
  let best = -1;
  let bestGap = Number.POSITIVE_INFINITY;
  s.events.forEach((e, i) => {
    if (e.kind !== kind || s.matched.includes(i)) return;
    const gap = Math.abs(e.tick - s.tick);
    if (gap <= band && gap < bestGap) {
      best = i;
      bestGap = gap;
    }
  });
  return best;
}

export const qiGatheringSim: MinigameSim<'qi_gathering', QiGatheringState> = {
  kind: 'qi_gathering',
  family: 'timing',

  init(params, seed, ctx, mods) {
    const rng = Rng.fromState(seed).fork('qi_gathering');
    const pulses = buildPulses(params, rng);
    const events: BreathEvent[] = [];
    for (const p of pulses) {
      if (p.start < params.durationTicks) events.push({ tick: p.start, kind: 'trough' });
      if (p.crest < params.durationTicks) events.push({ tick: p.crest, kind: 'crest' });
    }
    const [lo, hi] = params.pulsePeriodTicks;
    const maxRise = Math.ceil((hi / 2) * (1 + params.pulseJitter * 2));
    const minFall = Math.max(4, Math.floor((lo / 2) * (1 - params.pulseJitter * 2)));
    const threshold = Math.round(params.greedThreshold * FILL_ONE);
    return {
      params,
      ctx,
      yieldMult: mods.yield,
      pulses,
      events,
      matched: [],
      fillRate: Math.max(1, Math.floor((threshold * HONEST_FILL) / maxRise)),
      drainRate: Math.ceil(FILL_ONE / minFall),
      threshold,
      tick: 0,
      holding: false,
      fill: 0,
      backlash: 0,
      inhaleTicks: 0,
      deepTicks: 0,
      lastBreath: null,
      catastrophic: false,
      aborted: false,
      done: params.durationTicks <= 0,
    };
  },

  step(state, inputs) {
    if (state.done) return state;
    if (isAbort(inputs)) return { ...state, aborted: true, done: true };
    let s = state;
    const band = s.params.harmonyBand;
    if (!s.holding && pressed(inputs, 'breath')) {
      const hit = matchEvent(s, 'trough', band);
      s = { ...s, holding: true, matched: hit >= 0 ? [...s.matched, hit] : s.matched, lastBreath: { tick: s.tick, kind: 'press', harmonious: hit >= 0 } };
    } else if (s.holding && released(inputs, 'breath')) {
      const hit = matchEvent(s, 'crest', band);
      s = {
        ...s,
        holding: false,
        matched: hit >= 0 ? [...s.matched, hit] : s.matched,
        backlash: hit >= 0 ? Math.max(0, s.backlash - BACKLASH.bleed) : s.backlash,
        lastBreath: { tick: s.tick, kind: 'release', harmonious: hit >= 0 },
      };
    }
    let { fill, backlash, inhaleTicks, deepTicks } = s;
    if (s.holding) {
      inhaleTicks += 1;
      if (fill > s.threshold) {
        deepTicks += 1;
        backlash += BACKLASH.base + (BACKLASH.greed * (fill - s.threshold)) / (FILL_ONE - s.threshold);
      }
      fill = Math.min(FILL_ONE, fill + s.fillRate);
    } else fill = Math.max(0, fill - s.drainRate);
    const tick = s.tick + 1;
    const catastrophic = backlash >= s.params.backlashLimit;
    return { ...s, tick, fill, backlash, inhaleTicks, deepTicks, catastrophic, done: catastrophic || tick >= s.params.durationTicks };
  },

  done: (s) => s.done,
  clock: (s) => s.tick,

  score: qiScore,

  result(s, run, content, routine) {
    const def = content.minigames.get('qi_gathering');
    const score = routine ? routineScore(def.grades, routine) : qiScore(s);
    const grade = routine ?? (s.catastrophic || s.aborted ? 'F' : gradeFor(score, def.grades));
    const catastrophic = !routine && s.catastrophic;
    const moon = moonPhaseOf(currentDay(run));
    const deepShare = !routine && s.inhaleTicks > 0 ? s.deepTicks / s.inhaleTicks : 0;
    const effects: Effect[] = [];
    const summary: string[] = [];
    if (catastrophic) {
      const amount = moon === 'full' ? 2 : 1;
      effects.push({ kind: 'setback', setback: 'qi_deviation', amount, cause: 'Deep Draw backlash' });
      summary.push(moon === 'full' ? 'The full moon tore the backlash through you.' : 'Greed turned the Qi back on itself.');
    } else {
      effects.push({ kind: 'cultivation', amount: qiGatheringYield(run, grade, deepShare, s.yieldMult) });
      summary.push(routine ? 'A practiced breath, neither deep nor greedy' : `${s.matched.length} of ${s.events.length} breaths in harmony`);
      if (deepShare > 0) summary.push(`Deep Draw on ${Math.round(deepShare * 100)}% of the inhale`);
    }
    if (run.world.flags.includes(QI_PILL.flag)) effects.push({ kind: 'clear_flag', flag: QI_PILL.flag });
    return { kind: 'qi_gathering', grade, score, catastrophic, effects, summary };
  },
};

function qiScore(s: QiGatheringState): number {
  if (s.catastrophic || s.aborted || s.events.length === 0) return 0;
  return clamp01(s.matched.length / s.events.length);
}

/** The `cultivation` amount of a Qi Gathering session before root, toxicity and gain modifiers. */
export function qiGatheringYield(
  run: RunSaveState,
  grade: keyof typeof QI_GATHERING_BASE,
  deepShare: number,
  yieldMult: number,
): number {
  const moon = moonPhaseOf(currentDay(run));
  const pill = run.world.flags.includes(QI_PILL.flag) ? QI_PILL.mult : 1;
  return (
    QI_GATHERING_BASE[grade] *
    (1 + deepShare) *
    MOON_CULTIVATION[moon] *
    slotCultivation(currentTimeSlot(run)) *
    weatherCultivation(todayWeather(run), run.character.root) *
    pill *
    yieldMult
  );
}
