/** core/rules/inventory via give_item / take_item (docs/07 §4): stacking, ids, unequip. */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../../src/core/rules/effects';
import type { Effect, HiddenFlaw } from '../../../src/core/schema';
import { FLAW_HEAVY_METAL } from '../../../src/data/samples';
import { content, frozenRun, newRun } from '../../helpers/run';

const give = (qty: number, extra: Partial<Extract<Effect, { kind: 'give_item' }>> = {}): Effect => ({
  kind: 'give_item',
  item: 'item.pill_qi_gathering',
  qty,
  source: 'hall',
  ...extra,
});
const pills = (run: ReturnType<typeof newRun>) => run.inventory.items.filter((i) => i.def === 'item.pill_qi_gathering');

describe('give_item', () => {
  it('stacks clean identical stackables and assigns monotonic ids', () => {
    const start = newRun();
    const { run, events } = applyEffects(start, [give(2), give(3)], content);
    expect(pills(run)).toHaveLength(1);
    expect(pills(run)[0]).toMatchObject({ id: `ii.${start.inventory.nextSeq}`, qty: 5, flaws: [], bound: false });
    expect(run.inventory.nextSeq).toBe(start.inventory.nextSeq + 1);
    expect(events).toEqual([
      { type: 'item_gained', item: 'item.pill_qi_gathering', qty: 2 },
      { type: 'item_gained', item: 'item.pill_qi_gathering', qty: 3 },
    ]);
  });

  it('never merges flawed items, into or out of clean stacks', () => {
    const flaws: readonly HiddenFlaw[] = [FLAW_HEAVY_METAL];
    const { run } = applyEffects(newRun(), [give(2), give(1, { flaws }), give(1, { flaws }), give(4)], content);
    const stacks = pills(run);
    expect(stacks.map((s) => [s.qty, s.flaws.length])).toEqual([
      [6, 0],
      [1, 1],
      [1, 1],
    ]);
    expect(stacks[1]!.flaws[0]).toEqual(FLAW_HEAVY_METAL);
    expect(stacks[1]!.flaws[0]).not.toBe(FLAW_HEAVY_METAL);
  });

  it('keeps different provenance and appraised stacks apart', () => {
    const first = applyEffects(newRun(), [give(1)], content).run;
    const appraised = frozenRun((d) => {
      d.inventory = first.inventory;
      pills(d)[0]!.appraisals.push({ by: 'self', slot: 0, outcome: 'revealed', verdict: 'genuine', revealed: [], suspected: [] });
    });
    const { run } = applyEffects(appraised, [give(1), give(1, { source: 'black_market' })], content);
    expect(pills(run).map((s) => [s.qty, s.provenance.source])).toEqual([
      [1, 'hall'],
      [1, 'hall'],
      [1, 'black_market'],
    ]);
  });

  it('mints one instance per unit for non-stackables and binds bound relics', () => {
    const { run } = applyEffects(
      newRun(),
      [
        { kind: 'give_item', item: 'item.wpn_outer_sect_sword', qty: 2, source: 'loot' },
        { kind: 'give_item', item: 'item.relic_moon_drinking_scabbard', qty: 1, source: 'qiyu' },
      ],
      content,
    );
    const swords = run.inventory.items.filter((i) => i.def === 'item.wpn_outer_sect_sword');
    expect(swords.map((s) => s.qty)).toEqual([1, 1]);
    expect(new Set(run.inventory.items.map((i) => i.id)).size).toBe(run.inventory.items.length);
    expect(run.inventory.items.find((i) => i.def === 'item.relic_moon_drinking_scabbard')?.bound).toBe(true);
  });

  it('ignores non-positive quantities', () => {
    const start = newRun();
    expect(applyEffects(start, [give(0), give(-3)], content).run.inventory).toEqual(start.inventory);
  });
});

describe('take_item', () => {
  it('takes unequipped instances first, then the oldest', () => {
    const start = applyEffects(
      newRun(),
      [{ kind: 'give_item', item: 'item.wpn_rusted_dagger', qty: 2, source: 'loot' }],
      content,
    ).run;
    const daggers = start.inventory.items.filter((i) => i.def === 'item.wpn_rusted_dagger').map((i) => i.id);
    expect(start.character.loadout.weapon).toBe(daggers[0]);
    const { run, events } = applyEffects(start, [{ kind: 'take_item', item: 'item.wpn_rusted_dagger', qty: 1 }], content);
    const left = run.inventory.items.filter((i) => i.def === 'item.wpn_rusted_dagger').map((i) => i.id);
    expect(left).toEqual([daggers[0], daggers[2]]);
    expect(run.character.loadout.weapon).toBe(daggers[0]);
    expect(events).toEqual([{ type: 'item_lost', item: 'item.wpn_rusted_dagger', qty: 1 }]);
  });

  it('unequips an equipped instance that runs out', () => {
    const start = newRun();
    const { run } = applyEffects(start, [{ kind: 'take_item', item: 'item.wpn_rusted_dagger', qty: 1 }], content);
    expect(start.character.loadout.weapon).not.toBeNull();
    expect(run.character.loadout.weapon).toBeNull();
    expect(run.inventory.items.some((i) => i.def === 'item.wpn_rusted_dagger')).toBe(false);
  });

  it('takes what exists when asked for more, across stacks', () => {
    const start = applyEffects(newRun(), [give(2), give(1, { flaws: [FLAW_HEAVY_METAL] })], content).run;
    const { run, events } = applyEffects(start, [{ kind: 'take_item', item: 'item.pill_qi_gathering', qty: 10 }], content);
    expect(pills(run)).toEqual([]);
    expect(events).toEqual([{ type: 'item_lost', item: 'item.pill_qi_gathering', qty: 3 }]);
  });
});
