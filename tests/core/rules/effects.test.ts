/**
 * core/rules/effects (docs/07 §3): the single mutation path. Every variant runs
 * on a deep-frozen run (zero mutation), merit accounting is exact, quests,
 * manuals, battles and run ends behave.
 */
import { describe, expect, it } from 'vitest';
import { battleInvariantErrors } from '../../../src/core/combat/invariants';
import { applyEffects } from '../../../src/core/rules/effects';
import { netMerit } from '../../../src/core/run/selectors';
import type { Effect } from '../../../src/core/schema';
import { content, frozenRun, newRun } from '../../helpers/run';

/** One case per variant: adding an Effect kind without a case fails to compile. */
const ONE_OF_EACH: { readonly [K in Effect['kind']]: Extract<Effect, { kind: K }> } = {
  set_flag: { kind: 'set_flag', flag: 'flag.test' },
  clear_flag: { kind: 'clear_flag', flag: 'flag.origin_apothecary' },
  give_item: { kind: 'give_item', item: 'item.pill_qi_gathering', qty: 2, source: 'hall' },
  take_item: { kind: 'take_item', item: 'item.herb_dewdrop_grass', qty: 1 },
  take_instance: { kind: 'take_instance', instance: 'ii.1', qty: 1 },
  spirit_stones: { kind: 'spirit_stones', delta: 10 },
  merit: { kind: 'merit', delta: 20, reason: 'test' },
  standing: { kind: 'standing', faction: 'martial_hall', delta: 5 },
  attitude: { kind: 'attitude', npc: 'npc.steward_pang', delta: 7 },
  favor: { kind: 'favor', npc: 'npc.steward_pang', delta: 1 },
  setback: { kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'test' },
  cure: { kind: 'cure', setback: 'heart_demon', amount: 1 },
  vitals: { kind: 'vitals', hp: -10, qi: -5 },
  cultivation: { kind: 'cultivation', amount: 10 },
  tempering: { kind: 'tempering', amount: 30 },
  skill_xp: { kind: 'skill_xp', skill: 'talismancy', amount: 12 },
  manual_mastery: { kind: 'manual_mastery', manual: 'manual.outer_sect_sword', amount: 20 },
  fate_tag: { kind: 'fate_tag', tag: 'fate.whistleblower' },
  learn_knowledge: { kind: 'learn_knowledge', knowledge: 'know.azure_cloud_inversion' },
  clue: { kind: 'clue', clue: 'clue.yue_ballad' },
  quest_stage: { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'rumor' },
  learn_manual: { kind: 'learn_manual', manual: 'manual.azure_cloud_breathing', corrupted: false },
  learn_technique: { kind: 'learn_technique', technique: 'tech.reflected_moon_counter' },
  manual_cells: { kind: 'manual_cells', manual: 'manual.outer_sect_sword', cells: [3, 1, 1] },
  reveal_flaw: { kind: 'reveal_flaw', item: 'ii.1', flaw: 'heavy_metal' },
  breakthrough: { kind: 'breakthrough' },
  chance: { kind: 'chance', chance: 1, effects: [{ kind: 'skill_xp', skill: 'alchemy', amount: 1 }] },
  start_battle: { kind: 'start_battle', encounter: 'enc.foothill_ambush' },
  rival_merit: { kind: 'rival_merit', rival: 'npc.zhao_tiehan', delta: 15 },
  expose_rival: { kind: 'expose_rival', rival: 'npc.zhao_tiehan' },
  consume_slot: { kind: 'consume_slot', reason: 'test' },
  end_run: { kind: 'end_run', reason: 'abandoned', cause: 'test' },
  when: {
    kind: 'when',
    cond: { kind: 'flag', flag: 'flag.test' },
    effects: [{ kind: 'set_flag', flag: 'flag.when' }],
    otherwise: [{ kind: 'set_flag', flag: 'flag.otherwise' }],
  },
  pact: { kind: 'pact', rival: 'npc.hua_yue', pact: 'allied' },
  testimony: { kind: 'testimony', rival: 'npc.zhao_tiehan' },
};

