/**
 * Character creation (docs/06 §2, docs/08 M6 gate): the point-buy, root picks,
 * the trait budget with refunding flaws, exclusive pairs, unlock rules against
 * the default empty meta, and what each of the six origins puts into a run.
 */
import { describe, expect, it } from 'vitest';
import {
  ATTRIBUTE_BASE,
  ATTRIBUTE_CREATION_MAX,
  ATTRIBUTE_MAX,
  ATTRIBUTE_POINTS,
  TRAIT_POINTS,
} from '../../../src/core/constants';
import {
  attributePointsLeft,
  isUnlocked,
  traitPointsLeft,
  unlockHint,
  validateCreation,
} from '../../../src/core/character/creation';
import { createMeta } from '../../../src/core/meta/profile';
import { createRun } from '../../../src/core/run/createRun';
import type { OriginId, TraitId } from '../../../src/core/schema';
import { choices, content, meta } from '../../helpers/run';

const valid = (overrides: Parameters<typeof choices>[0] = {}) => validateCreation(choices(overrides), meta, content);
const BASE_ORIGINS = ['origin.fallen_apothecary', 'origin.disgraced_duelist', 'origin.desperate_beggar', 'origin.exiled_heir'] as const;
const LOCKED_ORIGINS = ['origin.thunderstruck_woodcutter', 'origin.pill_poisoned_orphan'] as const;

describe('the content of creation (docs/06 §2)', () => {
  it('six origins (four open, two behind echoes), thirteen traits (Cold Eyes since M7), six fate tags', () => {
    expect(content.origins.all.map((o) => o.id)).toEqual([...BASE_ORIGINS, ...LOCKED_ORIGINS]);
    for (const id of BASE_ORIGINS) expect(content.origins.get(id).unlock).toEqual({ kind: 'base' });
    for (const id of LOCKED_ORIGINS) expect(content.origins.get(id).unlock.kind).toBe('echo');
    expect(content.traits.all.map((t) => t.id)).toEqual([
      'trait.keen_nose',
      'trait.iron_stomach',
      'trait.steady_hands',
      'trait.light_sleeper',
      'trait.silver_tongue',
      'trait.deep_lungs',
      'trait.ledger_eye',
      'trait.cold_eyes',
      'trait.gullible',
      'trait.frail',
      'trait.greedy_breath',
      'trait.indebted',
      'trait.tone_deaf',
    ]);
    expect(content.fateTags.all.map((f) => f.id)).toEqual([
      'fate.whistleblower',
      'fate.ledger_buyer',
      'fate.ruthless',
      'fate.merciful',
      'fate.oathbreaker',
      'fate.rats_friend',
    ]);
  });

  it('flaws cost negative points; exclusive pairs are symmetric', () => {
    for (const t of content.traits.all) {
      for (const other of t.exclusiveWith) expect(content.traits.get(other).exclusiveWith, `${t.id} ↔ ${other}`).toContain(t.id);
      if (['trait.gullible', 'trait.frail', 'trait.greedy_breath', 'trait.indebted', 'trait.tone_deaf'].includes(t.id))
        expect(t.cost).toBeLessThan(0);
      else expect(t.cost).toBeGreaterThan(0);
    }
  });

  it('every origin grants items, a manual and knowledge that exist', () => {
    for (const o of content.origins.all) {
      expect(o.startingItems.length, o.id).toBeGreaterThan(0);
      for (const g of o.startingItems) expect(content.items.find(g.item), `${o.id} ${g.item}`).toBeDefined();
      for (const m of o.startingManuals) expect(content.manuals.find(m)).toBeDefined();
      for (const k of o.startingKnowledge) expect(content.knowledge.find(k)).toBeDefined();
      for (const q of o.exclusiveQuests) expect(content.quests.get(q).origin).toBe(o.id);
    }
  });
});

