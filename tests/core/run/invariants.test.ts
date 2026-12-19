/**
 * Run invariants (docs/01 §7.2): a fresh run is clean, and each class of
 * corruption is named. The bot simulations assert these after every command.
 */
import { describe, expect, it } from 'vitest';
import { InvariantError } from '../../../src/core';
import { assertRunInvariants, runInvariantProblems } from '../../../src/core/run/invariants';
import type { AssessmentPhase, AssessmentState, RunSaveState } from '../../../src/core/schema';
import { content, draftOf, newRun } from '../../helpers/run';

function day30(phase: AssessmentPhase): AssessmentState {
  return { phase, candidates: [], hold: null, bracket: [], round: -1, duel: null, result: null };
}

function broken(edit: (d: RunSaveState) => void): string[] {
  const d = draftOf(newRun());
  edit(d);
  return runInvariantProblems(d, content);
}

describe('run invariants', () => {
  it('a fresh run satisfies every invariant', () => {
    expect(runInvariantProblems(newRun(), content)).toEqual([]);
    expect(runInvariantProblems(newRun({ origin: 'origin.desperate_beggar', seed: 'jade-0002' }), content)).toEqual([]);
  });

  it.each<[string, (d: RunSaveState) => void, string]>([
    ['bad rng', (d) => void (d.rng.combat = [0, 0, 0, 0]), 'rng.combat'],
    ['slot past the month', (d) => void (d.calendar.slot = 120), 'calendar.slot 120 out of range'],
    ['Day 30 without the Assessment', (d) => void (d.calendar.slot = 116), 'Day 30 dawned without the Assessment'],
    ['cloudy Day 1', (d) => void (d.calendar.weather[0] = 'mist'), 'Days 1 and 30'],
    ['layer 0', (d) => void (d.character.cultivation.layer = 0), 'layer 0 out of range'],
    ['progress beyond the threshold', (d) => void (d.character.cultivation.progress = 101), 'progress 101'],
    ['clamped progress without a bottleneck', (d) => void (d.character.cultivation.progress = 100), 'atBottleneck'],
    ['attribute above 20', (d) => void (d.character.attributes.spirit = 21), 'attribute spirit = 21'],
    ['negative toxicity', (d) => void (d.character.afflictions.toxicity = -1), 'toxicity -1'],
    ['fatal injury in a live run', (d) => void (d.character.afflictions.injury = 4), 'is fatal'],
    ['hp 0 out of battle', (d) => void (d.character.hp = 0), 'hp 0'],
    ['duplicate instance', (d) => void d.inventory.items.push({ ...d.inventory.items[0]! }), 'duplicate instance ii.1'],
    ['stack of a non-stackable', (d) => void (d.inventory.items[0]!.qty = 2), 'does not stack'],
    ['equipped ghost', (d) => void (d.character.loadout.relics[0] = 'ii.42'), 'equipped ii.42'],
    ['unbalanced ledger', (d) => void (d.merit.earned = 10), 'merit ledger sums to 0'],
    ['standing beyond ±100', (d) => void (d.social.standing.stewardry = 101), 'standing stewardry = 101'],
    ['the Assessment begun early', (d) => void (d.assessment = day30('dawn')), 'the Assessment began early, at slot 0'],
    ['an Assessment phase off its slot', (d) => {
      d.calendar.slot = 116;
      d.assessment = day30('afternoon');
    }, 'Assessment phase afternoon at slot 116'],
    ['a dialogue at an unknown node', (d) => void (d.dialogue = { tree: 'dlg.ouyang', node: 'nowhere', whisper: null }), 'dialogue at unknown node dlg.ouyang.nowhere'],
    ['slotted unlearned technique', (d) => void (d.character.loadout.stances.guard.passive = 'tech.steady_heart'), 'unlearned tech.steady_heart'],
  ])('%s', (_label, edit, message) => {
    const problems = broken(edit);
    expect(problems.some((p) => p.includes(message)), problems.join(' | ')).toBe(true);
  });

  it('assertRunInvariants throws an InvariantError naming the problems', () => {
    const d = draftOf(newRun());
    d.character.hp = 0;
    expect(() => assertRunInvariants(d, content)).toThrow(InvariantError);
    expect(() => assertRunInvariants(d, content)).toThrow(/hp 0/);
  });
});
