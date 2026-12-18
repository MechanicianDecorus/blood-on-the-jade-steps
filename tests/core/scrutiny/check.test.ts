/**
 * Scrutiny checks and appraisals (docs/06 §4.2–4.4, docs/08 M5 gate).
 *
 *   scrutiny value = skill + 2·(attribute − 10) + Σ modifiers + knowledge + closer look + d21
 *   ≥ concealment → revealed; ≥ concealment − 15 → suspicion; else deceived
 *
 * Appraisers roll their own skill on the 'scrutiny' stream, see only their
 * domains, and a bribed appraiser's verdict is inverted (exactly 3 days).
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import { applyEffects } from '../../../src/core/rules/effects';
import { isBribed } from '../../../src/core/scrutiny/appraise';
import {
  CRITICAL_ROLL,
  SUSPICION_BAND,
  bestOutcome,
  classify,
  knowledgeBonus,
  rollScrutiny,
  scrutinyBase,
  skillCheck,
  skillCheckBase,
  skillCheckChance,
} from '../../../src/core/scrutiny/check';
import type { GameCommand, HiddenFlaw, ItemId, ItemInstanceId, NpcId, RngStream, RunSaveState, SkillCheckDef } from '../../../src/core/schema';
import { RNG_STREAMS } from '../../../src/core/schema';
import { FLAW_HEAVY_METAL, FLAW_POISON_NEEDLE } from '../../../src/data/flaws';
import { content, draftOf, newRun } from '../../helpers/run';
import { atSlot, peekCheckRoll, standNear } from '../../helpers/sect';

const FACES = 21;

describe('classify: the three bands of a look', () => {
  it('reveals at concealment, suspects down to concealment − 15, is deceived below', () => {
    expect(SUSPICION_BAND).toBe(15);
    expect(classify(50, 50)).toBe('revealed');
    expect(classify(80, 50)).toBe('revealed');
    expect(classify(49, 50)).toBe('suspicion');
    expect(classify(35, 50)).toBe('suspicion');
    expect(classify(34, 50)).toBe('deceived');
  });

  it('keeps the better of two outcomes', () => {
    expect(bestOutcome('deceived', 'suspicion')).toBe('suspicion');
    expect(bestOutcome('revealed', 'suspicion')).toBe('revealed');
    expect(bestOutcome('deceived', 'deceived')).toBe('deceived');
  });
});

describe('scrutinyBase and knowledge', () => {
  it('counts each skill point once and each attribute point twice', () => {
    const run = newRun();
    const base = scrutinyBase(run, content, 'alchemical');
    const sharper = draftOf(run);
    sharper.character.skills.alchemy += 7;
    sharper.character.attributes.spirit += 1;
    expect(scrutinyBase(sharper, content, 'alchemical')).toBe(base + 7 + 2);
    // Another domain reads another skill and attribute.
    expect(scrutinyBase(sharper, content, 'martial')).toBe(scrutinyBase(run, content, 'martial'));
  });

  it('adds a known tell only against its own flaw kinds in its domain', () => {
    const run = draftOf(newRun());
    run.world.knowledge = [];
    expect(knowledgeBonus(run, content, 'alchemical', 'heavy_metal')).toBe(0);
    run.world.knowledge.push('know.cinnabar_sheen');
    expect(knowledgeBonus(run, content, 'alchemical', 'heavy_metal')).toBe(20);
    expect(knowledgeBonus(run, content, 'alchemical', 'rotten_binder')).toBe(0);
    expect(knowledgeBonus(run, content, 'scriptural', 'heavy_metal')).toBe(0);
    expect(knowledgeBonus(run, content, 'alchemical', undefined)).toBe(0);
  });
});

function streamsBut(before: RunSaveState, after: RunSaveState, stream: RngStream): RngStream[] {
  return RNG_STREAMS.filter((s) => s !== stream && JSON.stringify(before.rng[s]) !== JSON.stringify(after.rng[s]));
}

describe('the d21 rolls', () => {
  it('rollScrutiny is uniform over −10..+10 and touches only the scrutiny stream', () => {
    const start = newRun();
    const draft = draftOf(start);
    const counts = new Map<number, number>();
    for (let i = 0; i < FACES * 400; i++) {
      const r = rollScrutiny(draft);
      counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: FACES }, (_, i) => i - 10));
    for (const n of counts.values()) expect(n).toBeGreaterThan(300); // 400 expected per face
    expect(streamsBut(start, draft, 'scrutiny')).toEqual([]);
  });

  const listen: SkillCheckDef = { label: 'Listen in', skill: 'social_perception', attribute: 'agility', difficulty: 0, revealOdds: true };

  it('skillCheckChance is the exact share of the 21 faces that pass', () => {
    const run = newRun();
    const base = skillCheckBase(run, content, listen);
    for (let difficulty = base - 14; difficulty <= base + 14; difficulty++) {
      const pass = Array.from({ length: FACES }, (_, i) => i - 10).filter((r) => base + r >= difficulty).length;
      expect(skillCheckChance(run, content, { ...listen, difficulty })).toBeCloseTo(pass / FACES, 12);
    }
    expect(skillCheckChance(run, content, { ...listen, difficulty: base + 11 })).toBe(0);
    expect(skillCheckChance(run, content, { ...listen, difficulty: base - 10 })).toBe(1);
  });

  it('an untrained check reads 3 × the attribute', () => {
    const run = newRun();
    expect(skillCheckBase(run, content, { attribute: 'willpower' })).toBe(3 * run.character.attributes.willpower);
  });

  it('skillCheck rolls the npc stream; a failure on −8 or lower is critical', () => {
    const start = newRun();
    const base = skillCheckBase(start, content, listen);
    let critical = 0;
    let draft = draftOf(start);
    for (let i = 0; i < 300; i++) {
      const before = draftOf(draft);
      const expected = peekCheckRoll(draft, 'npc');
      const res = skillCheck(draft, content, { ...listen, difficulty: base + 5 });
      expect(res.roll).toBe(expected);
      expect(res.success).toBe(base + expected >= base + 5);
      expect(res.critical).toBe(!res.success && expected <= CRITICAL_ROLL);
      expect(streamsBut(before, draft, 'npc')).toEqual([]);
      if (res.critical) critical++;
      draft = draftOf(draft);
    }
    expect(critical).toBeGreaterThan(0);
  });
});

/** The disciple beside an appraiser, holding `flaws` on a fresh thing. */
function withThing(run: RunSaveState, item: ItemId, flaws: readonly HiddenFlaw[]): { run: RunSaveState; id: ItemInstanceId } {
  const given = applyEffects(run, [{ kind: 'give_item', item, qty: 1, source: 'black_market', flaws: [...flaws] }], content).run;
  return { run: given, id: given.inventory.items.at(-1)!.id };
}