describe('validateCreation', () => {
  it('accepts every base origin with the default empty meta', () => {
    for (const origin of BASE_ORIGINS) expect(valid({ origin }), origin).toEqual([]);
  });

  it('refuses a locked origin until its echo is earned', () => {
    for (const origin of LOCKED_ORIGINS) {
      expect(valid({ origin })).toEqual([`origin ${origin} is locked`]);
      const rule = content.origins.get(origin).unlock;
      if (rule.kind !== 'echo') throw new Error('expected an echo unlock');
      const earned = { ...createMeta('profile.test'), echoes: [rule.echo] };
      expect(validateCreation(choices({ origin }), earned, content)).toEqual([]);
      expect(unlockHint(rule, content)).toContain(content.echoes.get(rule.echo).name);
    }
  });

  it('point-buy: 10 points over a base of 8, at most 14 in any attribute', () => {
    expect(ATTRIBUTE_BASE + ATTRIBUTE_POINTS / 2 > ATTRIBUTE_CREATION_MAX).toBe(false);
    expect(valid({ attributeSpend: { spirit: 6, willpower: 4 } })).toEqual([]);
    expect(valid({ attributeSpend: { spirit: 7 } })).toEqual(['spirit: 15 exceeds the creation cap 14']);
    expect(valid({ attributeSpend: { spirit: 6, willpower: 5 } })).toEqual(['attribute spend 11 exceeds 10 points']);
    expect(valid({ attributeSpend: { spirit: -1 } })).toEqual(['spirit: spend must be a non-negative integer']);
    expect(valid({ attributeSpend: { luck: 2 } as never })).toEqual(['unknown attribute luck']);
    expect(attributePointsLeft({ constitution: 3, agility: 2 })).toBe(5);
  });

  it('spirit roots take exactly their element picks, distinct and base', () => {
    expect(valid({ root: 'root.single_heavenly', rootElements: ['fire'] })).toEqual([]);
    expect(valid({ root: 'root.tri', rootElements: ['metal', 'earth', 'water'] })).toEqual([]);
    expect(valid({ root: 'root.mottled', rootElements: [] })).toEqual([]);
    expect(valid({ root: 'root.dual', rootElements: ['fire'] })).toEqual(['root root.dual needs 2 element pick(s), got 1']);
    expect(valid({ root: 'root.dual', rootElements: ['fire', 'fire'] })).toEqual(['root element picks must be distinct']);
    expect(valid({ root: 'root.single_heavenly', rootElements: ['lightning' as never] })).toEqual([
      'root element picks must be base elements',
    ]);
  });

  it('traits: 3 points, flaws refund, exclusive pairs refused, locked ones refused', () => {
    expect(TRAIT_POINTS).toBe(3);
    const t = (...ids: string[]) => valid({ traits: ids as TraitId[] });
    expect(t('trait.keen_nose', 'trait.light_sleeper')).toEqual([]);
    expect(t('trait.keen_nose', 'trait.iron_stomach')).toEqual(['traits cost 4, more than 3 points']);
    // Two flaws buy back the room: 2 + 2 + 2 − 2 − 1 = 3.
    expect(t('trait.keen_nose', 'trait.iron_stomach', 'trait.steady_hands', 'trait.frail', 'trait.tone_deaf')).toEqual([]);
    expect(traitPointsLeft(['trait.keen_nose', 'trait.iron_stomach', 'trait.frail'] as TraitId[], content)).toBe(1);
    expect(t('trait.silver_tongue', 'trait.tone_deaf')).toEqual([
      'trait.silver_tongue excludes trait.tone_deaf',
      'trait.tone_deaf excludes trait.silver_tongue',
    ]);
    expect(t('trait.ledger_eye')).toEqual(['trait trait.ledger_eye is locked']);
    expect(t('trait.keen_nose', 'trait.keen_nose')[0]).toBe('traits must be distinct');
  });

  it('the unlock rule reads only the meta and the chosen origin', () => {
    const c = choices();
    const m = createMeta('profile.x');
    expect(isUnlocked({ kind: 'base' }, 'x', [], m, c)).toBe(true);
    expect(isUnlocked({ kind: 'echo', echo: 'echo.ledger_sight' }, 'x', [], m, c)).toBe(false);
    expect(isUnlocked({ kind: 'echo', echo: 'echo.ledger_sight' }, 'x', ['x'], m, c)).toBe(true);
    expect(isUnlocked({ kind: 'origin', origin: 'origin.fallen_apothecary' }, 'x', [], m, c)).toBe(true);
    expect(isUnlocked({ kind: 'origin', origin: 'origin.exiled_heir' }, 'x', [], m, c)).toBe(false);
  });

  it('names, seeds and malformed input are refused without throwing', () => {
    expect(valid({ name: '' })).toEqual(['name must be 1–24 characters']);
    expect(valid({ name: 'x'.repeat(25) })).toEqual(['name must be 1–24 characters']);
    expect(valid({ seed: '' })).toEqual(['seed must be a non-empty string']);
    expect(() => validateCreation({} as never, meta, content)).not.toThrow();
    expect(validateCreation({} as never, meta, content).length).toBeGreaterThan(0);
  });
});

