/**
 * The pure diorama builder (docs/02 §3.1): face culling, the cutaway rule for
 * camera-facing walls, stair ramps, water surfaces and roof groups, pinned on
 * the two M2 zones.
 */
import { describe, expect, it } from 'vitest';
import { BAMBOO_DORMITORIES, OUTER_COURTYARD } from '../../src/data/zones';
import { FACE_BIT, WATER_DROP, planDiorama, roofOver, standPoint } from '../../src/engine/diorama/plan';

const dorm = planDiorama(BAMBOO_DORMITORIES);
const court = planDiorama(OUTER_COURTYARD);
const column = (plan: typeof dorm, x: number, z: number) => plan.columns.find((c) => c.x === x && c.z === z)!;

describe('planDiorama', () => {
  it('emits one column per tile (no void in the M2 maps)', () => {
    expect(dorm.columns).toHaveLength(28 * 18);
    expect(court.columns).toHaveLength(30 * 20);
  });

  it('culls side faces hidden by an equal or taller neighbour', () => {
    // Hall floor (4,2): the north wall is taller and stays, so no face toward it.
    expect(column(dorm, 4, 2).sides).toBe(0);
    // The map's outer ring shows its cut-away cross-section.
    expect(column(dorm, 0, 5).sides & FACE_BIT.w).toBe(FACE_BIT.w);
    expect(column(dorm, 27, 17).sides & (FACE_BIT.e | FACE_BIT.s)).toBe(FACE_BIT.e | FACE_BIT.s);
  });

  it('marks camera-facing walls of a roof group and keeps faces they could expose', () => {
    expect(column(dorm, 4, 7)).toMatchObject({ kind: 'wall', roof: 'dorm_hall', frontWall: true });
    expect(column(dorm, 14, 4)).toMatchObject({ kind: 'wall', frontWall: true });
    expect(column(dorm, 4, 1).frontWall).toBe(false);
    expect(column(dorm, 8, 4).frontWall).toBe(false);
    expect(dorm.columns.filter((c) => c.frontWall)).toHaveLength(17);
    // The floor behind a lowerable wall keeps its south face; walls cut together hide each other.
    expect(column(dorm, 4, 6).sides & FACE_BIT.s).toBe(FACE_BIT.s);
    expect(column(dorm, 3, 7).sides & FACE_BIT.e).toBe(0);
  });

  it('turns stairs into ramps rising toward the higher landing', () => {
    expect(dorm.ramps).toEqual([
      { x: 5, z: 9, low: 1, high: 2, toward: 'n' },
      { x: 11, z: 9, low: 1, high: 2, toward: 'n' },
    ]);
    expect(court.ramps).toHaveLength(7);
  });

  it('floats each water body just below its lowest bank', () => {
    expect(new Set(dorm.water.map((t) => t.surface))).toEqual(new Set([1 - WATER_DROP]));
    expect(court.water.length).toBeGreaterThan(0);
    const shoreTexels = [...dorm.shore].filter((d) => d > 0).length;
    expect(shoreTexels).toBe(dorm.water.length * 16 * 16);
  });

  it('groups roofs by key with the eaves on the tallest wall', () => {
    expect(dorm.roofs).toEqual([{ key: 'dorm_hall', minX: 2, maxX: 14, minZ: 1, maxZ: 7, eave: 3.5, ridge: 'x' }]);
    expect(court.roofs).toEqual([{ key: 'infirmary', minX: 22, maxX: 28, minZ: 3, maxZ: 10, eave: 3, ridge: 'z' }]);
    expect(roofOver(BAMBOO_DORMITORIES, { x: 5, y: 5 })).toBe('dorm_hall');
    expect(roofOver(BAMBOO_DORMITORIES, { x: 5, y: 10 })).toBeNull();
  });

  it('places props and interactables on the ground they stand on', () => {
    const mat = dorm.props.find((p) => p.interactable === 'obj.dorm_meditation_mat');
    expect(mat).toEqual({ prop: 'meditation_mat', x: 4.5, z: 4.5, y: 2, interactable: 'obj.dorm_meditation_mat' });
    expect(standPoint(BAMBOO_DORMITORIES, { x: 5, y: 9 })).toEqual([5.5, 1.5, 9.5]);
  });

  it('is deterministic', () => {
    expect(planDiorama(BAMBOO_DORMITORIES)).toEqual(dorm);
  });
});