describe('applyEffects: every variant, zero mutation', () => {
  const base = frozenRun();
  for (const [kind, effect] of Object.entries(ONE_OF_EACH)) {
    it(`${kind} leaves the frozen input untouched and returns a new run`, () => {
      const before = JSON.stringify(base);
      const { run } = applyEffects(base, [effect], content);
      expect(JSON.stringify(base)).toBe(before);
      expect(run).not.toBe(base);
    });
  }

  it('applies the whole table in order with the expected results', () => {
    const skip = new Set(['end_run', 'start_battle', 'breakthrough']);
    const effects = Object.values(ONE_OF_EACH).filter((e) => !skip.has(e.kind));
    const { run, events, consumeSlot } = applyEffects(base, effects, content);
    expect(run.world.flags).toEqual(['flag.test', 'flag.when']);
    expect(run.rivals['npc.hua_yue']?.pact).toBe('allied');
    expect(run.inventory.spiritStones).toBe(35);
    expect(netMerit(run.merit)).toBe(20);
    expect(run.social.standing.martial_hall).toBe(5);
    expect(run.social.attitude['npc.steward_pang']).toBe(7);
    expect(run.social.favors['npc.steward_pang']).toBe(1);
    expect(run.character.afflictions.heartDemon).toBe(0);
    expect(run.character.cultivation.progress).toBe(12); // 10 × dual root 1.15
    expect(run.character.cultivation.temperingProgress).toBe(30);
    expect(run.character.skills.talismancy).toBe(12);
    expect(run.character.techniques.map((t) => t.technique)).toEqual([
      'tech.rising_cut',
      'tech.iron_shoulder',
      'tech.pommel_seal',
      'tech.steady_heart',
      'tech.cloud_drift_step',
      'tech.reflected_moon_counter',
    ]);
    expect(run.character.fateTags).toEqual(['fate.whistleblower']);
    expect(run.world.knowledge).toContain('know.azure_cloud_inversion');
    expect(run.world.clues).toEqual(['clue.yue_ballad']);
    expect(run.world.quests['quest.ledger_of_lies']).toBe('rumor');
    expect(run.rivals['npc.zhao_tiehan']).toMatchObject({ merit: 5, falsifiedMerit: 0, exposed: true, exposures: 1 });
    expect(consumeSlot).toBe('test');
    expect(events.map((e) => e.type)).toContain('fate_tag');
  });

  it('end_run stops the rest of the list', () => {
    const { run, events } = applyEffects(
      base,
      [ONE_OF_EACH.end_run, { kind: 'spirit_stones', delta: 100 }],
      content,
    );
    expect(run.ended).toMatchObject({ kind: 'abandoned', cause: 'test', slot: 0 });
    expect(run.inventory.spiritStones).toBe(25);
    expect(events).toEqual([{ type: 'run_ended', kind: 'abandoned', cause: 'test' }]);
  });
});

describe('merit accounting', () => {
  it('credits honest merit through merit_gain and records the ledger', () => {
    const run = frozenRun((d) => {
      d.social.standing.stewardry = 60; // Steward's Favourite: ×1.1
    });
    const { run: out, events } = applyEffects(run, [{ kind: 'merit', delta: 100, reason: 'chore' }], content);
    expect(out.merit).toMatchObject({ earned: 110, spent: 0, falsified: 0 });
    expect(out.merit.ledger).toEqual([{ slot: 0, delta: 110, reason: 'chore', falsified: false }]);
    expect(events).toEqual([{ type: 'currency', spiritStones: 0, merit: 110 }]);
  });

  it('counts forged merit in earned AND falsified, unscaled', () => {
    const run = frozenRun((d) => {
      d.social.standing.stewardry = 60;
    });
    const { run: out } = applyEffects(run, [{ kind: 'merit', delta: 80, reason: 'ledger adjustment', falsified: true }], content);
    expect(out.merit).toMatchObject({ earned: 80, spent: 0, falsified: 80 });
    expect(out.merit.ledger[0]).toMatchObject({ delta: 80, falsified: true });
  });

  it('debits through spent and never drives net merit below zero', () => {
    const { run: out } = applyEffects(
      newRun(),
      [
        { kind: 'merit', delta: 30, reason: 'chore' },
        { kind: 'merit', delta: -10, reason: 'fine', falsified: true },
        { kind: 'merit', delta: -50, reason: 'spar defeat' },
      ],
      content,
    );
    expect(out.merit).toMatchObject({ earned: 30, spent: 30, falsified: 0 });
    expect(netMerit(out.merit)).toBe(0);
    expect(out.merit.ledger.map((l) => l.delta)).toEqual([30, -10, -20]);
    const { run: again, events } = applyEffects(out, [{ kind: 'merit', delta: -5, reason: 'broke' }], content);
    expect(again.merit.ledger).toHaveLength(3);
    expect(events).toEqual([]);
  });
});

