import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../src/core';

interface Thing {
  readonly id: `thing.${string}`;
  readonly n: number;
}

describe('createRegistry', () => {
  const reg = createRegistry<Thing['id'], Thing>('things', [
    { id: 'thing.a', n: 1 },
    { id: 'thing.b', n: 2 },
  ]);

  it('indexes by id and preserves order', () => {
    expect(reg.get('thing.b').n).toBe(2);
    expect(reg.all.map((t) => t.id)).toEqual(['thing.a', 'thing.b']);
    expect(reg.has('thing.a')).toBe(true);
    expect(reg.has('thing.zzz')).toBe(false);
    expect(reg.find('thing.zzz')).toBeUndefined();
  });

  it('throws a descriptive error on unknown ids', () => {
    expect(() => reg.get('thing.missing')).toThrow(/\[registry:things\] unknown id "thing.missing"/);
  });

  it('rejects duplicate ids at construction', () => {
    expect(() =>
      createRegistry<Thing['id'], Thing>('dupes', [
        { id: 'thing.x', n: 1 },
        { id: 'thing.x', n: 2 },
      ]),
    ).toThrow(/duplicate id "thing.x"/);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(reg)).toBe(true);
    expect(Object.isFrozen(reg.all)).toBe(true);
  });
});