describe('createRun applies the origin (docs/06 §2.1)', () => {
  const run = (origin: OriginId, extra: Parameters<typeof choices>[0] = {}) => {
    const r = createRun(choices({ origin, ...extra }), meta, content);
    if (!r.ok) throw new Error(r.errors.join('; '));
    return r.run;
  };

  it('attributes: base + spend + origin bonus, never past 20', () => {
    const heir = run('origin.exiled_heir', { attributeSpend: { comprehension: 6, willpower: 4 } });
    expect(heir.character.attributes).toMatchObject({ comprehension: 16, willpower: 13, constitution: 8 });
    for (const v of Object.values(heir.character.attributes)) expect(v).toBeLessThanOrEqual(ATTRIBUTE_MAX);
  });

  it('each base origin starts its own quest, standings, stones and knowledge', () => {
    const golden: Record<(typeof BASE_ORIGINS)[number], { quest: string; stones: number; knows: string | null }> = {
      'origin.fallen_apothecary': { quest: 'quest.masters_last_recipe', stones: 25, knows: 'know.cinnabar_sheen' },
      'origin.disgraced_duelist': { quest: 'quest.the_thrown_duel', stones: 15, knows: 'know.duelist_eye' },
      'origin.desperate_beggar': { quest: 'quest.whose_scroll', stones: 5, knows: null },
      'origin.exiled_heir': { quest: 'quest.blood_of_the_branch', stones: 40, knows: 'know.clan_seal_cuts' },
    };
    for (const origin of BASE_ORIGINS) {
      const r = run(origin);
      const g = golden[origin];
      const def = content.origins.get(origin);
      expect(Object.keys(r.world.quests), origin).toEqual([g.quest]);
      expect(r.inventory.spiritStones, origin).toBe(g.stones);
      if (g.knows) expect(r.world.knowledge, origin).toContain(g.knows);
      for (const [f, v] of Object.entries(def.standing)) expect(r.social.standing[f as never], `${origin} ${f}`).toBe(v);
      for (const gift of def.startingItems) expect(r.inventory.items.some((i) => i.def === gift.item), `${origin} ${gift.item}`).toBe(true);
    }
  });

  it('origin quests are locked to their origin', () => {
    const r = run('origin.fallen_apothecary');
    expect(r.world.quests['quest.the_thrown_duel']).toBeUndefined();
  });

  it('the Pill-Poisoned Orphan starts poisoned but warded; trait favors and knowledge apply', () => {
    const rule = content.origins.get('origin.pill_poisoned_orphan').unlock;
    if (rule.kind !== 'echo') throw new Error('expected an echo unlock');
    const r = createRun(choices({ origin: 'origin.pill_poisoned_orphan' }), { ...meta, echoes: [rule.echo] }, content);
    if (!r.ok) throw new Error(r.errors.join('; '));
    expect(r.run.character.afflictions).toMatchObject({ foundationPurity: 70, toxicity: 30 });
    expect(r.run.world.flags).toContain('flag.toxic_ward');
    const indebted = run('origin.desperate_beggar', { traits: ['trait.indebted'] });
    expect(indebted.social.favors['npc.lame_feng']).toBeLessThan(0);
  });
});
