/**
 * The dialogue runner and quest machine (docs/06 §3, §4.4, §6.2): entries,
 * node effects and the passive look, choice gates with reasons, checks with
 * exact odds and authored failures, the Tone-Deaf, modal conversations, and
 * quests that only move forward, lock when they end and fail at their deadline.
 */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../../src/core/rules/effects';
import { reduce } from '../../../src/core/run/reduce';
import { skillCheckBase, skillCheckChance } from '../../../src/core/scrutiny/check';
import { perceiveDialogue } from '../../../src/core/scrutiny/perceiveNarrative';
import type { GameCommand, RunSaveState, SkillCheckDef } from '../../../src/core/schema';
import { content, draftOf, newRun } from '../../helpers/run';
import { atSlot, peekCheckRoll, standNear } from '../../helpers/sect';

const PANG = 'npc.steward_pang';
const LEDGER = 'quest.ledger_of_lies';
const TALK: GameCommand = { type: 'talk', npc: PANG };
const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

/** Morning of Day 1, beside the Steward in the Contribution Hall. */
function byPang(arrange: (d: RunSaveState) => void = () => {}, traits: string[] = []): RunSaveState {
  const d = draftOf(standNear(atSlot(newRun({ traits: traits as never }), 1), PANG));
  arrange(d);
  return d;
}
const send = (run: RunSaveState, cmd: GameCommand) => reduce(run, cmd, content);
const denied = (run: RunSaveState, cmd: GameCommand): string => {
  const e = send(run, cmd).events[0];
  return e?.type === 'denied' ? e.reason : 'not denied';
};

describe('opening a conversation', () => {
  it('starts at the first entry that holds, runs the passive look once, and lists visible choices only', () => {
    const { run, events } = send(byPang(), TALK);
    expect(run.dialogue).toMatchObject({ tree: 'dlg.steward_pang', node: 'greet' });
    expect(events.map((e) => e.type).slice(0, 2)).toEqual(['dialogue', 'scrutiny']);
    const look = run.world.looked['dlg:dlg.steward_pang:greet'];
    expect(look?.verdict).toBe(run.dialogue?.whisper?.perceived);
    const view = perceiveDialogue(run, content)!;
    expect(view).toMatchObject({ speaker: PANG, speakerName: 'Steward Pang Fu' });
    expect(view.choices.map((c) => c.id)).toEqual(['trade', 'chores', 'arrange', 'endorse', 'leave']);
    expect(view.choices.find((c) => c.id === 'arrange')).toMatchObject({ enabled: false, reason: 'Requires 50 spirit stones' });
    expect(view.choices.find((c) => c.id === 'endorse')).toMatchObject({ enabled: false, reason: 'Requires The Stewardry standing 60' });
    // A second talk in the same slot weighs nothing new: the scrutiny stream is untouched.
    const again = send(send(run, { type: 'end_dialogue' }).run, TALK).run;
    expect(again.rng.scrutiny).toEqual(run.rng.scrutiny);
  });

  it('a quest-gated entry wins over the greeting', () => {
    const run = send(byPang((d) => void (d.world.quests[LEDGER] = 'evidence')), TALK).run;
    expect(run.dialogue?.node).toBe('confront');
  });

  it('is modal: everything else waits until the conversation closes', () => {
    const run = send(byPang(), TALK).run;
    expect(denied(run, REST)).toBe('finish the conversation first');
    expect(denied(run, { type: 'step', dir: 'n' })).toBe('finish the conversation first');
    expect(denied(run, { type: 'choose', choice: 'arrange' })).toBe('you cannot say that yet: Requires 50 spirit stones');
    expect(denied(run, { type: 'choose', choice: 'lift' })).toBe('that is not something you can say');
    const closed = send(run, { type: 'end_dialogue' });
    expect(closed.run.dialogue).toBeNull();
    expect(closed.events).toContainEqual({ type: 'dialogue_closed', choice: null });
    expect(closed.run.calendar.slot).toBe(run.calendar.slot);
  });

  it('a choice applies its effects and moves on; a null next closes', () => {
    const rich = byPang((d) => void (d.inventory.spiritStones = 60));
    let r = send(send(rich, TALK).run, { type: 'choose', choice: 'arrange' });
    expect(r.run.dialogue?.node).toBe('arranged');
    expect(r.run.merit.falsified).toBe(80);
    expect(r.run.character.fateTags).toContain('fate.ledger_buyer');
    expect(r.run.inventory.spiritStones).toBe(10);
    r = send(send(r.run, { type: 'end_dialogue' }).run, TALK);
    r = send(r.run, { type: 'choose', choice: 'leave' });
    expect(r.run.dialogue).toBeNull();
    expect(r.events).toContainEqual({ type: 'dialogue_closed', choice: 'leave' });
  });
});

