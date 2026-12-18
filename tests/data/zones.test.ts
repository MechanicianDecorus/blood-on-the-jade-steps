/**
 * M2 gate (docs/08 M2, docs/03 §7): the authored zone maps are legal. Rows are
 * rectangular and fully legended, heights are digits, walkable neighbours stay
 * climbable (≤ 1 step, ≤ 2 beside stairs), exits are walkable, bidirectional
 * and land beside the way back, and the spawn reaches every exit, walkable
 * tile and interactable by BFS. The validator itself is proven to catch each
 * broken rule on doctored copies.
 */
import { describe, expect, it } from 'vitest';
import type { ZoneDef } from '../../src/core/schema';
import {
  DIRECTION_DELTAS,
  heightAt,
  maxRiseBetween,
  reachableTiles,
  stairsProfile,
  tileAt,
  validateZone,
  validateZoneLinks,
} from '../../src/core/world/zones';
import { BAMBOO_DORMITORIES, OUTER_COURTYARD, ZONES } from '../../src/data/zones';
import { content } from '../helpers/run';

const withRow = (zone: ZoneDef, layer: 'terrain' | 'heights', y: number, x: number, ch: string): ZoneDef => {
  const rows = [...zone.map[layer]];
  const row = rows[y] ?? '';
  rows[y] = row.slice(0, x) + ch + row.slice(x + 1);
  return { ...zone, map: { ...zone.map, [layer]: rows } };
};

describe('M2 zones', () => {
  it('both zones are in the ContentDB, the dormitories first (new runs start there)', () => {
    expect(content.zones.all.map((z) => z.id)).toEqual(['zone.bamboo_dormitories', 'zone.outer_courtyard']);
  });

  it.each(ZONES.map((z) => [z.id, z] as const))('%s is legal and fully reachable', (_id, zone) => {
    expect(validateZone(zone)).toEqual([]);
    const { width, height } = zone.map;
    // Dense, not large (docs/03 §7).
    expect(width).toBeGreaterThanOrEqual(24);
    expect(width).toBeLessThanOrEqual(32);
    expect(height).toBeGreaterThanOrEqual(16);
    expect(height).toBeLessThanOrEqual(20);
    // Every legend key is used and every height is a digit.
    const used = new Set(zone.map.terrain.join(''));
    expect([...used].sort()).toEqual(Object.keys(zone.map.legend).sort());
    for (const row of zone.map.heights) expect(row).toMatch(new RegExp(`^[0-9]{${width}}$`));
    // At least three things to examine per zone.
    expect(zone.interactables.length).toBeGreaterThanOrEqual(3);
  });

  it.each(ZONES.map((z) => [z.id, z] as const))('%s: walkable neighbours differ by ≤ 1 step, ≤ 2 beside stairs', (_id, zone) => {
    for (let y = 0; y < zone.map.height; y++) {
      for (let x = 0; x < zone.map.width; x++) {
        const a = tileAt(zone, x, y);
        if (!a?.walkable) continue;
        for (const d of [DIRECTION_DELTAS.e, DIRECTION_DELTAS.s]) {
          const b = tileAt(zone, x + d.dx, y + d.dy);
          if (!b?.walkable) continue;
          const rise = Math.abs(heightAt(zone, x, y)! - heightAt(zone, x + d.dx, y + d.dy)!);
          expect(rise, `${zone.id} ${x},${y}`).toBeLessThanOrEqual(maxRiseBetween(a, b));
        }
      }
    }
  });

  it('exits connect the two zones in both directions, beside the way back', () => {
    expect(validateZoneLinks(ZONES)).toEqual([]);
    const [toCourt] = BAMBOO_DORMITORIES.exits;
    const [toDorm] = OUTER_COURTYARD.exits;
    expect(toCourt?.to).toBe('zone.outer_courtyard');
    expect(toDorm?.to).toBe('zone.bamboo_dormitories');
    // The whole ContentDB agrees (validate.ts runs the same checks).
    expect(validateZoneLinks(content.zones.all)).toEqual([]);
  });

  it('the dormitories hold the M2 set pieces', () => {
    const z = BAMBOO_DORMITORIES;
    const kinds = Object.fromEntries(z.interactables.map((o) => [o.id, o.kind]));
    expect(kinds).toMatchObject({
      'obj.dorm_meditation_mat': 'activity',
      'obj.dorm_chest': 'container',
      'obj.dorm_thin_wall': 'examine',
      'obj.dorm_stone_basin': 'examine',
    });
    const terrains = new Set(Object.values(z.map.legend).map((t) => t.terrain));
    for (const t of ['bamboo', 'wall', 'wood_deck', 'stairs', 'shallow_water', 'water', 'flagstone'] as const) expect(terrains).toContain(t);
    // The dorm hall is a roof group the player can stand inside (roof cutaway).
    const roofed = Object.entries(z.map.legend).filter(([, t]) => t.roof === 'dorm_hall' && t.walkable);
    expect(roofed.length).toBeGreaterThan(0);
    // The thin wall is the Night eavesdrop spot (docs/03 §7).
    expect(z.interactables.find((o) => o.id === 'obj.dorm_thin_wall')?.available).toEqual({ kind: 'time_slot', slots: ['night'] });
  });

  it('the courtyard holds the M2 set pieces', () => {
    const z = OUTER_COURTYARD;
    const ids = z.interactables.map((o) => o.id);
    for (const id of ['obj.court_notice_board', 'obj.court_infirmary', 'obj.court_well', 'obj.court_sweeper_broom'] as const)
      expect(ids).toContain(id);
    expect(z.interactables.find((o) => o.id === 'obj.court_infirmary')?.activity).toBe('treatment');
    const terrains = new Set(Object.values(z.map.legend).map((t) => t.terrain));
    for (const t of ['flagstone', 'stairs', 'water', 'shallow_water', 'bamboo', 'wall'] as const) expect(terrains).toContain(t);
  });

  it('stairs ramp toward the higher landing they serve', () => {
    // Dorm veranda stairs climb north from the yard (2) to the veranda (4).
    expect(stairsProfile(BAMBOO_DORMITORIES, 5, 9)).toEqual({ low: 2, high: 4, toward: 'n' });
    // Courtyard: grand stairs north, west stairs east, infirmary-side stairs west.
    expect(stairsProfile(OUTER_COURTYARD, 12, 14)).toEqual({ low: 2, high: 4, toward: 'n' });
    expect(stairsProfile(OUTER_COURTYARD, 5, 8)).toEqual({ low: 2, high: 4, toward: 'e' });
    expect(stairsProfile(OUTER_COURTYARD, 20, 6)).toEqual({ low: 2, high: 4, toward: 'w' });
  });

  it('BFS reach is pinned (a map edit that strands ground fails loudly)', () => {
    const count = (z: ZoneDef) => reachableTiles(z, z.spawn).filter(Boolean).length;
    expect(count(BAMBOO_DORMITORIES)).toBe(279);
    expect(count(OUTER_COURTYARD)).toBe(333);
  });
});

