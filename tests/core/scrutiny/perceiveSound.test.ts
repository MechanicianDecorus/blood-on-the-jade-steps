/**
 * M8 gate (docs/08, docs/02 §10.4): the Heart Demon's audible tell. From
 * Heart Demon 3 `perceiveUncanny` names exactly the standing telegraphs that
 * are phantoms (the only channel the reversed bell rides on); below 3 it is
 * always empty, and it never says what the true blow is.
 */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../../src/core/rules/effects';
import { reduce } from '../../../src/core/run/reduce';
import { perceiveUncanny } from '../../../src/core/scrutiny/perceiveSound';
import type { EncounterId, RunSaveState } from '../../../src/core/schema';
import { content, deepFreeze, draftOf, newRun } from '../../helpers/run';

function haunted(seed: string, heartDemon: number, encounter: EncounterId): RunSaveState {
  const d = draftOf(newRun({ seed }));
  d.character.afflictions.heartDemon = heartDemon;
  return applyEffects(deepFreeze(d), [{ kind: 'start_battle', encounter }], content).run;
}

/** Steps a battle with waits, calling `check` before every command. */
function walk(run: RunSaveState, check: (run: RunSaveState) => void): void {
  for (let step = 0; step < 120 && run.battle; step++) {
    check(run);
    run = reduce(deepFreeze(run), { type: 'battle', command: { kind: 'wait' } }, content).run;
  }
}

describe('perceiveUncanny (the phantom tell)', () => {
  it('is empty outside battle', () => {
    const d = draftOf(newRun({ seed: 'jade-0001' }));
    d.character.afflictions.heartDemon = 5;
    expect(perceiveUncanny(d)).toEqual([]);
  });

  it('Heart Demon ≥ 3: names a telegraph if and only if it is a phantom', () => {
    let phantoms = 0;
    let real = 0;
    for (let i = 0; i < 30; i++) {
      walk(haunted(`tell-${i}`, 5, i % 2 ? 'enc.boar_thicket' : 'enc.foothill_ambush'), (run) => {
        const uncanny = perceiveUncanny(run);
        for (const c of run.battle!.combatants) {
          const d = c.declared;
          if (!d || c.defeated) continue;
          const named = uncanny.filter((u) => u.actor === c.id);
          if (d.shown !== d.intent) {
            phantoms++;
            expect(named).toEqual([{ actor: c.id, shown: d.shown }]);
          } else {
            real++;
            expect(named).toEqual([]);
          }
        }
        // Only the shown face is named: the truth never leaves core.
        expect(Object.keys(uncanny[0] ?? { actor: 0, shown: 0 }).sort()).toEqual(['actor', 'shown']);
      });
    }
    expect(phantoms).toBeGreaterThan(3);
    expect(real).toBeGreaterThan(phantoms);
  });

  it('below Heart Demon 3 there is nothing to hear', () => {
    for (let i = 0; i < 10; i++) walk(haunted(`calm-${i}`, 2, 'enc.boar_thicket'), (run) => expect(perceiveUncanny(run)).toEqual([]));
  });

  it('falls silent if the Heart Demon is soothed below 3 mid-battle', () => {
    for (let i = 0; i < 40; i++) {
      let found = false;
      walk(haunted(`soothe-${i}`, 5, 'enc.boar_thicket'), (run) => {
        if (found || perceiveUncanny(run).length === 0) return;
        found = true;
        const d = draftOf(run);
        d.character.afflictions.heartDemon = 2;
        expect(perceiveUncanny(d)).toEqual([]);
      });
      if (found) return;
    }
    throw new Error('no phantom met in 40 haunted battles');
  });
});
