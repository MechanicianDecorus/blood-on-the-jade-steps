/**
 * The Drowned Moon's trigger (docs/04 §8.2, docs/08 M7 gate): every edge of the
 * window (day, slot, weather), the clue rule, the status rule, the guarantee
 * across seeds, and discovery through the reducer (step onto the bank, examine
 * the pool) up to kneeling.
 */
import { describe, expect, it } from 'vitest';
import { slotIndexOf } from '../../../src/core/calendar/time';
import { canKneel, canTrigger, cluesSuffice, openSpots, poolOpen, windowOpen } from '../../../src/core/qiyu/trigger';
import { reduce } from '../../../src/core/run/reduce';
import type { ClueId, QiyuStatus, RunSaveState, TimeSlot, Weather } from '../../../src/core/schema';
import { perceiveRun } from '../../../src/core/scrutiny/perceive';
import { content, deepFreeze, draftOf, newRun } from '../../helpers/run';

const MOON = content.qiyu.get('qiyu.drowned_moon');
const LAMENT: ClueId = 'clue.sweepers_lament';
const MARGIN: ClueId = 'clue.pavilion_marginalia';
const STELE: ClueId = 'clue.stele_rubbing';
const SCALE: ClueId = 'clue.silver_scale';
const BALLAD: ClueId = 'clue.yue_ballad';

interface Stage {
  readonly day?: number;
  readonly slot?: TimeSlot;
  readonly weather?: Weather;
  readonly clues?: readonly ClueId[];
  readonly status?: QiyuStatus;
  readonly at?: { x: number; y: number };
}

/** Mountain Gate on Night 15 under a clear sky with the lament and the stele, by default. */
function staged(s: Stage = {}): RunSaveState {
  const d = draftOf(newRun());
  const day = s.day ?? 15;
  d.calendar.slot = slotIndexOf(day, s.slot ?? 'night');
  d.calendar.weather[day - 1] = s.weather ?? 'clear';
  d.world.clues = [...(s.clues ?? [LAMENT, STELE])];
  d.world.qiyu[MOON.id] = s.status ?? 'dormant';
  d.world.location = { zone: 'zone.mountain_gate', tile: s.at ?? { x: 23, y: 3 }, facing: 'e' };
  d.world.present = [];
  return deepFreeze(d);
}

describe('the window (days 14–16, Night, clear or mist)', () => {
  it.each<[number, TimeSlot, Weather, boolean]>([
    [13, 'night', 'clear', false],
    [14, 'night', 'clear', true],
    [14, 'night', 'mist', true],
    [15, 'night', 'clear', true],
    [15, 'night', 'mist', true],
    [16, 'night', 'clear', true],
    [16, 'night', 'mist', true],
    [17, 'night', 'clear', false],
    [15, 'dawn', 'clear', false],
    [15, 'morning', 'clear', false],
    [15, 'afternoon', 'clear', false],
    [15, 'night', 'drizzle', false],
    [15, 'night', 'thunderstorm', false],
    [15, 'night', 'overcast', false],
  ])('Day %i %s under %s → %s', (day, slot, weather, open) => {
    const run = staged({ day, slot, weather });
    expect(windowOpen(MOON, run.calendar.slot, run.calendar.weather)).toBe(open);
    expect(canTrigger(run, MOON)).toBe(open);
  });

  it('is closed outside the calendar', () => {
    const weather = staged().calendar.weather;
    for (const slot of [-1, 120, 3.5]) expect(windowOpen(MOON, slot, weather)).toBe(false);
  });
});

describe('the knowledge (a location clue plus one other)', () => {
  it.each<[readonly ClueId[], boolean]>([
    [[LAMENT, STELE], true],
    [[MARGIN, SCALE], true],
    [[LAMENT, MARGIN], true],
    [[MARGIN, BALLAD], true],
    [[LAMENT, MARGIN, STELE, SCALE, BALLAD], true],
    [[LAMENT], false], // only one clue
    [[MARGIN], false],
    [[STELE, SCALE], false], // no location clue
    [[STELE, SCALE, BALLAD], false],
    [[], false],
  ])('%j → %s', (clues, enough) => {
    expect(cluesSuffice(MOON, clues)).toBe(enough);
    expect(canTrigger(staged({ clues }), MOON)).toBe(enough);
  });

  it('only a dormant pool can be triggered', () => {
    for (const status of ['triggered', 'succeeded', 'failed'] as const) expect(canTrigger(staged({ status }), MOON)).toBe(false);
    expect(poolOpen(staged({ status: 'triggered' }), MOON)).toBe(true);
    expect(poolOpen(staged({ status: 'failed' }), MOON)).toBe(false);
    expect(poolOpen(staged({ status: 'succeeded' }), MOON)).toBe(false);
  });
});