describe('zone validator catches broken maps', () => {
  const dorm = BAMBOO_DORMITORIES;

  it('ragged rows and unknown legend keys', () => {
    const ragged = { ...dorm, map: { ...dorm.map, terrain: [...dorm.map.terrain.slice(0, -1), 'BB'] } };
    expect(validateZone(ragged).join('\n')).toMatch(/terrain row 17 is 2 wide/);
    expect(validateZone(withRow(dorm, 'terrain', 10, 5, 'Q')).join('\n')).toMatch(/unknown legend key "Q"/);
    expect(validateZone(withRow(dorm, 'heights', 10, 5, 'x')).join('\n')).toMatch(/height at 5,10 is not a digit/);
  });

  it('a cliff between walkable neighbours', () => {
    // Raise one yard tile to 5: steps of 3 against its neighbours.
    expect(validateZone(withRow(dorm, 'heights', 12, 12, '5')).join('\n')).toMatch(/height step 3 between/);
  });

  it('stranded ground, unreachable interactables and blocked exits', () => {
    // Brick up both hall doors: the cells become unreachable from a yard spawn.
    const yardSpawn = { ...dorm, spawn: { x: 12, y: 12 } };
    const sealed = withRow(withRow(yardSpawn, 'terrain', 7, 5, '#'), 'terrain', 7, 11, '#');
    const problems = validateZone(sealed).join('\n');
    expect(problems).toMatch(/walkable tile 5,5 is unreachable from spawn/);
    expect(problems).toMatch(/interactable obj.dorm_meditation_mat cannot be reached/);
    expect(validateZone(withRow(dorm, 'terrain', 0, 22, 'B')).join('\n')).toMatch(/exit 0 tile 22,0 is not walkable/);
  });

  it('one-way exits', () => {
    const court = { ...OUTER_COURTYARD, exits: [] };
    expect(validateZoneLinks([dorm, court]).join('\n')).toMatch(/no exit leads back/);
    expect(validateZoneLinks([dorm])).toEqual([`zone.bamboo_dormitories exit 0 → zone.outer_courtyard: unknown zone`]);
    expect(validateZoneLinks([dorm], () => true)).toEqual([]);
  });
});