describe('skill checks (docs/06 §4.4)', () => {
  const expose = content.dialogues.get('dlg.steward_pang').nodes['confront']!.choices.find((c) => c.id === 'expose')!;
  const check = expose.check as SkillCheckDef;

  it('base = skill + 2·(attr − 10); untrained = 3·attr; odds count the 21 faces', () => {
    const run = byPang();
    const ch = run.character;
    expect(skillCheckBase(run, content, check)).toBe(ch.skills.social_perception + 2 * (ch.attributes.willpower - 10));
    expect(skillCheckBase(run, content, { attribute: 'willpower' })).toBe(3 * ch.attributes.willpower);
    const base = skillCheckBase(run, content, check);
    const faces = Math.min(21, Math.max(0, 10 - (check.difficulty - base) + 1));
    expect(skillCheckChance(run, content, check)).toBeCloseTo(faces / 21, 10);
  });

  it('passes to next or fails to the authored branch, exactly as the next npc roll says', () => {
    for (let i = 0; i < 12; i++) {
      const start = send(byPang((d) => {
        d.world.quests[LEDGER] = 'evidence';
        d.rng.npc = [i + 1, 7, 9, 11];
      }), TALK).run;
      const pass = skillCheckBase(start, content, check) + peekCheckRoll(start, 'npc') >= check.difficulty;
      const r = send(start, { type: 'choose', choice: 'expose' });
      expect(r.events).toContainEqual({ type: 'check', label: check.label, passed: pass });
      expect(r.run.world.quests[LEDGER]).toBe(pass ? 'exposed' : 'buried');
      expect(r.run.world.flags.includes('flag.stewardry_exposed')).toBe(pass);
    }
  });

  it('the Tone-Deaf see no odds on social checks, and still see the rest', () => {
    const arrange = (d: RunSaveState) => void (d.world.quests[LEDGER] = 'suspected');
    const odds = (traits: string[]) => {
      const view = perceiveDialogue(send(byPang(arrange, traits), TALK).run, content)!;
      return Object.fromEntries(view.choices.filter((c) => c.check).map((c) => [c.id, c.check!.odds]));
    };
    expect(odds([]).lift).toBeGreaterThanOrEqual(0);
    expect(odds(['trait.tone_deaf']).lift).not.toBeNull();
    const confront = (traits: string[]) =>
      perceiveDialogue(send(byPang((d) => void (d.world.quests[LEDGER] = 'evidence'), traits), TALK).run, content)!.choices.find((c) => c.id === 'expose')!.check!;
    expect(confront([])).toMatchObject({ stat: 'Social', odds: expect.any(Number) });
    expect(confront(['trait.tone_deaf']).odds).toBeNull();
  });
});

describe('quests (docs/06 §6.2)', () => {
  const stage = (run: RunSaveState, s: string) => applyEffects(run, [{ kind: 'quest_stage', quest: LEDGER, stage: s }], content).run;

  it('only moves forward, and a terminal stage locks the quest', () => {
    let run = stage(newRun(), 'evidence');
    expect(stage(run, 'suspected').world.quests[LEDGER]).toBe('evidence');
    run = stage(run, 'exposed');
    expect(stage(run, 'buried').world.quests[LEDGER]).toBe('exposed');
  });

  it('an open quest past its deadline fails at the next Dawn', () => {
    const arranged = draftOf(newRun());
    arranged.world.quests['quest.spiked_blade'] = 'overheard';
    arranged.calendar.slot = 26 * 4 - 1; // the Night of Day 26, the deadline
    const after = send(arranged, REST).run;
    expect(after.world.quests['quest.spiked_blade']).toBe('needle_in_the_dark');
  });

  it("Pill Master Ouyang appraises for one favor and no stones (docs/06 §4.3)", () => {
    expect(content.npcs.get('npc.pill_master_ouyang').appraiser).toMatchObject({ feeSpiritStones: 0, feeFavor: 1 });
  });
});