describe('the guarantee window', () => {
  it('every seed gets at least one clear or misty night among days 14–16', () => {
    for (let i = 0; i < 300; i++) {
      const run = newRun({ seed: `moon-${i}` });
      const nights = [14, 15, 16].filter((day) => windowOpen(MOON, slotIndexOf(day, 'night'), run.calendar.weather));
      expect(nights.length, `moon-${i}`).toBeGreaterThan(0);
    }
  });
});

describe('discovery and kneeling through the reducer', () => {
  it('stepping onto the bank in the window finds the pool', () => {
    const r = reduce(staged(), { type: 'step', dir: 'e' }, content);
    expect(r.run.world.location.tile).toEqual({ x: 24, y: 3 });
    expect(r.run.world.qiyu[MOON.id]).toBe('triggered');
    expect(r.events).toContainEqual({ type: 'qiyu_triggered', qiyu: MOON.id });
    // A second step along the bank does not trigger twice.
    const again = reduce(r.run, { type: 'step', dir: 'e' }, content);
    expect(again.events.some((e) => e.type === 'qiyu_triggered')).toBe(false);
  });

  it('examining the pool in the window finds it too; outside it the pool is only a pool', () => {
    const found = reduce(staged({ at: { x: 24, y: 3 } }), { type: 'interact', target: 'obj.moon_drinking_pool' }, content);
    expect(found.run.world.qiyu[MOON.id]).toBe('triggered');
    const early = reduce(staged({ day: 13, at: { x: 24, y: 3 } }), { type: 'interact', target: 'obj.moon_drinking_pool' }, content);
    expect(early.run.world.qiyu[MOON.id]).toBe('dormant');
    expect(early.events.some((e) => e.type === 'qiyu_triggered')).toBe(false);
    const ignorant = reduce(staged({ clues: [STELE], at: { x: 24, y: 3 } }), { type: 'interact', target: 'obj.moon_drinking_pool' }, content);
    expect(ignorant.run.world.qiyu[MOON.id]).toBe('dormant');
  });

  it('kneeling commits the Night to the Inheritance Trial; only at a found pool, within reach', () => {
    const found = staged({ status: 'triggered', at: { x: 25, y: 3 } });
    expect(canKneel(found, MOON)).toBe(true);
    const r = reduce(found, { type: 'commit_qiyu', qiyu: MOON.id }, content);
    expect(r.run.pending).toMatchObject({ kind: 'minigame', minigame: 'inheritance_trial', activity: 'cultivate', context: { kind: 'inheritance_trial', qiyu: MOON.id } });
    expect(r.run.calendar.slot).toBe(found.calendar.slot); // the slot is spent when the trial resolves
    const deny = (run: RunSaveState) => reduce(run, { type: 'commit_qiyu', qiyu: MOON.id }, content).events[0];
    expect(deny(staged({ status: 'dormant', at: { x: 24, y: 3 } }))).toEqual({ type: 'denied', reason: 'you have found nothing here to kneel to' });
    expect(deny(staged({ status: 'triggered', at: { x: 20, y: 3 } }))).toEqual({ type: 'denied', reason: 'the pool is only a pool tonight' });
    expect(deny(staged({ status: 'triggered', day: 17, at: { x: 24, y: 3 } }))).toEqual({ type: 'denied', reason: 'the pool is only a pool tonight' });
    expect(deny(staged({ status: 'failed', at: { x: 24, y: 3 } }))).toEqual({ type: 'denied', reason: 'the pool is dark to you in this life' });
  });

  it('the perceived run shows an open spot in the zone, and never a dormant Qiyu', () => {
    const dormantOpen = staged();
    expect(openSpots(dormantOpen, content)).toEqual([
      { qiyu: MOON.id, name: MOON.name, spot: MOON.spot, interactable: 'obj.moon_drinking_pool', status: 'dormant' },
    ]);
    expect(perceiveRun(dormantOpen, content).world.qiyu).toEqual({});
    expect(openSpots(staged({ weather: 'drizzle' }), content)).toEqual([]);
    const found = reduce(dormantOpen, { type: 'step', dir: 'e' }, content).run;
    expect(perceiveRun(found, content).world.qiyu).toEqual({ [MOON.id]: 'triggered' });
  });
});
