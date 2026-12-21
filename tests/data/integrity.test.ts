/**
 * Data-integrity & design-invariant tests for M0 registries (and, since M3,
 * the combat content: Counter-Art invariant, enemies, encounters). Every later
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
import { validateContent } from '../../src/core/content/validate';
import { buildContentDB, counterMatrix, counterOutcomes, qualityTiers, realmLayers, roots, stances } from '../../src/data';
import { PENDING_REFERENCES } from './pending';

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

// ── M3 combat content (docs/05, docs/08 M3) ──────────────────────────────────
describe('combat content (M3)', () => {
  const db = buildContentDB();
  /** The one art allowed to turn an exposed read into mitigation (docs/05 §4.3): the Drowned Moon's forbidden reward. */
  const FORBIDDEN_ALLOWLIST = new Set(['tech.reflected_moon_counter']);

  it('the M3 combat ContentDB validates against the pending ledger', () => {
    expect(validateContent(db, { pending: PENDING_REFERENCES })).toEqual([]);
  });

  it('M7: the pending ledger is burned to zero, and the ContentDB validates with no ledger at all', () => {
    expect(PENDING_REFERENCES.size).toBe(0);
    expect(validateContent(db, { pending: new Set<string>() })).toEqual([]);
  });

  it('Counter-Art invariant: arts upgrade mitigate/neutral, never an exposed read', () => {
    const arts = db.techniques.all.filter((t) => t.role === 'counter_art');
    expect(arts.length).toBeGreaterThanOrEqual(2);
    for (const art of arts) {
      expect(art.answers?.length, art.id).toBeGreaterThan(0);
      if (art.tags.includes('forbidden')) expect(FORBIDDEN_ALLOWLIST.has(art.id), art.id).toBe(true);
      for (const stance of art.stances)
        for (const cls of art.answers ?? []) {
          const base = db.counterMatrix[cls][stance];
          // An art answering a class its stance is exposed to would be the forbidden exception.
          if (base === 'exposed') expect(FORBIDDEN_ALLOWLIST.has(art.id), `${art.id} answers ${cls} in ${stance}`).toBe(true);
        }
    }
    expect(db.techniques.get('tech.reflected_moon_counter').tags).toContain('forbidden');
  });

  it('twelve enemies (six M3 foes, the M4 Heart-Demon reflection, five M5 rivals) spanning every AI kind and at least four Wu Xing elements', () => {
    expect(db.enemies.all).toHaveLength(12);
    expect(new Set(db.enemies.all.map((e) => e.ai.kind))).toEqual(new Set(['sequence', 'weighted', 'rules']));
    expect(new Set(db.enemies.all.map((e) => e.element)).size).toBeGreaterThanOrEqual(5);
    for (const e of db.enemies.all) {
      expect(e.sprite, e.id).toMatch(/^sprite\./);
      expect(e.intents.length, e.id).toBeGreaterThanOrEqual(2);
      for (const i of e.intents) expect(db.intents.find(i), `${e.id} → ${i}`).toBeDefined();
    }
  });

  it('twenty-three encounters (eight M3 fights, the M4 Tribulation, five M5 rival spars, nine M6 quest and summit duels) in four arenas', () => {
    expect(db.encounters.all).toHaveLength(23);
    expect(new Set(db.encounters.all.map((e) => e.context))).toEqual(new Set(['spar', 'ambush', 'beast', 'duel', 'assessment']));
    expect(new Set(db.encounters.all.map((e) => e.arena))).toEqual(
      new Set(['arena.stone_ring', 'arena.forest_clearing', 'arena.back_alley', 'arena.jade_summit']),
    );
    // One summit duel per rival: the Day 30 bracket is non-lethal and cannot be fled.
    const summit = db.encounters.all.filter((e) => e.context === 'assessment');
    expect(summit.map((e) => e.enemies[0]?.enemy).sort()).toEqual(db.rivals.all.map((r) => r.combatant).sort());
    for (const enc of summit) expect(enc).toMatchObject({ arena: 'arena.jade_summit', lethal: false, fleeable: false });
    for (const enc of db.encounters.all) {
      expect(enc.enemies.length, enc.id).toBeGreaterThan(0);
      expect(enc.enemies.length).toBeLessThanOrEqual(6);
      expect(new Set(enc.enemies.map((s) => s.slot)).size).toBe(enc.enemies.length);
      // A spar is never lethal; a lethal fight is never a spar.
      if (enc.context === 'spar') expect(enc.lethal).toBe(false);
    }
  });

  it('the fireburst talisman and the rusted dagger are defined and wired', () => {
    const fire = db.techniques.get('tech.talisman_fireburst');
    expect(fire).toMatchObject({ manual: null, role: 'active' });
    expect(fire.tags).toContain('talisman');
    expect(fire.effects.some((e) => e.kind === 'damage' && e.element === 'fire')).toBe(true);
    const flame = db.items.get('item.talisman_flame');
    expect(flame).toMatchObject({ kind: 'talisman', technique: 'tech.talisman_fireburst' });
    const dagger = db.items.get('item.wpn_rusted_dagger');
    expect(dagger).toMatchObject({ kind: 'weapon', weaponKind: 'dagger' });
    expect(PENDING_REFERENCES.has('tech.talisman_fireburst')).toBe(false);
    expect(PENDING_REFERENCES.has('item.wpn_rusted_dagger')).toBe(false);
  });

  it('every intent is reachable by some enemy, and every technique by a manual, a talisman or an inheritance', () => {
    const used = new Set(db.enemies.all.flatMap((e) => e.intents));
    for (const i of db.intents.all) expect(used.has(i.id), i.id).toBe(true);
    const taught = new Set(db.manuals.all.flatMap((m) => m.unlocks.map((u) => u.technique)));
    const burned = new Set(db.items.all.flatMap((i) => (i.kind === 'talisman' ? [i.technique] : [])));
    const inherited = new Set(db.qiyu.all.flatMap((q) => q.rewards.flatMap((r) => (r.kind === 'forbidden_art' ? [r.technique] : []))));
    for (const t of db.techniques.all) expect(taught.has(t.id) || burned.has(t.id) || inherited.has(t.id), t.id).toBe(true);
  });
});
