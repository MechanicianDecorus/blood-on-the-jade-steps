/**
 * The drowned moon on the landing (docs/02 §3.5, docs/08 M7): the disc sits on
 * the Moon-Drinking Pool's water, OFFSET from the pool's middle and mirrored
 * (bite +1), and only where the spot touches water.
 */
import { describe, expect, it } from 'vitest';
import { buildContentDB } from '../../src/data/contentDb';
import { MOON_OFFSET, MOON_RADIUS, moonDiscFor } from '../../src/engine/diorama/moonPool';
import { planDiorama } from '../../src/engine/diorama/plan';

const db = buildContentDB();

describe('moonDiscFor', () => {
  const gate = planDiorama(db.zones.get('zone.mountain_gate'));
  const qiyu = db.qiyu.get('qiyu.drowned_moon');

  it('the Drowned Moon spot lies on the ninth landing, beside the pool', () => {
    expect(qiyu.zone).toBe('zone.mountain_gate');
    const pool = gate.water.filter((w) => qiyu.spot.some((t) => Math.abs(w.x - t.x) <= 1 && Math.abs(w.z - t.y) <= 1));
    expect(pool.map((w) => [w.x, w.z])).toEqual([
      [24, 2],
      [25, 2],
    ]);
  });

  it('places the disc offset from the pool centre, mirrored, within the water', () => {
    const disc = moonDiscFor(gate, qiyu.spot);
    expect(disc).toEqual({ x: 25 + MOON_OFFSET.x, z: 2.5 + MOON_OFFSET.z, radius: MOON_RADIUS, bite: 1 });
    expect(disc!.x).not.toBe(25);
    // Every edge of the disc is over a pool tile.
    for (const [dx, dz] of [[disc!.radius, 0], [-disc!.radius, 0], [0, disc!.radius], [0, -disc!.radius]] as const)
      expect(gate.water.some((w) => Math.floor(disc!.x + dx) === w.x && Math.floor(disc!.z + dz) === w.z)).toBe(true);
  });

  it('no water near the spot, no disc', () => {
    expect(moonDiscFor(gate, [{ x: 13, y: 18 }])).toBeNull();
    expect(moonDiscFor(gate, [])).toBeNull();
  });
});
