/**
 * Dev-only run patches (docs/01 §4.3, docs/08 M2): teleport and set-slot are
 * pure, refuse bad input with a reason, and never mutate their input.
 */
import { describe, expect, it } from 'vitest';
import { TOTAL_SLOTS } from '../../../src/core/constants';
import { devSetAfflictions, devSetSlot, devTeleport } from '../../../src/core/run/devTools';
import { assertRunInvariants } from '../../../src/core/run/invariants';
import { content, frozenRun } from '../../helpers/run';

const COURT = 'zone.outer_courtyard';

describe('devTeleport', () => {
  it('moves to a zone spawn by default, keeping the facing', () => {
    const run = frozenRun();
    const r = devTeleport(run, COURT, null, content);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const spawn = content.zones.all.find((z) => z.id === COURT)!.spawn;
    expect(r.run.world.location).toEqual({ zone: COURT, tile: spawn, facing: run.world.location.facing });
    expect(run.world.location.zone).toBe('zone.bamboo_dormitories');
  });

  it('moves to a named walkable tile', () => {
    const r = devTeleport(frozenRun(), COURT, { x: 24, y: 8 }, content);
    expect(r.ok && r.run.world.location.tile).toEqual({ x: 24, y: 8 });
  });

  it('refuses unknown zones, blocked tiles and exit tiles', () => {
    const run = frozenRun();
    expect(devTeleport(run, 'zone.nowhere' as never, null, content)).toEqual({ ok: false, reason: 'unknown zone zone.nowhere' });
    expect(devTeleport(run, 'zone.bamboo_dormitories', { x: 0, y: 0 }, content).ok).toBe(false);
    expect(devTeleport(run, 'zone.bamboo_dormitories', { x: 99, y: 2 }, content).ok).toBe(false);
    const exit = devTeleport(run, 'zone.bamboo_dormitories', { x: 22, y: 0 }, content);
    expect(exit.ok === false && exit.reason).toMatch(/exit tile/);
  });
});

describe('devSetSlot', () => {
  it('jumps the calendar and clears the per-slot keys', () => {
    const run = frozenRun((d) => {
      d.world.slotKeys = ['examined:obj.dorm_chest'];
    });
    const r = devSetSlot(run, 3);
    expect(r.ok && r.run.calendar.slot).toBe(3);
    expect(r.ok && r.run.world.slotKeys).toEqual([]);
    expect(run.calendar.slot).toBe(0);
  });

  it('refuses out-of-range slots and runs that are mid-activity, in battle or over', () => {
    expect(devSetSlot(frozenRun(), -1).ok).toBe(false);
    expect(devSetSlot(frozenRun(), TOTAL_SLOTS).ok).toBe(false);
    expect(devSetSlot(frozenRun(), 1.5).ok).toBe(false);
    expect(devSetSlot(frozenRun(), TOTAL_SLOTS - 1).ok).toBe(true);
    const ended = frozenRun((d) => {
      d.ended = { kind: 'abandoned', slot: 0, cause: 'test', assessment: null };
    });
    expect(devSetSlot(ended, 2)).toEqual({ ok: false, reason: 'the run has ended' });
  });
});

describe('devSetAfflictions (M8: the affliction soundscape and setback overlay checks)', () => {
  it('sets afflictions within their ranges without touching the input', () => {
    const run = frozenRun();
    const r = devSetAfflictions(run, { qiDeviation: 3, heartDemon: 5, toxicity: 70, injury: 1 }, content);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.run.character.afflictions).toMatchObject({ qiDeviation: 3, heartDemon: 5, toxicity: 70, injury: 1 });
    expect(run.character.afflictions.heartDemon).toBe(0);
    expect(() => assertRunInvariants(r.run, content)).not.toThrow();
  });

  it('refuses a fatal Qi Deviation, fractions and out-of-range values', () => {
    expect(devSetAfflictions(frozenRun(), { qiDeviation: 4 }, content).ok).toBe(false);
    expect(devSetAfflictions(frozenRun(), { heartDemon: 6 }, content).ok).toBe(false);
    expect(devSetAfflictions(frozenRun(), { toxicity: 50.5 }, content).ok).toBe(false);
    expect(devSetAfflictions(frozenRun(), { injury: -1 }, content).ok).toBe(false);
  });
});