function appraise(run: RunSaveState, appraiser: NpcId, item: ItemInstanceId, payWith: 'spirit_stones' | 'favor' = 'spirit_stones') {
  return reduce(run, { type: 'request_appraisal', appraiser, item, payWith } satisfies GameCommand, content);
}

const denial = (events: readonly { type: string }[]): string | null =>
  (events.find((e) => e.type === 'denied') as { reason: string } | undefined)?.reason ?? null;

describe('request_appraisal', () => {
  const night = standNear(atSlot(newRun(), 3), 'npc.auntie_rong');

  it("Auntie Rong rolls her own skill (55) against each flaw she can judge", () => {
    for (let i = 0; i < 40; i++) {
      // A different seed each time gives a different roll; heavy metal (45) is always within her reach.
      const seeded = standNear(atSlot(newRun({ seed: `appraise-${i}` }), 3), 'npc.auntie_rong');
      const { run, id } = withThing(seeded, 'item.wpn_iron_sabre', [FLAW_POISON_NEEDLE]);
      const r = peekCheckRoll(run, 'scrutiny');
      const res = appraise(run, 'npc.auntie_rong', id);
      expect(denial(res.events)).toBeNull();
      const a = res.run.inventory.items.find((x) => x.id === id)!.appraisals.at(-1)!;
      const outcome = classify(55 + r, FLAW_POISON_NEEDLE.concealment);
      expect(a).toMatchObject({ by: 'npc.auntie_rong', outcome, verdict: outcome === 'revealed' ? 'flawed' : 'suspicious' });
      expect(res.run.inventory.spiritStones).toBe(run.inventory.spiritStones - 4);
      expect(res.events).toContainEqual(expect.objectContaining({ type: 'scrutiny', by: 'npc.auntie_rong', subject: id, perceived: a.verdict }));
    }
  });

  it('flaws outside the appraiser’s domains go unseen', () => {
    const morning = standNear(atSlot(newRun(), 1), 'npc.instructor_kuang');
    const { run, id } = withThing(morning, 'item.pill_qi_gathering', [FLAW_HEAVY_METAL]);
    const a = appraise(run, 'npc.instructor_kuang', id).run.inventory.items.find((x) => x.id === id)!.appraisals.at(-1)!;
    expect(a).toMatchObject({ outcome: 'deceived', verdict: 'genuine', revealed: [], suspected: [] });
  });

  it('charges the fee the appraiser takes, once per thing per slot', () => {
    const { run, id } = withThing(night, 'item.pill_qi_gathering', [FLAW_HEAVY_METAL]);
    expect(denial(appraise(run, 'npc.auntie_rong', id, 'favor').events)).toBe('Auntie Rong will not trade on favors');
    const once = appraise(run, 'npc.auntie_rong', id).run;
    expect(denial(appraise(once, 'npc.auntie_rong', id).events)).toBe('Auntie Rong has already looked at that today');
    const poor = draftOf(run);
    poor.inventory.spiritStones = 3;
    expect(denial(appraise(poor, 'npc.auntie_rong', id).events)).toBe('Auntie Rong asks 4 Spirit Stones');
    expect(denial(appraise(atSlot(run, 1), 'npc.auntie_rong', id).events)).not.toBeNull(); // she keeps night hours
  });

  it('a bribed appraiser inverts the verdict and names nothing, while the record keeps the truth', () => {
    const bought = draftOf(night);
    bought.world.bribes.push({ appraiser: 'npc.auntie_rong', by: 'npc.lan_qiuye', until: bought.calendar.slot + 1 });
    const flawed = withThing(bought, 'item.pill_qi_gathering', [FLAW_HEAVY_METAL]);
    const lied = appraise(flawed.run, 'npc.auntie_rong', flawed.id).run;
    expect(lied.inventory.items.find((x) => x.id === flawed.id)!.appraisals.at(-1)).toMatchObject({
      outcome: 'revealed',
      verdict: 'genuine',
      revealed: [],
      suspected: [],
    });
    expect(lied.stats.timesDeceived).toBe(flawed.run.stats.timesDeceived + 1);
    const clean = withThing(bought, 'item.pill_qi_gathering', []);
    const smeared = appraise(clean.run, 'npc.auntie_rong', clean.id).run;
    expect(smeared.inventory.items.find((x) => x.id === clean.id)!.appraisals.at(-1)!.verdict).toBe('suspicious');
  });

  it('a bribe holds until its `until` slot, exclusive', () => {
    const run = draftOf(night);
    run.world.bribes.push({ appraiser: 'npc.auntie_rong', by: 'npc.lan_qiuye', until: 20 });
    expect(isBribed(run, 'npc.auntie_rong', 19)).toBe(true);
    expect(isBribed(run, 'npc.auntie_rong', 20)).toBe(false);
    expect(isBribed(run, 'npc.pill_master_ouyang', 19)).toBe(false);
  });
});
