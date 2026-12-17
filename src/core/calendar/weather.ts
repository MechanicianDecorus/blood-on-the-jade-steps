/**
 * @module core/calendar/weather
 * The month's weather, generated once at createRun from the 'weather' stream
 * (docs/03 §2.1): a first-order Markov chain on integer per-mille weights, Day 1
 * and Day 30 forced clear, then the Qiyu guarantee post-pass (docs/03 §2.3).
 */
import { CAMPAIGN_DAYS } from '../constants.ts';
import type { Rng } from '../rng/prng.ts';
import type { Day, QiyuDef, QiyuWindow, Weather } from '../schema/index.ts';
import { WEATHERS } from '../schema/index.ts';
import { moonPhaseOf } from './time.ts';

/** Rows = today, columns = tomorrow in `WEATHERS` order; each row sums to 1000. */
export const WEATHER_MARKOV: Readonly<Record<Weather, readonly number[]>> = {
  clear: [500, 220, 140, 100, 40],
  overcast: [250, 300, 150, 200, 100],
  mist: [300, 200, 300, 150, 50],
  drizzle: [200, 250, 150, 250, 150],
  thunderstorm: [350, 250, 150, 200, 50],
};

/** Days whose weather is fixed to 'clear' and never rewritten by the post-pass. */
const FIXED_CLEAR_DAYS: readonly Day[] = [1, CAMPAIGN_DAYS];

/** Days of a window the post-pass may rewrite: inside the campaign, not fixed, moon-matching. */
export function windowCandidateDays(span: QiyuWindow): Day[] {
  const out: Day[] = [];
  const first = Math.max(1, span.days[0]);
  const last = Math.min(CAMPAIGN_DAYS, span.days[1]);
  for (let day = first; day <= last; day++) {
    if (FIXED_CLEAR_DAYS.includes(day)) continue;
    if (span.moons && !span.moons.includes(moonPhaseOf(day))) continue;
    out.push(day);
  }
  return out;
}

/** True when at least one day of the window has an allowed weather (and moon, if gated). */
export function windowSatisfied(weather: readonly Weather[], span: QiyuWindow): boolean {
  const first = Math.max(1, span.days[0]);
  const last = Math.min(CAMPAIGN_DAYS, span.days[1]);
  for (let day = first; day <= last; day++) {
    const w = weather[day - 1];
    if (w === undefined || !span.weathers.includes(w)) continue;
    if (span.moons && !span.moons.includes(moonPhaseOf(day))) continue;
    return true;
  }
  return false;
}

/**
 * Generate all `CAMPAIGN_DAYS` days. Draw order is fixed (one draw per day 2..29,
 * then one per unsatisfied guaranteed window), so a seed's forecast never shifts
 * unless content changes.
 */
export function generateWeather(rng: Rng, qiyu: readonly QiyuDef[]): Weather[] {
  const weather: Weather[] = ['clear'];
  for (let day = 2; day < CAMPAIGN_DAYS; day++) {
    const today = weather[day - 2] ?? 'clear';
    weather.push(WEATHERS[rng.weightedIndex(WEATHER_MARKOV[today])] ?? 'clear');
  }
  weather.push('clear');

  for (const def of qiyu) {
    if (!def.guaranteeWindow || windowSatisfied(weather, def.window)) continue;
    const candidates = windowCandidateDays(def.window);
    const forced = def.window.weathers[0];
    // An infeasible window is a content bug reported by core/content/validate.ts.
    if (candidates.length === 0 || forced === undefined) continue;
    weather[rng.pick(candidates) - 1] = forced;
  }
  return weather;
}
