/**
 * M2 gate (docs/03 §3.1, docs/02 §3.1): free-roam movement and examining in
 * core. Tile steps, facing, wall / water / balustrade / cliff collision, stair
 * climbs, bidirectional zone exits, examine labels and `available`, and the
 * rule that none of it ever advances `calendar.slot`. Inputs are deep-frozen.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core';
import { createRegistry } from '../../../src/core/content/registry';
import { reduce } from '../../../src/core/run/reduce';
import type { ContentDB, DomainEvent, Facing, GameCommand, RunSaveState, ZoneDef, ZoneId } from '../../../src/core/schema';
import { FACINGS } from '../../../src/core/schema';
import { examineInteractable, standingHeight, tryStep } from '../../../src/core/world/zones';
import { BAMBOO_DORMITORIES } from '../../../src/data/zones';
import { content, deepFreeze, frozenRun } from '../../helpers/run';

const DORM: ZoneId = 'zone.bamboo_dormitories';
const COURT: ZoneId = 'zone.outer_courtyard';

function at(zone: ZoneId, x: number, y: number, facing: Facing = 's', slot = 0): RunSaveState {
  return frozenRun((d) => {
    d.world.location = { zone, tile: { x, y }, facing };
    d.calendar.slot = slot;
  });
}

function walk(run: RunSaveState, dirs: string, db: ContentDB = content): { run: RunSaveState; events: DomainEvent[] } {
  const events: DomainEvent[] = [];
  for (const dir of dirs) {
    const r = reduce(run, { type: 'step', dir: dir as Facing }, db);
    events.push(...r.events);
    run = deepFreeze(r.run);
  }
  return { run, events };
}

/** A 4×1 strip: ground 0, a ledge at 2, stairs at 2 (ramping to 4), and a terrace at 4. */
const CLIFF: ZoneDef = {
  ...BAMBOO_DORMITORIES,
  id: 'zone.cliff_fixture',
  map: {
    width: 4,
    height: 1,
    legend: { g: { terrain: 'grass', walkable: true }, s: { terrain: 'stairs', walkable: true } },
    terrain: ['ggsg'],
    heights: ['0224'],
  },
  exits: [],
  interactables: [],
  props: [],
  spawn: { x: 0, y: 0 },
};

const loc = (run: RunSaveState) => run.world.location;

