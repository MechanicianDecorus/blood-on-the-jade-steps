/**
 * Scripted players against every minigame (docs/04 §3–§5, docs/08 M4 gate):
 * the perfect player earns S, the idle player F, and Deep-Draw spam in Qi
 * Gathering ends in backlash and a Qi Deviation. Played through the reducer,
 * so the grade is the one core applies after replaying the log.
 */
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';
import type { DomainEvent } from '../../../src/core/schema';
import type { PlayerName } from '../../../tools/lib/players';
import { PLAYABLE_KINDS, pendingRun, reseeded, resolveWith, type PlayableKind } from '../../helpers/minigames';
import { content } from '../../helpers/run';

const SEEDS = 40;

function outcomes(kind: PlayableKind, player: PlayerName): { grades: string[]; catastrophes: number; qd: number } {
  const base = pendingRun(kind);
  const grades: string[] = [];
  let catastrophes = 0;
  let qd = 0;
  for (let i = 0; i < SEEDS; i++) {
    const run = reseeded(base, `outcome-${kind}-${i}`);
    const r = reduce(run, resolveWith(run, player, `p-${i}`), content);
    const e = r.events.find((x): x is Extract<DomainEvent, { type: 'minigame_resolved' }> => x.type === 'minigame_resolved');
    if (!e) throw new Error(`${kind}/${player} seed ${i}: ${JSON.stringify(r.events[0])}`);
    grades.push(e.grade);
    if (e.catastrophic) catastrophes++;
    if (r.run.character.afflictions.qiDeviation > run.character.afflictions.qiDeviation) qd++;
  }
  return { grades, catastrophes, qd };
}

describe('scripted players', () => {
  it.each(PLAYABLE_KINDS)('%s: the perfect player earns S every time', (kind) => {
    const { grades, catastrophes } = outcomes(kind, 'perfect');
    expect(new Set(grades)).toEqual(new Set(['S']));
    expect(catastrophes).toBe(0);
  });

  it.each(PLAYABLE_KINDS)('%s: the idle player earns F every time', (kind) => {
    expect(new Set(outcomes(kind, 'idle').grades)).toEqual(new Set(['F']));
  });

  it('qi gathering: Deep-Draw spam ends in backlash and Qi Deviation', () => {
    const { grades, catastrophes, qd } = outcomes('qi_gathering', 'greedy');
    expect(new Set(grades)).toEqual(new Set(['F']));
    expect(catastrophes).toBe(SEEDS);
    expect(qd).toBe(SEEDS);
  });

  it('a failed breakthrough circuit deviates the qi; a perfect one breaks through', () => {
    const run = reseeded(pendingRun('meridian_circulation'), 'circuit');
    const idle = reduce(run, resolveWith(run, 'idle'), content).run;
    expect(idle.character.afflictions.qiDeviation).toBe(run.character.afflictions.qiDeviation + 1);
    expect(idle.character.cultivation.layer).toBe(3);
    const perfect = reduce(run, resolveWith(run, 'perfect'), content).run;
    expect(perfect.character.cultivation.layer).toBe(4);
    expect(perfect.character.afflictions.qiDeviation).toBe(run.character.afflictions.qiDeviation);
  });
});
