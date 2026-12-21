/**
 * The No-Stat-Bloat Invariant (docs/06 §8.3, docs/08 M7 gate): a veteran
 * profile holding all twelve echoes, every unlock they grant, karma and fifty
 * epitaphs, creating a run with the SAME choices and nothing carried, gets the
 * same run as a blank profile: the same derived stats in every stance, the
 * same starting resources, the same everything but the run id. Samsara grants
 * options and knowledge, never stats.
 */
import { describe, expect, it } from 'vitest';
import { deriveCharacterStats } from '../../../src/core/character/derive';
import { createMeta } from '../../../src/core/meta/profile';
import { createRun } from '../../../src/core/run/createRun';
import type { CreationChoices, RunSaveState } from '../../../src/core/schema';
import { QUALITY_TIERS, STANCES } from '../../../src/core/schema';
import { choices, content } from '../../helpers/run';
import { veteranMeta } from '../../helpers/samsara';

const VARIANTS: readonly Partial<CreationChoices>[] = [
  {},
  { origin: 'origin.disgraced_duelist', root: 'root.single_heavenly', rootElements: ['metal'] },
  { origin: 'origin.desperate_beggar', root: 'root.mottled', rootElements: [], traits: ['trait.keen_nose'] },
  { origin: 'origin.exiled_heir', root: 'root.tri', rootElements: ['fire', 'earth', 'metal'], attributeSpend: { constitution: 6, agility: 4 } },
];

const sameRun = (a: RunSaveState, b: RunSaveState) => expect({ ...a, runId: '' }).toEqual({ ...b, runId: '' });

describe('the veteran profile', () => {
  it('holds all twelve echoes and every unlock they grant', () => {
    const meta = veteranMeta();
    expect([...meta.echoes].sort()).toEqual(content.echoes.all.map((e) => e.id).sort());
    expect(meta.unlockedOrigins).toEqual(['origin.pill_poisoned_orphan', 'origin.thunderstruck_woodcutter']);
    expect(meta.unlockedRoots).toEqual(['root.variant_venom', 'root.variant_ice']);
    expect(meta.unlockedTraits).toEqual(['trait.ledger_eye', 'trait.cold_eyes']);
    expect(meta.heirlooms).toEqual(['item.heirloom_lucky_copper', 'item.heirloom_practice_blade']);
    expect(meta.totalRuns).toBe(3);
    expect(meta.karma).toEqual({ virtuous: 3, ruthless: 3 });
  });
});

describe('No-Stat-Bloat (docs/06 §8.3)', () => {
  const veteran = veteranMeta();
  const blank = createMeta('profile.blank');

  it.each(VARIANTS.map((v, i) => [i, v] as const))('variant %i: the same choices make the same run, carrying nothing', (_, v) => {
    const a = createRun(choices(v), veteran, content);
    const b = createRun(choices(v), blank, content);
    if (!a.ok || !b.ok) throw new Error(`createRun failed: ${JSON.stringify([a, b])}`);
    sameRun(a.run, b.run);
    expect(a.run.runId).not.toBe(b.run.runId);
    expect(deriveCharacterStats(a.run, content)).toEqual(deriveCharacterStats(b.run, content));
    for (const s of STANCES) expect(deriveCharacterStats(a.run, content, s)).toEqual(deriveCharacterStats(b.run, content, s));
    // Starting resources, spelled out.
    expect([a.run.character.hp, a.run.character.qi, a.run.inventory.spiritStones, a.run.merit]).toEqual([
      b.run.character.hp,
      b.run.character.qi,
      b.run.inventory.spiritStones,
      b.run.merit,
    ]);
    expect(a.run.character.attributes).toEqual(b.run.character.attributes);
    expect(a.run.character.afflictions).toEqual(b.run.character.afflictions);
  });

  it('every echo grant is an option or knowledge, and every heirloom is at most Low-Spirit', () => {
    const allowed = new Set(['origin', 'root', 'trait', 'heirloom', 'knowledge', 'clues']);
    for (const e of content.echoes.all) {
      for (const g of e.grants) expect(allowed.has(g.kind)).toBe(true);
      if (e.kind === 'unlock') expect(e.burden).toBe(0);
      else expect(e.burden).toBeGreaterThan(0);
    }
    const heirlooms = content.echoes.all.flatMap((e) => e.grants.flatMap((g) => (g.kind === 'heirloom' ? [g.item] : [])));
    expect(heirlooms).toHaveLength(2);
    for (const id of heirlooms) expect(QUALITY_TIERS.indexOf(content.items.get(id).tier)).toBeLessThanOrEqual(QUALITY_TIERS.indexOf('low_spirit'));
  });

  it('memory knowledge never carries attribute, realm or currency modifiers', () => {
    const memory = content.echoes.all.filter((e) => e.kind === 'memory').flatMap((e) => e.grants.flatMap((g) => (g.kind === 'knowledge' ? [g.knowledge] : [])));
    for (const id of memory) {
      const k = content.knowledge.get(id);
      expect(Object.keys(k).sort()).not.toContain('modifiers');
    }
  });
});
