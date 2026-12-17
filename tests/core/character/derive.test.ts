/** core/character/derive (docs/05 §3.1): formulas, the reference disciple, rounding once. */
import { describe, expect, it } from 'vitest';
import { deriveCharacterStats } from '../../../src/core/character/derive';
import type { RunSaveState } from '../../../src/core/schema';
import { content, frozenRun } from '../../helpers/run';

/** All attributes 10, a mortal sword, Layer I, no afflictions. */
function reference(arrange?: (d: RunSaveState) => void): RunSaveState {
  return frozenRun((d) => {
    for (const a of Object.keys(d.character.attributes) as (keyof typeof d.character.attributes)[]) {
      d.character.attributes[a] = 10;
    }
    d.inventory.items.push({
      id: 'ii.50',
      def: 'item.wpn_outer_sect_sword',
      qty: 1,
      flaws: [],
      provenance: { source: 'hall', slot: 0 },
      appraisals: [],
      bound: false,
    });
    d.character.loadout.weapon = 'ii.50';
    arrange?.(d);
  });
}

describe('deriveCharacterStats', () => {
  it('matches the docs/05 §3.1 reference disciple', () => {
    expect(deriveCharacterStats(reference(), content)).toEqual({
      max_hp: 140,
      max_qi: 80,
      max_posture: 70,
      speed: 20,
      attack: 31,
      defense: 8,
      qi_attack: 21,
      qi_defense: 13,
    });
  });

  it('applies layer bonuses, injury, toxicity and tempering', () => {
    const d = deriveCharacterStats(
      reference((r) => {
        r.character.cultivation.layer = 4;
        r.character.afflictions.injury = 2;
        r.character.afflictions.toxicity = 50;
        r.character.cultivation.temperingStage = 2;
      }),
      content,
    );
    expect(d.max_hp).toBe(140); // (80 + 60 + 35) × 0.8
    expect(d.max_qi).toBe(81); // (40 + 40 + 28) × 0.75
    expect(d.max_posture).toBe(80);
    expect(d.defense).toBe(11);
    expect(d.qi_attack).toBe(27);
    expect(d.qi_defense).toBe(16);
  });

  it('scales weapon power by quality tier (cracked dagger: round(9 × 0.8) = 7)', () => {
    const d = deriveCharacterStats(
      reference((r) => {
        r.character.loadout.weapon = r.inventory.items.find((i) => i.def === 'item.wpn_rusted_dagger')!.id;
      }),
      content,
    );
    expect(d.attack).toBe(26);
    expect(deriveCharacterStats(reference((r) => (r.character.loadout.weapon = null)), content).attack).toBe(19);
  });

  it('applies stance modifiers and rounds once per stat', () => {
    const run = reference((r) => {
      r.character.loadout.stances.guard.passive = 'tech.steady_heart';
    });
    expect(deriveCharacterStats(run, content, 'guard').defense).toBe(10); // 8 × 1.2 × 1.05 = 10.08
    expect(deriveCharacterStats(run, content, 'evade').speed).toBe(22); // 20 × 1.1
  });

  it('feeds attribute modifiers into the formulas', () => {
    const run = reference((r) => {
      r.character.cultivation.layer = 1;
    });
    const patched = {
      ...content,
      roots: {
        ...content.roots,
        find: (id: string) =>
          id === run.character.root.def
            ? { ...content.roots.get('root.dual'), modifiers: [{ target: { kind: 'attribute', attribute: 'constitution' }, op: 'add', value: 2 }] }
            : undefined,
      },
    } as typeof content;
    expect(deriveCharacterStats(run, patched).max_hp).toBe(152);
  });
});
