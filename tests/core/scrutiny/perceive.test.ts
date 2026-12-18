/**
 * Perception Firewall (docs/01 §4.1): perceived views carry no hidden truth.
 * M1 checks the run snapshot; the M5 1,000-seed property is firewall.property.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../../src/core/rules/effects';
import { perceiveItem, perceiveRun } from '../../../src/core/scrutiny/perceive';
import type { ItemInstance, RunSaveState } from '../../../src/core/schema';
import { FLAW_HEAVY_METAL, FLAW_POISON_NEEDLE } from '../../../src/data/flaws';
import { content, deepFreeze, draftOf, newRun } from '../../helpers/run';

/** Keys that hold hidden truth and must never appear in a perceived view. */
const HIDDEN_KEYS = ['flaws', 'falsified', 'falsifiedMerit', 'corrupted', 'outcome', 'rng', 'seed', 'traces', 'lastAction', 'nodes', 'concealment', 'consequences'];

function keysOf(value: unknown, path = '', out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v, i) => keysOf(v, `${path}[${i}]`, out));
  else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      out.push(`${path}.${k}`);
      keysOf(v, `${path}.${k}`, out);
    }
  return out;
}

function hiddenLeaks(view: unknown): string[] {
  // The run's own `seed` string is public (players share seeds); nested seeds are not.
  return keysOf(view).filter((k) => HIDDEN_KEYS.includes(k.split('.').at(-1)!) && k !== '.seed');
}

function flawedRun(): RunSaveState {
  const run = draftOf(newRun());
  const given = applyEffects(
    run,
    [
      { kind: 'give_item', item: 'item.pill_qi_gathering', qty: 1, source: 'black_market', flaws: [FLAW_HEAVY_METAL, FLAW_POISON_NEEDLE] },
      { kind: 'merit', delta: 50, reason: 'forged chit', falsified: true },
      { kind: 'learn_manual', manual: 'manual.nameless_fragment', corrupted: true },
    ],
    content,
  ).run;
  return given;
}

describe('perceiveItem', () => {
  const inst: ItemInstance = {
    id: 'ii.7',
    def: 'item.pill_qi_gathering',
    qty: 1,
    flaws: [FLAW_HEAVY_METAL, FLAW_POISON_NEEDLE],
    provenance: { source: 'black_market', slot: 0 } as never,
    appraisals: [],
    bound: false,
  };

  it('an unexamined item shows nothing of its flaws', () => {
    const view = perceiveItem(inst, content);
    expect(view).toMatchObject({ verdict: 'unexamined', knownTells: [], suspicions: [], name: 'Qi Gathering Pill' });
    expect(hiddenLeaks(view)).toEqual([]);
  });

  it('shows the told verdict and the tells of revealed flaws only', () => {
    const view = perceiveItem(
      { ...inst, appraisals: [{ by: 'self', slot: 3, outcome: 'revealed', verdict: 'flawed', revealed: ['heavy_metal'], suspected: [] }] },
      content,
    );
    expect(view.verdict).toBe('flawed');
    expect(view.knownTells).toEqual([FLAW_HEAVY_METAL.tell]);
    expect(JSON.stringify(view)).not.toContain(FLAW_POISON_NEEDLE.tell);
  });

  it('a lying appraiser is believed: the told verdict wins over the true outcome', () => {
    const view = perceiveItem(
      { ...inst, appraisals: [{ by: 'npc.steward_pang', slot: 3, outcome: 'revealed', verdict: 'genuine', revealed: [], suspected: [] }] },
      content,
    );
    expect(view).toMatchObject({ verdict: 'appears_genuine', knownTells: [] });
  });

  it('suspicion surfaces vague hints, never tells', () => {
    const view = perceiveItem(
      { ...inst, appraisals: [{ by: 'self', slot: 3, outcome: 'suspicion', verdict: 'suspicious', revealed: [], suspected: [FLAW_HEAVY_METAL.kind, FLAW_POISON_NEEDLE.kind] }] },
      content,
    );
    expect(view.suspicions).toEqual([FLAW_HEAVY_METAL.suspicion, FLAW_POISON_NEEDLE.suspicion]);
    expect(view.knownTells).toEqual([]);
  });
});

describe('perceiveRun', () => {
  it('contains no hidden-truth keys, even for a run full of secrets', () => {
    const run = draftOf(flawedRun());
    run.pending = { kind: 'expedition', expedition: 'exp.misty_foothills', nodes: ['herbs', 'beast', 'shrine'], cursor: 1, ambush: null };
    const view = perceiveRun(deepFreeze(run), content);
    expect(hiddenLeaks(view)).toEqual([]);
    expect(view.pending).toEqual({ kind: 'expedition', expedition: 'exp.misty_foothills', step: 1, steps: 3, path: ['herbs', 'beast', 'shrine'] });
    expect(JSON.stringify(view)).not.toContain(FLAW_HEAVY_METAL.tell);
  });

  it('shows net merit without marking forged lines', () => {
    const view = perceiveRun(flawedRun(), content);
    expect(view.merit.net).toBe(50);
    expect(view.merit.ledger).toEqual([{ slot: 0, delta: 50, reason: 'forged chit' }]);
  });

  it('carries what the HUD and bots need', () => {
    const view = perceiveRun(newRun(), content);
    expect(view.calendar).toMatchObject({ slot: 0, day: 1, timeSlot: 'dawn', weather: 'clear' });
    expect(view.calendar.forecast).toHaveLength(30);
    expect(view.character.cultivation).toMatchObject({ layer: 1, progress: 0, progressToNext: 100, maxLayer: 9 });
    expect(view.character.stats.max_hp).toBe(view.character.hp);
    expect(view.inventory.items.map((i) => i.name)).toEqual([
      'Rusted Dagger',
      'Dewdrop Grass',
      'Jade Lotus',
      'Outer Sect Basic Sword Forms (issue copy)',
    ]);
  });

  it('does not alias the run', () => {
    const run = newRun();
    const view = perceiveRun(run, content);
    (view.character.loadout as { weapon: unknown }).weapon = 'ii.99';
    (view.character.afflictions as { toxicity: number }).toxicity = 99;
    expect(run.character.loadout.weapon).toBe('ii.1');
    expect(run.character.afflictions.toxicity).toBe(0);
  });
});
