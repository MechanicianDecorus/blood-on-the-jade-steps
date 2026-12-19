/** core/rules/conditions (docs/07 §3): every variant, evaluated on a frozen run. */
import { describe, expect, it } from 'vitest';
import { evaluateCondition } from '../../../src/core/rules/conditions';
import type { Condition } from '../../../src/core/schema';
import { content, frozenRun } from '../../helpers/run';

// Day 15 (full moon), Night; arranged so that every case below is TRUE.
const run = frozenRun((d) => {
  d.calendar.slot = 14 * 4 + 3;
  d.calendar.weather[14] = 'mist';
  d.world.flags.push('flag.test');
  d.world.clues.push('clue.stele_rubbing');
  d.world.quests['quest.ledger_of_lies'] = 'rumor';
  d.character.traits.push('trait.keen_nose');
  d.character.fateTags.push('fate.whistleblower');
  d.character.cultivation.layer = 4;
  d.character.afflictions.toxicity = 40;
  d.social.attitude['npc.steward_pang'] = 15;
  d.social.favors['npc.steward_pang'] = 2;
  d.social.standing.stewardry = 30;
  d.merit.earned = 120;
  d.merit.spent = 20;
  d.rivals['npc.zhao_tiehan']!.exposed = true;
  d.rivals['npc.zhao_tiehan']!.lastAction = 'spar';
  d.carriedEchoes.push('echo.cinnabar_memory');
  d.rivals['npc.hua_yue']!.pact = 'allied';
});

/** One TRUE case per variant: adding a Condition kind without a case fails to compile. */
const TRUE_CASES: { readonly [K in Condition['kind']]: Extract<Condition, { kind: K }> } = {
  all: { kind: 'all', of: [{ kind: 'flag', flag: 'flag.test' }, { kind: 'layer_at_least', layer: 4 }] },
  any: { kind: 'any', of: [{ kind: 'flag', flag: 'flag.missing' }, { kind: 'flag', flag: 'flag.test' }] },
  not: { kind: 'not', cond: { kind: 'flag', flag: 'flag.missing' } },
  flag: { kind: 'flag', flag: 'flag.origin_apothecary' },
  day_between: { kind: 'day_between', min: 14, max: 16 },
  time_slot: { kind: 'time_slot', slots: ['night'] },
  weather: { kind: 'weather', weathers: ['clear', 'mist'] },
  moon: { kind: 'moon', phases: ['full'] },
  in_zone: { kind: 'in_zone', zone: 'zone.bamboo_dormitories' },
  attribute_at_least: { kind: 'attribute_at_least', attribute: 'spirit', value: 12 },
  skill_at_least: { kind: 'skill_at_least', skill: 'alchemy', value: 25 },
  layer_at_least: { kind: 'layer_at_least', layer: 4 },
  has_item: { kind: 'has_item', item: 'item.herb_dewdrop_grass', qty: 3 },
  origin: { kind: 'origin', origin: 'origin.fallen_apothecary' },
  root_grade: { kind: 'root_grade', grade: 'dual' },
  trait: { kind: 'trait', trait: 'trait.keen_nose' },
  fate: { kind: 'fate', tag: 'fate.whistleblower' },
  knows: { kind: 'knows', knowledge: 'know.cinnabar_sheen' },
  clue_known: { kind: 'clue_known', clue: 'clue.stele_rubbing' },
  quest_stage: { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'rumor' },
  standing_at_least: { kind: 'standing_at_least', faction: 'stewardry', value: 30 },
  attitude_at_least: { kind: 'attitude_at_least', npc: 'npc.steward_pang', value: 15 },
  favor_at_least: { kind: 'favor_at_least', npc: 'npc.steward_pang', value: 2 },
  spirit_stones_at_least: { kind: 'spirit_stones_at_least', amount: 25 },
  merit_at_least: { kind: 'merit_at_least', amount: 100 },
  affliction_at_least: { kind: 'affliction_at_least', setback: 'pill_toxicity', value: 40 },
  rival_exposed: { kind: 'rival_exposed', rival: 'npc.zhao_tiehan' },
  rival_action: { kind: 'rival_action', rival: 'npc.zhao_tiehan', actions: ['spar', 'chore'] },
  echo_carried: { kind: 'echo_carried', echo: 'echo.cinnabar_memory' },
  pact: { kind: 'pact', rival: 'npc.hua_yue', pact: 'allied' },
  quest_status: { kind: 'quest_status', quest: 'quest.ledger_of_lies', status: 'active' },
};

describe('evaluateCondition', () => {
  for (const [kind, cond] of Object.entries(TRUE_CASES)) {
    it(`${kind}: true when it holds, false when negated`, () => {
      expect(evaluateCondition(run, cond, content)).toBe(true);
      expect(evaluateCondition(run, { kind: 'not', cond }, content)).toBe(false);
    });
  }

  it('empty all is true, empty any is false', () => {
    expect(evaluateCondition(run, { kind: 'all', of: [] }, content)).toBe(true);
    expect(evaluateCondition(run, { kind: 'any', of: [] }, content)).toBe(false);
  });

  it('thresholds are inclusive and missing records read as 0', () => {
    expect(evaluateCondition(run, { kind: 'merit_at_least', amount: 101 }, content)).toBe(false);
    expect(evaluateCondition(run, { kind: 'has_item', item: 'item.herb_dewdrop_grass', qty: 4 }, content)).toBe(false);
    expect(evaluateCondition(run, { kind: 'attitude_at_least', npc: 'npc.nobody', value: 0 }, content)).toBe(true);
    expect(evaluateCondition(run, { kind: 'favor_at_least', npc: 'npc.nobody', value: 1 }, content)).toBe(false);
    expect(evaluateCondition(run, { kind: 'rival_exposed', rival: 'npc.nobody' }, content)).toBe(false);
  });

  it('quest_status reads unstarted, active and the terminal kind', () => {
    const q = (quest: `quest.${string}`, status: 'unstarted' | 'active' | 'success' | 'failure' | 'neutral') =>
      evaluateCondition(run, { kind: 'quest_status', quest, status }, content);
    expect(q('quest.false_canon', 'unstarted')).toBe(true);
    expect(q('quest.ledger_of_lies', 'unstarted')).toBe(false);
    const ended = frozenRun((d) => {
      d.world.quests['quest.ledger_of_lies'] = 'buried';
    });
    expect(evaluateCondition(ended, { kind: 'quest_status', quest: 'quest.ledger_of_lies', status: 'failure' }, content)).toBe(true);
    expect(evaluateCondition(ended, { kind: 'quest_status', quest: 'quest.ledger_of_lies', status: 'active' }, content)).toBe(false);
    expect(evaluateCondition(run, { kind: 'pact', rival: 'npc.lan_qiuye', pact: 'none' }, content)).toBe(true);
  });

  it('reads base attributes, not modified ones (no recursion through modifiers)', () => {
    const r = frozenRun((d) => {
      d.character.attributes.spirit = 9;
    });
    expect(evaluateCondition(r, { kind: 'attribute_at_least', attribute: 'spirit', value: 10 }, content)).toBe(false);
  });
});
