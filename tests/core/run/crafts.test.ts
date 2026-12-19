/**
 * The M4 crafts as activities (docs/03 §3.2, docs/04 §4–§5): refine_pill,
 * study_scripture, the Martial Forms chore (Body Tempering) and clearing
 * meridians, each committed and resolved through the reducer.
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import type { DomainEvent, GameCommand, HiddenFlaw, RunSaveState } from '../../../src/core/schema';
import { resolveWith } from '../../helpers/minigames';
import { content, deepFreeze, frozenRun } from '../../helpers/run';

function apply(run: RunSaveState, cmd: GameCommand): { run: RunSaveState; events: readonly DomainEvent[] } {
  const r = reduce(run, cmd, content);
  return { run: deepFreeze(r.run), events: r.events };
}

function denial(run: RunSaveState, cmd: GameCommand): string {
  const r = reduce(run, cmd, content);
  expect(r.run).toBe(run);
  const e = r.events[0];
  return e?.type === 'denied' ? e.reason : `not denied: ${JSON.stringify(r.events)}`;
}

const idOf = (run: RunSaveState, def: string): string => run.inventory.items.find((i) => i.def === def)?.id ?? 'missing';
const qtyOf = (run: RunSaveState, def: string): number => run.inventory.items.filter((i) => i.def === def).reduce((n, i) => n + i.qty, 0);
const resolved = (events: readonly DomainEvent[]): Extract<DomainEvent, { type: 'minigame_resolved' }> | undefined =>
  events.find((e): e is Extract<DomainEvent, { type: 'minigame_resolved' }> => e.type === 'minigame_resolved');

const refine = (run: RunSaveState, herbs?: string[]): GameCommand =>
  ({
    type: 'commit_activity',
    params: { activity: 'refine_pill', recipe: 'recipe.qi_gathering_pill', herbs: herbs ?? [idOf(run, 'item.herb_dewdrop_grass'), idOf(run, 'item.herb_jade_lotus')] },
  }) as GameCommand;
const study = (run: RunSaveState): GameCommand =>
  ({ type: 'commit_activity', params: { activity: 'study_scripture', manual: 'manual.outer_sect_sword', copy: idOf(run, 'item.manual_outer_sect_sword') } }) as GameCommand;

describe('refine_pill', () => {
  const skilled = (d: RunSaveState): void => void (d.character.skills.alchemy = 50);

  it('a perfect refinement takes the herbs and gives refined pills', () => {
    let run = frozenRun(skilled);
    run = apply(run, refine(run)).run;
    expect(run.pending).toMatchObject({ kind: 'minigame', minigame: 'pill_refining' });
    const { run: after, events } = apply(run, resolveWith(run));
    expect(resolved(events)).toMatchObject({ grade: 'S', catastrophic: false, auto: false });
    expect(qtyOf(after, 'item.herb_dewdrop_grass')).toBe(1);
    expect(qtyOf(after, 'item.herb_jade_lotus')).toBe(0);
    const pills = after.inventory.items.filter((i) => i.def === 'item.pill_qi_gathering');
    expect(pills.reduce((n, i) => n + i.qty, 0)).toBeGreaterThan(0);
    expect(pills[0]?.refined).toMatchObject({ grade: 'S' });
    expect(after.character.skills.alchemy).toBeGreaterThan(50);
    expect(after.calendar.slot).toBe(1);
  });

  it('an idle cauldron still burns the herbs and yields nothing', () => {
    let run = frozenRun(skilled);
    run = apply(run, refine(run)).run;
    const { run: after, events } = apply(run, resolveWith(run, 'idle'));
    expect(resolved(events)?.grade).toBe('F');
    expect(qtyOf(after, 'item.herb_jade_lotus')).toBe(0);
    expect(qtyOf(after, 'item.pill_qi_gathering')).toBe(0);
  });

  it('denies bad recipes, missing herbs and thin skill', () => {
    const run = frozenRun(skilled);
    expect(denial(run, { type: 'commit_activity', params: { activity: 'refine_pill', recipe: 'recipe.nope', herbs: [] } } as unknown as GameCommand)).toBe('unknown recipe');
    expect(denial(run, refine(run, [idOf(run, 'item.herb_dewdrop_grass')]))).toMatch(/herb/);
    expect(denial(run, refine(run, [idOf(run, 'item.herb_jade_lotus'), idOf(run, 'item.herb_dewdrop_grass')]))).toMatch(/./);
    const green = frozenRun((d) => void (d.character.skills.alchemy = 0));
    expect(denial(green, refine(green))).toMatch(/alchemy/i);
  });
});

describe('study_scripture', () => {
  it('a perfect reading of a clean copy learns the manual with mastery', () => {
    let run = frozenRun();
    run = apply(run, study(run)).run;
    const { run: after, events } = apply(run, resolveWith(run));
    expect(resolved(events)?.grade).toBe('S');
    expect(after.character.manuals['manual.outer_sect_sword']).toMatchObject({ corrupted: false, solvedCells: [] });
    expect(after.character.manuals['manual.outer_sect_sword']?.mastery).toBeGreaterThan(0);
  });

  const TAMPERED: HiddenFlaw = {
    kind: 'tampered_line',
    domain: 'scriptural',
    concealment: 90,
    severity: 2,
    consequences: [{ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'a tampered verse' }],
    tell: 'One verse is written in a fresher ink.',
    suspicion: 'Something about the ink is off.',
  };
  const doctored = (known: boolean) =>
    frozenRun((d) => {
      const copy = d.inventory.items.find((i) => i.def === 'item.manual_outer_sect_sword');
      if (!copy) return;
      copy.flaws = [TAMPERED];
      if (known) copy.appraisals = [{ by: 'self', slot: 0, outcome: 'revealed', verdict: 'flawed', revealed: ['tampered_line'], suspected: [] }];
    });

  it('an unmarked doctored copy is learned corrupted, and its flaw strikes', () => {
    let run = doctored(false);
    run = apply(run, study(run)).run;
    const { run: after, events } = apply(run, resolveWith(run));
    expect(resolved(events)?.grade).toBe('S');
    expect(after.character.manuals['manual.outer_sect_sword']?.corrupted).toBe(true);
    expect(after.character.afflictions.heartDemon).toBe(1);
  });

  it('a reader who knows the flaw marks the vermilion verse and learns the true text', () => {
    let run = doctored(true);
    run = apply(run, study(run)).run;
    const { run: after, events } = apply(run, resolveWith(run));
    expect(resolved(events)?.summary).toContain('You marked the doctored verse; the true text shows through.');
    expect(after.character.manuals['manual.outer_sect_sword']?.corrupted).toBe(false);
    expect(after.character.afflictions.heartDemon).toBe(0);
  });

  it('denies studying without a copy', () => {
    const run = frozenRun((d) => {
      d.inventory.items = d.inventory.items.filter((i) => i.def !== 'item.manual_outer_sect_sword');
    });
    expect(denial(run, { type: 'commit_activity', params: { activity: 'study_scripture', manual: 'manual.outer_sect_sword', copy: 'ii.2' } } as GameCommand)).toMatch(
      /no copy|hold no/,
    );
  });
});

describe('the Martial Forms chore (Body Tempering)', () => {
  const FORMS: GameCommand = { type: 'commit_activity', params: { activity: 'sect_chore', chore: 'chore.martial_forms' } };

  it('pays merit and tempering by grade', () => {
    let run = frozenRun();
    run = apply(run, FORMS).run;
    expect(run.pending).toMatchObject({ minigame: 'body_tempering', context: { chore: 'chore.martial_forms' } });
    const { run: after, events } = apply(run, resolveWith(run));
    expect(resolved(events)?.grade).toBe('S');
    expect(after.merit.earned).toBeGreaterThan(run.merit.earned);
    expect(after.character.cultivation.temperingProgress + after.character.cultivation.temperingStage * 1000).toBeGreaterThan(
      run.character.cultivation.temperingProgress + run.character.cultivation.temperingStage * 1000,
    );
    expect(after.stats.slotsByActivity.sect_chore).toBe(1);
  });

  it('an idle drill earns only a token of merit', () => {
    let run = frozenRun();
    run = apply(run, FORMS).run;
    const idle = apply(run, resolveWith(run, 'idle')).run.merit.earned - run.merit.earned;
    const perfect = apply(run, resolveWith(run)).run.merit.earned - run.merit.earned;
    expect(idle).toBeLessThanOrEqual(Math.round(25 * 0.15));
    expect(perfect).toBeGreaterThan(idle * 4);
  });
});

describe('clearing meridians', () => {
  const CLEAR: GameCommand = { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'clear' } };

  it('a closed circuit eases each target one step toward open', () => {
    let run = frozenRun((d) => {
      d.character.meridians.lung = 'blocked';
      d.character.meridians.liver = 'strained';
    });
    run = apply(run, CLEAR).run;
    expect(run.pending).toMatchObject({ context: { purpose: 'clear', targets: ['lung', 'liver'] } });
    const { run: after } = apply(run, resolveWith(run));
    expect(after.character.meridians.lung).toBe('strained');
    expect(after.character.meridians.liver).toBe('open');
  });

  it('there must be something to clear', () => {
    expect(denial(frozenRun(), CLEAR)).toBe('no strained or blocked channel needs clearing');
  });
});
