/**
 * M1 gate (docs/03 §3.1, docs/08 M1): free actions NEVER advance the slot.
 * Random sequences of free commands (legal, illegal and not-yet-implemented)
 * run on deep-frozen runs from many seeds and calendar positions.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core';
import { reduce } from '../../../src/core/run/reduce';
import type { EquipSlot, GameCommand, RunSaveState, StanceSlot } from '../../../src/core/schema';
import { FACINGS, STANCES } from '../../../src/core/schema';
import { content, deepFreeze, newRun } from '../../helpers/run';

const SEEDS = 300;
const STEPS = 150;
const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'relic0', 'relic1', 'belt0', 'belt1', 'belt2', 'belt3'];
const STANCE_SLOTS: readonly StanceSlot[] = ['technique0', 'technique1', 'counter_art', 'passive'];
const TECHNIQUES = content.techniques.all.map((t) => t.id);

function randomFreeCommand(rng: Rng, run: RunSaveState): GameCommand {
  const items = [...run.inventory.items.map((i) => i.id), 'ii.9999' as const];
  switch (rng.int(0, 9)) {
    case 0:
    case 1:
      return { type: 'step', dir: rng.pick(FACINGS) };
    case 2:
      return { type: 'equip', item: rng.chance(0.2) ? null : rng.pick(items), slot: rng.pick(EQUIP_SLOTS) };
    case 3:
      return {
        type: 'slot_technique',
        stance: rng.pick(STANCES),
        slot: rng.pick(STANCE_SLOTS),
        technique: rng.chance(0.2) ? null : rng.pick(TECHNIQUES),
      };
    case 4:
      return { type: 'use_item', item: rng.pick(items) };
    case 5:
      return { type: 'talk', npc: 'npc.steward_pang' };
    case 6:
      return { type: 'scrutinize', target: { kind: 'item', item: rng.pick(items) } };
    case 7:
      return { type: 'interact', target: 'obj.dorm_meditation_mat' };
    case 8:
      return { type: 'buy', merchant: 'npc.steward_pang', index: rng.int(0, 3) };
    default:
      return { type: 'choose', choice: 'chores' };
  }
}

describe('free actions (property)', () => {
  // 45,000 commands, each with two full JSON snapshots of a sect-sized run (M5): seconds, not milliseconds.
  it(`never advance calendar.slot over ${SEEDS} seeds × ${STEPS} commands`, { timeout: 60_000 }, () => {
    let applied = 0;
    for (let s = 0; s < SEEDS; s++) {
      const rng = Rng.fromSeed(`free-${s}`);
      let run = newRun({ seed: `free-${s}` });
      // Start from a random point in the month: rest a few slots first.
      for (let r = rng.int(0, 40); r > 0; r--) run = reduce(run, { type: 'commit_activity', params: { activity: 'rest' } }, content).run;
      // Give the inventory something to play with.
      run = reduce(run, { type: 'commit_activity', params: { activity: 'expedition', expedition: 'exp.misty_foothills' } }, content).run;
      if (rng.chance(0.5)) run = reduce(run, { type: 'expedition_choice', option: 1 }, content).run;

      deepFreeze(run);
      const slot = run.calendar.slot;
      for (let i = 0; i < STEPS; i++) {
        const cmd = randomFreeCommand(rng, run);
        const before = JSON.stringify(run);
        const result = reduce(run, cmd, content);
        if (JSON.stringify(run) !== before) throw new Error(`seed ${s}: ${cmd.type} mutated its input`);
        if (result.run.calendar.slot !== slot) throw new Error(`seed ${s}: ${JSON.stringify(cmd)} advanced the slot`);
        if (!result.events.some((e) => e.type === 'denied')) applied++;
        run = deepFreeze(result.run);
      }
    }
    // Not vacuous: many free actions really applied (half the seeds sit in a pending
    // expedition, where every free action is correctly denied).
    expect(applied).toBeGreaterThan(SEEDS * STEPS * 0.1);
  });
});
