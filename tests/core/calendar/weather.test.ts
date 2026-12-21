/**
 * M1 gate (docs/03 §2 + docs/08 §3 M1): the per-mille Markov table, forced
 * clear Day 1 / Day 30, and the Qiyu guarantee window across 10,000 seeds.
 */
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_DAYS, Rng, WEATHERS, moonPhaseOf } from '../../../src/core';
import {
  WEATHER_MARKOV,
  generateWeather,
  windowCandidateDays,
  windowSatisfied,
} from '../../../src/core/calendar/weather';
import type { QiyuDef, QiyuWindow } from '../../../src/core/schema';
import { QIYU as SAMPLE_QIYU } from '../../../src/data/qiyu';

const SEEDS = 10_000;
const drownedMoon = SAMPLE_QIYU[0]!;
const withWindow = (id: string, window: QiyuWindow, guaranteeWindow = true): QiyuDef => ({
  ...drownedMoon,
  id: `qiyu.${id}`,
  window,
  guaranteeWindow,
});

describe('weather Markov table (docs/03 §2.1)', () => {
  it('has one row per weather, five integer weights summing to 1000', () => {
    for (const from of WEATHERS) {
      const row = WEATHER_MARKOV[from];
      expect(row).toHaveLength(WEATHERS.length);
      for (const w of row) expect(Number.isInteger(w) && w >= 0).toBe(true);
      expect(row.reduce((a, b) => a + b, 0), from).toBe(1000);
    }
  });

  it('matches the documented table exactly', () => {
    expect(WEATHER_MARKOV).toEqual({
      clear: [500, 220, 140, 100, 40],
      overcast: [250, 300, 150, 200, 100],
      mist: [300, 200, 300, 150, 50],
      drizzle: [200, 250, 150, 250, 150],
      thunderstorm: [350, 250, 150, 200, 50],
    });
  });
});

describe('generateWeather', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = generateWeather(Rng.fromSeed('jade-0001'), SAMPLE_QIYU);
    expect(generateWeather(Rng.fromSeed('jade-0001'), SAMPLE_QIYU)).toEqual(a);
    expect(generateWeather(Rng.fromSeed('jade-0002'), SAMPLE_QIYU)).not.toEqual(a);
  });

  it(`yields ${CAMPAIGN_DAYS} legal days with Day 1 and Day 30 clear (${SEEDS} seeds)`, () => {
    for (let i = 0; i < SEEDS; i++) {
      const w = generateWeather(Rng.fromSeed(`weather-${i}`), SAMPLE_QIYU);
      expect(w.length).toBe(CAMPAIGN_DAYS);
      if (w[0] !== 'clear' || w[29] !== 'clear') throw new Error(`seed weather-${i}: ${w[0]} … ${w[29]}`);
      for (const day of w) if (!WEATHERS.includes(day)) throw new Error(`seed weather-${i}: ${day}`);
    }
  });

  it(`guarantees the Drowned Moon window on every one of ${SEEDS} seeds`, () => {
    let natural = 0;
    for (let i = 0; i < SEEDS; i++) {
      const rng = Rng.fromSeed(`qiyu-${i}`);
      if (windowSatisfied(generateWeather(rng.clone(), []), drownedMoon.window)) natural++;
      const w = generateWeather(rng, SAMPLE_QIYU);
      if (!windowSatisfied(w, drownedMoon.window)) throw new Error(`seed qiyu-${i} has no valid night`);
    }
    // The post-pass is a safety net, not the common case.
    expect(natural / SEEDS).toBeGreaterThan(0.75);
  });

  it(`guarantees moon-gated rare-weather windows without touching Day 1 or Day 30 (${SEEDS} seeds)`, () => {
    const storm = withWindow('storm', {
      days: [20, 22],
      slots: ['night'],
      weathers: ['thunderstorm'],
      moons: ['waning_gibbous'],
    });
    const lastDays = withWindow('last_days', { days: [29, 30], slots: ['dawn'], weathers: ['drizzle'] });
    for (let i = 0; i < SEEDS; i++) {
      const w = generateWeather(Rng.fromSeed(`rare-${i}`), [drownedMoon, storm, lastDays]);
      if (!windowSatisfied(w, storm.window)) throw new Error(`rare-${i}: storm window missing`);
      if (!windowSatisfied(w, lastDays.window)) throw new Error(`rare-${i}: last-days window missing`);
      if (w[0] !== 'clear' || w[29] !== 'clear') throw new Error(`rare-${i}: Day 1/30 overridden`);
    }
  });

  it('never forces an infeasible window onto Day 1 or Day 30', () => {
    const impossible = withWindow('impossible', { days: [1, 1], slots: ['dawn'], weathers: ['mist'] });
    expect(windowCandidateDays(impossible.window)).toEqual([]);
    for (let i = 0; i < 200; i++) {
      expect(generateWeather(Rng.fromSeed(`imp-${i}`), [impossible])[0]).toBe('clear');
    }
  });

  it('ignores windows without guaranteeWindow and leaves satisfied seeds untouched', () => {
    const loose = withWindow('loose', { days: [10, 10], slots: ['night'], weathers: ['thunderstorm'] }, false);
    for (let i = 0; i < 500; i++) {
      const rng = Rng.fromSeed(`loose-${i}`);
      const plain = generateWeather(rng.clone(), []);
      expect(generateWeather(rng.clone(), [loose])).toEqual(plain);
      if (windowSatisfied(plain, drownedMoon.window)) expect(generateWeather(rng, SAMPLE_QIYU)).toEqual(plain);
    }
  });

  it('candidate days respect the moon filter and the fixed ends', () => {
    expect(windowCandidateDays(drownedMoon.window)).toEqual([14, 15, 16]);
    const fullOnly = { days: [10, 20], slots: ['night'], weathers: ['clear'], moons: ['full'] } as const;
    expect(windowCandidateDays(fullOnly)).toEqual([15]);
    expect(moonPhaseOf(15)).toBe('full');
  });

  it('golden forecast for jade-0001', () => {
    expect(generateWeather(Rng.fromSeed('jade-0001'), SAMPLE_QIYU).join(' ')).toBe(
      'clear clear clear clear clear clear clear overcast overcast clear overcast overcast drizzle drizzle drizzle mist clear clear clear clear clear clear clear clear drizzle clear mist drizzle drizzle clear',
    );
  });
});