describe('social, stones and vitals bounds', () => {
  it('clamps standing and attitude to ±100 and scales positive standing gains', () => {
    const tagged = frozenRun((d) => d.character.fateTags.push('fate.whistleblower'));
    const { run } = applyEffects(
      tagged,
      [
        { kind: 'standing', faction: 'stewardry', delta: 40 },
        { kind: 'standing', faction: 'martial_hall', delta: -500 },
        { kind: 'attitude', npc: 'npc.steward_pang', delta: 250 },
      ],
      content,
    );
    expect(run.social.standing.stewardry).toBe(20); // ×0.5 whistleblower
    expect(run.social.standing.martial_hall).toBe(-100);
    expect(run.social.attitude['npc.steward_pang']).toBe(100);
  });

  it('floors spirit stones at 0 and HP at 1 out of battle', () => {
    const { run } = applyEffects(newRun(), [{ kind: 'spirit_stones', delta: -999 }, { kind: 'vitals', hp: -9999, qi: 9999 }], content);
    expect(run.inventory.spiritStones).toBe(0);
    expect(run.character.hp).toBe(1);
    expect(run.character.qi).toBe(newRun().character.qi);
  });
});

describe('quests, manuals and battles', () => {
  it('runs quest stage onEnter once and ignores re-entering the same stage', () => {
    const effect: Effect = { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'exposed' };
    const { run, events } = applyEffects(newRun(), [effect, effect], content);
    expect(run.social.standing.scripture_pavilion).toBe(10);
    expect(events.filter((e) => e.type === 'quest')).toHaveLength(1);
  });

  it('unlocks techniques as mastery crosses thresholds', () => {
    const { run } = applyEffects(
      newRun(),
      [
        { kind: 'learn_manual', manual: 'manual.azure_cloud_breathing', corrupted: true },
        { kind: 'manual_mastery', manual: 'manual.azure_cloud_breathing', amount: 60 },
        { kind: 'manual_mastery', manual: 'manual.nameless_fragment', amount: 60 },
      ],
      content,
    );
    expect(run.character.manuals['manual.azure_cloud_breathing']).toMatchObject({ mastery: 60, corrupted: true });
    expect(run.character.techniques).toContainEqual({ technique: 'tech.azure_cloud_counter', corrupted: true });
    expect(run.character.manuals['manual.nameless_fragment']).toBeUndefined();
  });

  it('start_battle opens a real battle that waits for the disciple (M3)', () => {
    const base = frozenRun();
    const a = applyEffects(base, [{ kind: 'start_battle', encounter: 'enc.spar_zhao' }], content);
    const b = applyEffects(base, [{ kind: 'start_battle', encounter: 'enc.spar_zhao' }], content);
    expect(a).toEqual(b);
    expect(a.events[0]).toEqual({ type: 'battle_started', encounter: 'enc.spar_zhao', arena: 'arena.stone_ring' });
    const battle = a.run.battle;
    expect(battle).toMatchObject({ encounter: 'enc.spar_zhao', phase: 'awaiting_command', active: 'c.player', closesSlot: null });
    expect(battle?.combatants.map((c) => c.side)).toEqual(['allies', 'enemies']);
    expect(battleInvariantErrors(battle!)).toEqual([]);
    // One battle at a time: a second start_battle is ignored.
    const again = applyEffects(a.run, [{ kind: 'start_battle', encounter: 'enc.boar_thicket' }], content);
    expect(again.run.battle?.encounter).toBe('enc.spar_zhao');
    expect(again.events).toEqual([]);
  });
});
