/**
 * Data-integrity & design-invariant tests for M0 registries. Every later
 * registry gets the same treatment (docs/01 §7.1–7.2): ids unique and namespaced,
 * references resolve, tuning tables monotonic, design rules machine-checked.
 */
import { describe, expect, it } from 'vitest';
import {
  COUNTER_OUTCOMES,
  INTENT_CLASSES,
  QUALITY_TIERS,
  STANCES,
  TELEGRAPHED_INTENT_CLASSES,
} from '../../src/core/schema';
import { counterMatrix, counterOutcomes, qualityTiers, realmLayers, roots, stances } from '../../src/data';

describe('spirit roots', () => {
  it('ids are namespaced and every base grade is present', () => {
    for (const r of roots.all) expect(r.id).toMatch(/^root\.[a-z_]+$/);
    const grades = new Set(roots.all.map((r) => r.grade));
    for (const g of ['single', 'dual', 'tri', 'mottled', 'variant']) expect(grades.has(g as never)).toBe(true);
  });

  it('picked roots have no fixed elements; fixed roots pick none', () => {
    for (const r of roots.all) {
      if (r.elementPicks > 0) expect(r.fixedElements).toHaveLength(0);
      else expect(r.fixedElements.length).toBeGreaterThan(0);
    }
  });

  it('purity trade-off: more elements → slower cultivation, weaker affinity', () => {
    const order = ['root.single_heavenly', 'root.dual', 'root.tri', 'root.mottled'] as const;
    const defs = order.map((id) => roots.get(id));
    for (let i = 1; i < defs.length; i++) {
      expect(defs[i]!.cultivationSpeed).toBeLessThan(defs[i - 1]!.cultivationSpeed);
      expect(defs[i]!.rootAffinity).toBeLessThanOrEqual(defs[i - 1]!.rootAffinity);
      expect(defs[i]!.breakthroughTierDelta).toBeGreaterThanOrEqual(defs[i - 1]!.breakthroughTierDelta);
    }
  });

  it('variant roots are never base unlocks (Samsara gates them)', () => {
    for (const r of roots.all.filter((x) => x.grade === 'variant')) expect(r.unlock.kind).not.toBe('base');
  });
});

describe('stances & counter matrix (docs/05 §4)', () => {
  it('registry covers exactly the four stances', () => {
    expect(stances.all.map((s) => s.id).sort()).toEqual([...STANCES].sort());
    expect(counterOutcomes.all.map((o) => o.id).sort()).toEqual([...COUNTER_OUTCOMES].sort());
  });

  it('matrix is total over intent classes × stances', () => {
    for (const ic of INTENT_CLASSES) for (const st of STANCES) {
      expect(COUNTER_OUTCOMES).toContain(counterMatrix[ic][st]);
    }
  });

  it('each telegraphed class has exactly one counter stance and one exposed stance', () => {
    for (const ic of TELEGRAPHED_INTENT_CLASSES) {
      const row = STANCES.map((st) => counterMatrix[ic][st]);
      expect(row.filter((o) => o === 'counter')).toHaveLength(1);
      expect(row.filter((o) => o === 'exposed')).toHaveLength(1);
    }
  });

  it('each stance counters exactly one telegraph and is exposed to exactly one', () => {
    for (const st of STANCES) {
      const col = TELEGRAPHED_INTENT_CLASSES.map((ic) => counterMatrix[ic][st]);
      expect(col.filter((o) => o === 'counter')).toHaveLength(1);
      expect(col.filter((o) => o === 'exposed')).toHaveLength(1);
    }
  });

  it('a basic strike can never be countered or expose you', () => {
    for (const st of STANCES) expect(['mitigate', 'neutral']).toContain(counterMatrix.strike[st]);
  });

  it('outcome multipliers are ordered counter < mitigate < neutral < exposed', () => {
    const m = (id: (typeof COUNTER_OUTCOMES)[number]) => counterOutcomes.get(id).damageTakenMult;
    expect(m('counter')).toBeLessThan(m('mitigate'));
    expect(m('mitigate')).toBeLessThan(m('neutral'));
    expect(m('neutral')).toBeLessThan(m('exposed'));
    expect(counterOutcomes.all.filter((o) => o.triggersCounterArt).map((o) => o.id)).toEqual(['counter']);
  });

  it('every stance has a base counter (used when no Counter-Art is slotted)', () => {
    for (const s of stances.all) expect(s.baseCounter.length).toBeGreaterThan(0);
  });
});

describe('quality tiers', () => {
  it('covers every tier in ascending power and value', () => {
    expect(qualityTiers.all.map((t) => t.id)).toEqual([...QUALITY_TIERS]);
    for (let i = 1; i < qualityTiers.all.length; i++) {
      expect(qualityTiers.all[i]!.powerMult).toBeGreaterThan(qualityTiers.all[i - 1]!.powerMult);
      expect(qualityTiers.all[i]!.valueMult).toBeGreaterThan(qualityTiers.all[i - 1]!.valueMult);
    }
  });
});

describe('realm ladder (docs/04 §1)', () => {
  it('layers 1..9 contiguous, thresholds and bonuses increasing', () => {
    expect(realmLayers.map((l) => l.layer)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (let i = 1; i < realmLayers.length; i++) {
      expect(realmLayers[i]!.progressToNext).toBeGreaterThan(realmLayers[i - 1]!.progressToNext);
      expect(realmLayers[i]!.hpBonus).toBeGreaterThan(realmLayers[i - 1]!.hpBonus);
    }
  });

  it('bottlenecks sit at layers 3, 6 and 9', () => {
    expect(realmLayers.filter((l) => l.bottleneck).map((l) => l.layer)).toEqual([3, 6, 9]);
  });

  it('cumulative milestones quoted in the docs hold (L4=470, L6=1170, L7=1690)', () => {
    const cumulativeTo = (layer: number) =>
      realmLayers.filter((l) => l.layer < layer).reduce((acc, l) => acc + l.progressToNext, 0);
    expect(cumulativeTo(4)).toBe(470);
    expect(cumulativeTo(6)).toBe(1170);
    expect(cumulativeTo(7)).toBe(1690);
  });
});
