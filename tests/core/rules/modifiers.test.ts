/** core/rules/modifiers (docs/07 §3): the stacking rule and every collection source. */
import { describe, expect, it } from 'vitest';
import { applyModifiers, collectModifiers, modified, sameTarget, scaleModifier } from '../../../src/core/rules/modifiers';
import type { Modifier, ModifierTarget } from '../../../src/core/schema';
import { content, frozenRun } from '../../helpers/run';

const DEF: ModifierTarget = { kind: 'derived', stat: 'defense' };
const mod = (op: 'add' | 'mul', value: number, target: ModifierTarget = DEF): Modifier => ({ target, op, value });

describe('applyModifiers: (base + Σadd) × Πmul', () => {
  it('adds before multiplying, regardless of order', () => {
    const mods = [mod('mul', 1.5), mod('add', 2), mod('mul', 2), mod('add', 3)];
    expect(applyModifiers(10, mods, DEF)).toBe(45);
    expect(applyModifiers(10, [...mods].reverse(), DEF)).toBe(45);
  });

  it('ignores modifiers aimed at other targets', () => {
    expect(applyModifiers(10, [mod('add', 5, { kind: 'derived', stat: 'speed' })], DEF)).toBe(10);
    expect(applyModifiers(7, [], DEF)).toBe(7);
  });

  it('matches targets on every key field', () => {
    expect(sameTarget({ kind: 'minigame', minigame: 'qi_gathering', param: 'yield' }, { kind: 'minigame', minigame: 'qi_gathering', param: 'yield' })).toBe(true);
    expect(sameTarget({ kind: 'minigame', minigame: 'qi_gathering', param: 'yield' }, { kind: 'minigame', minigame: 'qi_gathering', param: 'hint_count' })).toBe(false);
    expect(sameTarget({ kind: 'cultivation_gain' }, { kind: 'cultivation_gain' })).toBe(true);
    expect(sameTarget({ kind: 'cultivation_gain' }, { kind: 'merit_gain' })).toBe(false);
    expect(sameTarget({ kind: 'price', market: 'hall' }, { kind: 'price', market: 'black_market' })).toBe(false);
  });

  it('scales magnitude for quality tiers', () => {
    expect(scaleModifier(mod('add', 4), 1.5).value).toBe(6);
    expect(scaleModifier(mod('mul', 1.2), 1.5).value).toBeCloseTo(1.3, 10);
  });
});

describe('collectModifiers', () => {
  it('collects root, traits and fate tags', () => {
    const run = frozenRun(
      (d) => {
        d.character.fateTags.push('fate.whistleblower');
      },
      { root: 'root.mottled', rootElements: [], traits: ['trait.keen_nose'] },
    );
    const mods = collectModifiers(run, content);
    expect(applyModifiers(0, mods, { kind: 'skill', skill: 'alchemy' })).toBe(10);
    // Keen Nose +15, and the Fallen Apothecary's Pill Pavilion standing (−20) reads Suspected Poisoner (−5).
    expect(applyModifiers(0, mods, { kind: 'scrutiny', domain: 'alchemical' })).toBe(10);
    expect(applyModifiers(10, mods, { kind: 'standing_gain', faction: 'stewardry' })).toBe(5);
  });

  it('includes the active stance and its slotted passive only when a stance is given', () => {
    const run = frozenRun((d) => {
      d.character.loadout.stances.guard.passive = 'tech.steady_heart';
    });
    expect(modified(run, content, DEF, 100)).toBe(100);
    expect(modified(run, content, DEF, 100, 'guard')).toBeCloseTo(126, 10); // ×1.2 stance ×1.05 passive
    expect(modified(run, content, DEF, 100, 'evade')).toBe(100);
  });

  it('scales an equipped relic by its tier powerMult', () => {
    const run = frozenRun((d) => {
      d.inventory.items.push({
        id: 'ii.99',
        def: 'item.relic_moon_drinking_scabbard',
        qty: 1,
        flaws: [],
        provenance: { source: 'qiyu', slot: 0 },
        appraisals: [],
        bound: true,
      });
      d.character.loadout.relics[0] = 'ii.99';
    });
    // mid_spirit powerMult 1.55: 1 + 0.1 × 1.55 (the scabbard strengthens Iron Deflect counters)
    expect(modified(run, content, { kind: 'counter_power', stance: 'guard' }, 1)).toBeCloseTo(1.155, 10);
  });

  it('applies only the highest active stage of a setback', () => {
    const at = (qd: number) =>
      modified(
        frozenRun((d) => {
          d.character.afflictions.qiDeviation = qd;
        }),
        content,
        { kind: 'cultivation_gain' },
        1,
      );
    expect(at(0)).toBe(1);
    expect(at(1)).toBeCloseTo(0.9, 10);
    expect(at(3)).toBeCloseTo(0.7, 10);
  });

  it('applies only the highest qualifying faction rank', () => {
    const at = (standing: number) =>
      modified(
        frozenRun((d) => {
          d.social.standing.stewardry = standing;
        }),
        content,
        { kind: 'merit_gain' },
        100,
      );
    expect(at(-60)).toBeCloseTo(90, 10); // below every rank, the lowest still holds
    expect(at(-50)).toBeCloseTo(90, 10);
    expect(at(0)).toBe(100);
    expect(at(30)).toBe(100); // Reliable Hand: price perk only
    expect(at(75)).toBeCloseTo(110, 10);
  });

  it('honours `when` gates against the run', () => {
    const gated: Modifier = { ...mod('add', 5), when: { kind: 'flag', flag: 'flag.test_gate' } };
    const withGate = (flag: boolean) =>
      frozenRun((d) => {
        d.character.fateTags.push('fate.whistleblower');
        if (flag) d.world.flags.push('flag.test_gate');
      });
    const patched = {
      ...content,
      fateTags: {
        ...content.fateTags,
        find: (id: string) => (id === 'fate.whistleblower' ? { ...content.fateTags.get('fate.whistleblower'), modifiers: [gated] } : undefined),
      },
    } as typeof content;
    expect(modified(withGate(false), patched, DEF, 10)).toBe(10);
    expect(modified(withGate(true), patched, DEF, 10)).toBe(15);
  });
});