describe('stepping', () => {
  it('the run starts in the dormitory cell, beside the meditation mat', () => {
    expect(frozenRun().world.location).toEqual({ zone: DORM, tile: { x: 5, y: 5 }, facing: 's' });
  });

  it('moves one tile and faces the step direction, emitting moved', () => {
    const r = reduce(at(DORM, 5, 5), { type: 'step', dir: 'n' }, content);
    expect(loc(r.run)).toEqual({ zone: DORM, tile: { x: 5, y: 4 }, facing: 'n' });
    expect(r.events).toEqual([{ type: 'moved', zone: DORM, tile: { x: 5, y: 4 }, facing: 'n' }]);
  });

  it('walls, the thin partition, balustrades and water block but still turn the player', () => {
    // West wall of the hall.
    expect(loc(walk(at(DORM, 3, 3), 'w').run)).toEqual({ zone: DORM, tile: { x: 3, y: 3 }, facing: 'w' });
    // The thin bamboo partition between the cells.
    expect(loc(walk(at(DORM, 7, 4), 'e').run).tile).toEqual({ x: 7, y: 4 });
    // Balustrade along the veranda edge (only the stairs lead down).
    expect(loc(walk(at(DORM, 4, 8), 's').run).tile).toEqual({ x: 4, y: 8 });
    // The stream.
    expect(tryStep(at(DORM, 16, 6), 'e', content)).toMatchObject({ kind: 'blocked', reason: 'blocked by shallow water' });
    // Furniture footprints (the chest) are solid.
    expect(tryStep(at(DORM, 4, 2), 'w', content)).toMatchObject({ kind: 'blocked', reason: 'blocked by wood deck' });
  });

  it('climbs the veranda stairs: yard (2) → stair ramp (mid 3) → veranda (4) → cell', () => {
    let run = at(DORM, 5, 10, 'n');
    expect(standingHeight(BAMBOO_DORMITORIES, 5, 10)).toBe(2);
    run = walk(run, 'n').run;
    expect(loc(run).tile).toEqual({ x: 5, y: 9 });
    expect(standingHeight(BAMBOO_DORMITORIES, 5, 9)).toBe(3);
    run = walk(run, 'nnn').run;
    expect(loc(run).tile).toEqual({ x: 5, y: 6 });
    expect(standingHeight(BAMBOO_DORMITORIES, 5, 6)).toBe(4);
  });

  it('crosses the bridge over the stream', () => {
    const r = walk(at(DORM, 16, 10, 'e'), 'ee');
    expect(loc(r.run).tile).toEqual({ x: 18, y: 10 });
    expect(standingHeight(BAMBOO_DORMITORIES, 17, 10)).toBe(3);
  });

  it('refuses cliffs even on a map the validator would reject', () => {
    const db: ContentDB = { ...content, zones: createRegistry('zones', [CLIFF]) };
    const start = frozenRun((d) => void (d.world.location = { zone: 'zone.cliff_fixture', tile: { x: 0, y: 0 }, facing: 'e' }));
    // 0 → 2 with no stairs: too steep.
    expect(tryStep(start, 'e', db)).toMatchObject({ kind: 'blocked', reason: 'too steep to climb' });
    // From the ledge (2) the stairs climb two steps to the terrace (4).
    const ledge = frozenRun((d) => void (d.world.location = { zone: 'zone.cliff_fixture', tile: { x: 1, y: 0 }, facing: 'e' }));
    expect(loc(walk(ledge, 'ee', db).run).tile).toEqual({ x: 3, y: 0 });
  });

  it('never leaves the map edge', () => {
    const db: ContentDB = { ...content, zones: createRegistry('zones', [CLIFF]) };
    const corner = frozenRun((d) => void (d.world.location = { zone: CLIFF.id, tile: { x: 0, y: 0 }, facing: 's' }));
    expect(tryStep(corner, 'w', db)).toMatchObject({ kind: 'blocked', reason: 'the edge of the zone' });
    expect(tryStep(corner, 'n', db)).toMatchObject({ kind: 'blocked', location: { facing: 'n' } });
  });
});

describe('zone exits', () => {
  it('stepping onto the dormitory path exit enters the courtyard beside the way back', () => {
    const { run, events } = walk(at(DORM, 22, 1, 'n'), 'n');
    expect(loc(run)).toEqual({ zone: COURT, tile: { x: 5, y: 18 }, facing: 'n' });
    expect(events).toEqual([
      { type: 'zone_entered', zone: COURT },
      { type: 'moved', zone: COURT, tile: { x: 5, y: 18 }, facing: 'n' },
    ]);
  });

  it('and the courtyard exit leads back to the dormitories', () => {
    const there = walk(at(DORM, 22, 1, 'n'), 'n').run;
    const back = walk(there, 's');
    expect(loc(back.run)).toEqual({ zone: DORM, tile: { x: 22, y: 1 }, facing: 's' });
    expect(back.events[0]).toEqual({ type: 'zone_entered', zone: DORM });
  });

  it('a whole walk from the cell to the courtyard terrace', () => {
    // Cell → door → stairs → path east over the bridge → north up the path → exit → terrace stairs.
    const route = 'sssss' + 'eeeeeeeeeeeeeeeee' + 'nnnnnnnnnn';
    let run = walk(at(DORM, 5, 5), route).run;
    expect(loc(run)).toEqual({ zone: COURT, tile: { x: 5, y: 18 }, facing: 'n' });
    run = walk(run, 'nnn' + 'eeeeee' + 'nn').run; // across the yard and up the grand stairs
    expect(loc(run).tile).toEqual({ x: 11, y: 13 });
    expect(run.calendar.slot).toBe(0);
  });
});

