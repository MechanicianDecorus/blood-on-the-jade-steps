import { describe, expect, it } from 'vitest';
import {
  ELEMENT_ADVANTAGE,
  ELEMENT_DISADVANTAGE,
  GENERATES,
  OVERCOMES,
  baseElement,
  elementalMultiplier,
  generates,
  overcomes,
} from '../../src/core';
import { ELEMENTS, VARIANT_ELEMENTS } from '../../src/core/schema';

describe('Wu Xing cycles', () => {
  it('both cycles are single 5-cycles visiting every element', () => {
    for (const cycle of [GENERATES, OVERCOMES]) {
      const seen = new Set<string>();
      let e: (typeof ELEMENTS)[number] = 'wood';
      for (let i = 0; i < 5; i++) {
        seen.add(e);
        e = cycle[e];
      }
      expect(e).toBe('wood');
      expect(seen.size).toBe(5);
    }
  });

  it('overcoming skips one step of the generating cycle (classical relation)', () => {
    for (const e of ELEMENTS) expect(OVERCOMES[e]).toBe(GENERATES[GENERATES[e]]);
  });

  it('variants resolve to their parents', () => {
    expect(baseElement('lightning')).toBe('wood');
    expect(baseElement('ice')).toBe('water');
    expect(baseElement('venom')).toBe('earth');
    for (const v of VARIANT_ELEMENTS) expect(ELEMENTS).toContain(baseElement(v));
  });
});

describe('elementalMultiplier', () => {
  it('advantage, disadvantage, neutral', () => {
    expect(elementalMultiplier('water', 'fire')).toBe(ELEMENT_ADVANTAGE);
    expect(elementalMultiplier('fire', 'water')).toBe(ELEMENT_DISADVANTAGE);
    expect(elementalMultiplier('wood', 'fire')).toBe(1);
    expect(elementalMultiplier('wood', 'wood')).toBe(1);
  });

  it("'none' is always neutral", () => {
    for (const e of ELEMENTS) {
      expect(elementalMultiplier('none', e)).toBe(1);
      expect(elementalMultiplier(e, 'none')).toBe(1);
    }
  });

  it('variants inherit parent relations (lightning=wood overcomes earth)', () => {
    expect(elementalMultiplier('lightning', 'earth')).toBe(ELEMENT_ADVANTAGE);
    expect(elementalMultiplier('metal', 'lightning')).toBe(ELEMENT_ADVANTAGE);
    expect(overcomes('ice', 'fire')).toBe(true);
    expect(generates('venom', 'metal')).toBe(true);
  });

  it('is never both advantaged and disadvantaged', () => {
    const all = [...ELEMENTS, ...VARIANT_ELEMENTS];
    for (const a of all) for (const b of all) {
      expect(overcomes(a, b) && overcomes(b, a)).toBe(false);
    }
  });
});