describe('examining', () => {
  it('reads the mat: an activity, so the label carries the slot seal', () => {
    const r = reduce(at(DORM, 5, 5), { type: 'interact', target: 'obj.dorm_meditation_mat' }, content);
    expect(r.events).toEqual([
      {
        type: 'examined',
        target: 'obj.dorm_meditation_mat',
        name: 'Your Meditation Mat',
        kind: 'activity',
        text: 'Cultivate here: it costs a slot.',
        available: true,
        consumesSlot: true,
      },
    ]);
    expect(r.run.world.slotKeys).toEqual(['examine:obj.dorm_meditation_mat']);
    expect(r.run.calendar.slot).toBe(0);
    // A second look in the same slot keeps one dedupe key.
    const again = reduce(deepFreeze(r.run), { type: 'interact', target: 'obj.dorm_meditation_mat' }, content);
    expect(again.run.world.slotKeys).toEqual(['examine:obj.dorm_meditation_mat']);
    expect(again.events[0]?.type).toBe('examined');
  });

  it('the chest is a container with public text only', () => {
    const r = examineInteractable(at(DORM, 4, 3), 'obj.dorm_chest', content);
    expect(r).toMatchObject({ ok: true, consumesSlot: false, text: expect.stringContaining('iron-banded') });
  });

  it('the thin wall is only available at Night; its scrutiny text never leaks', () => {
    const day = examineInteractable(at(DORM, 7, 4, 'e', 1), 'obj.dorm_thin_wall', content);
    const night = examineInteractable(at(DORM, 7, 4, 'e', 3), 'obj.dorm_thin_wall', content);
    expect(day).toMatchObject({ ok: true, available: false, text: 'Voices carry through the slats at night.' });
    expect(night).toMatchObject({ ok: true, available: true });
    const events = reduce(at(DORM, 7, 4, 'e', 3), { type: 'interact', target: 'obj.dorm_thin_wall' }, content).events;
    expect(JSON.stringify(events)).not.toMatch(/needle|hilt|snoring/);
  });

  it('is refused when too far, in another zone, or unknown', () => {
    const far = reduce(at(DORM, 12, 12), { type: 'interact', target: 'obj.dorm_meditation_mat' }, content);
    expect(far.events).toEqual([{ type: 'denied', reason: 'the Your Meditation Mat is too far away' }]);
    const elsewhere = reduce(at(DORM, 5, 5), { type: 'interact', target: 'obj.court_well' }, content);
    expect(elsewhere.events).toEqual([{ type: 'denied', reason: 'the Old Well is not in this place' }]);
    const unknown = reduce(at(DORM, 5, 5), { type: 'interact', target: 'obj.nowhere' }, content);
    expect(unknown.events).toEqual([{ type: 'denied', reason: 'there is nothing like that here' }]);
  });

  it('courtyard examines: the infirmary is a treatment activity (⧗), the well is free', () => {
    expect(examineInteractable(at(COURT, 21, 6), 'obj.court_infirmary', content)).toMatchObject({ ok: true, consumesSlot: true });
    expect(examineInteractable(at(COURT, 3, 16), 'obj.court_well', content)).toMatchObject({ ok: true, consumesSlot: false });
  });

  it('slot keys reset when the slot advances', () => {
    const looked = reduce(at(DORM, 5, 5), { type: 'interact', target: 'obj.dorm_meditation_mat' }, content).run;
    const rested = reduce(deepFreeze(looked), { type: 'commit_activity', params: { activity: 'rest' } }, content).run;
    expect(rested.world.slotKeys).toEqual([]);
  });
});

describe('free roam never advances time (property)', () => {
  it('300 random walks with examines across both zones keep calendar.slot', () => {
    const targets = content.zones.all.flatMap((z) => z.interactables.map((o) => o.id));
    let moved = 0;
    let crossed = 0;
    for (let s = 0; s < 300; s++) {
      const rng = Rng.fromSeed(`walk-${s}`);
      const startSlot = rng.int(0, 115);
      let run = at(rng.chance(0.5) ? DORM : COURT, 5, rng.chance(0.5) ? 5 : 18, 's', startSlot);
      if (run.world.location.zone === COURT) run = at(COURT, 12, 16, 's', startSlot);
      for (let i = 0; i < 120; i++) {
        const cmd: GameCommand = rng.chance(0.85) ? { type: 'step', dir: rng.pick(FACINGS) } : { type: 'interact', target: rng.pick(targets) };
        const r = reduce(run, cmd, content);
        if (r.run.calendar.slot !== startSlot) throw new Error(`seed ${s}: ${JSON.stringify(cmd)} advanced the slot`);
        if (r.events.some((e) => e.type === 'moved')) moved++;
        if (r.events.some((e) => e.type === 'zone_entered')) crossed++;
        run = deepFreeze(r.run);
      }
    }
    expect(moved).toBeGreaterThan(300 * 100 * 0.5);
    expect(crossed).toBeGreaterThan(0);
  });
});
