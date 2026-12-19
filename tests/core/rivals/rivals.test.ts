/**
 * Rival rules (docs/03 §5.1–5.4, docs/08 M5): who a rival aims at, how long
 * a bought appraiser stays bought, the stakeout's +20, exposure and
 * accusation. The balance bands live in tests/sim/rivals.balance.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng/prng';
import { exposeRival } from '../../../src/core/rivals/expose';
import { PLAYER_THREAT_CHANCE, chooseTarget, commitAct, landAct } from '../../../src/core/rivals/sabotage';
import type { Standing } from '../../../src/core/rivals/standings';
import { STAKEOUT_BONUS } from '../../../src/core/rivals/traces';
import { reduce } from '../../../src/core/run/reduce';
import { applyEffects } from '../../../src/core/rules/effects';
import { newContext } from '../../../src/core/rules/context';
import { applyModifiers, collectModifiers } from '../../../src/core/rules/modifiers';
import { isBribed } from '../../../src/core/scrutiny/appraise';
import { knowledgeBonus, scrutinyBase } from '../../../src/core/scrutiny/check';
import type { Candidate, ContentDB, GameCommand, NpcId, RunSaveState } from '../../../src/core/schema';
import { content, draftOf, newRun } from '../../helpers/run';
import { atSlot, peekCheckRoll, standNear } from '../../helpers/sect';

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const RIVALS = content.rivals.all.map((r) => r.id);

/** Standings in the given order (scores only need to be ordered). */
function board(order: readonly Candidate[]): Standing[] {
  return order.map((candidate, i) => ({ candidate, score: 2000 - 100 * i, layer: 5, merit: 500 }));
}

/** The same content with every sabotage's chance of being caught set to `caught`. */
function withCaught(caught: number): ContentDB {
  const sabotage = Object.fromEntries(Object.entries(content.sabotage).map(([k, v]) => [k, { ...v, caught }]));
  return { ...content, sabotage } as ContentDB;
}

describe('chooseTarget (docs/03 §5.1)', () => {
  const others = RIVALS.filter((id) => id !== 'npc.ren_jiu');

  it('Ren Jiu sabotages only once the pact is betrayed, and then only the disciple', () => {
    const def = content.rivals.get('npc.ren_jiu');
    const rng = Rng.fromSeed('ren');
    const standings = board(['player', ...RIVALS]);
    for (const pact of ['none', 'allied', 'betrayed'] as const) {
      const run = draftOf(newRun());
      run.rivals['npc.ren_jiu']!.pact = pact;
      for (let i = 0; i < 200; i++) expect(chooseTarget(run, def, standings, rng)).toBe(pact === 'betrayed' ? 'player' : null);
    }
  });

  it('an allied rival never aims at the disciple, wherever the disciple stands', () => {
    const rng = Rng.fromSeed('allied');
    for (const id of others) {
      const run = draftOf(newRun());
      run.rivals[id]!.pact = 'allied';
      for (let rank = 0; rank < RIVALS.length; rank++) {
        const order: Candidate[] = [...RIVALS];
        order.splice(rank, 0, 'player');
        for (let i = 0; i < 100; i++) expect(chooseTarget(run, content.rivals.get(id), board(order), rng)).not.toBe('player');
      }
    }
  });

  it('a disciple in the projected top 4 draws fire half the time; otherwise the targeting rule holds', () => {
    const run = newRun();
    const gu = content.rivals.get('npc.gu_shen'); // targets the leader
    const rng = Rng.fromSeed('threat');
    const top = board(['npc.lan_qiuye', 'player', 'npc.gu_shen', 'npc.mo_xianling']);
    const hits = Array.from({ length: 2000 }, () => chooseTarget(run, gu, top, rng));
    const share = hits.filter((t) => t === 'player').length / hits.length;
    expect(PLAYER_THREAT_CHANCE).toBe(0.5);
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
    expect(new Set(hits)).toEqual(new Set(['player', 'npc.lan_qiuye']));
    // Out of the top 4 the disciple is ignored by the leader-hunters …
    const low = board(['npc.lan_qiuye', 'npc.gu_shen', 'npc.mo_xianling', 'npc.hua_yue', 'npc.zhao_tiehan', 'player']);
    expect(chooseTarget(run, gu, low, rng)).toBe('npc.lan_qiuye');
    // … and nearest_above aims at the rank just above.
    expect(chooseTarget(run, content.rivals.get('npc.mo_xianling'), low, rng)).toBe('npc.gu_shen');
    expect(chooseTarget(run, content.rivals.get('npc.lan_qiuye'), low, rng)).toBe('npc.gu_shen');
  });

  it('in play, a month of allied rivals lays no trace against a high-ranked disciple', () => {
    const tally = (pact: 'allied' | 'none'): number => {
      let onPlayer = 0;
      for (let i = 0; i < 60; i++) {
        let run = applyEffects(newRun({ seed: `pact-${i}` }), [{ kind: 'merit', delta: 900, reason: 'test: a contender' }], content).run;
        const draft = draftOf(run);
        for (const id of RIVALS) draft.rivals[id]!.pact = pact;
        run = draft;
        while (!run.ended) run = reduce(run, REST, content).run;
        onPlayer += run.world.traces.filter((t) => t.target === 'player').length;
      }
      return onPlayer;
    };
    expect(tally('allied')).toBe(0);
    expect(tally('none')).toBeGreaterThan(30); // the control: the same disciple is a target without pacts
  }, 60_000);
});

describe('bribe_appraiser (docs/03 §5.3)', () => {
  it('buys a bribable appraiser for exactly 3 days, counted from the next slot', () => {
    const draft = draftOf(atSlot(newRun(), 2));
    const ctx = newContext(withCaught(0));
    const act = commitAct(draft, ctx.content, 'npc.lan_qiuye', 'bribe_appraiser', 'player', 'npc.auntie_rong');
    expect(act.trace.site).toBe('obj.bm_rong_table');
    landAct(draft, ctx, act);
    const slot = draft.calendar.slot;
    expect(draft.world.bribes).toEqual([{ appraiser: 'npc.auntie_rong', by: 'npc.lan_qiuye', until: slot + 13 }]);
    for (let s = slot + 1; s <= slot + 12; s++) expect(isBribed(draft, 'npc.auntie_rong', s)).toBe(true);
    expect(isBribed(draft, 'npc.auntie_rong', slot + 13)).toBe(false);
  });

  it('caught in the act, the briber is exposed by the sect and buys nothing', () => {
    const draft = draftOf(atSlot(newRun(), 2));
    const ctx = newContext(withCaught(1));
    const act = commitAct(draft, ctx.content, 'npc.lan_qiuye', 'bribe_appraiser', 'player', 'npc.auntie_rong');
    landAct(draft, ctx, act);
    expect(draft.world.bribes).toEqual([]);
    expect(act.trace.spent).toBe(true);
    expect(draft.rivals['npc.lan_qiuye']).toMatchObject({ exposed: true, exposures: 1 });
    expect(ctx.events).toContainEqual({ type: 'rival_exposed', rival: 'npc.lan_qiuye', by: 'sect', expelled: false });
  });
});

describe('stakeout (docs/03 §5.3)', () => {
  /** A forged ledger laid this slot, its concealment set `margin` above what a +20 watch reaches. */
  function watched(margin: number): { run: RunSaveState; trace: string } {
    const draft = draftOf(atSlot(newRun(), 1));
    for (const id of RIVALS) draft.rivals[id]!.expelled = true; // a quiet sect: only this trace
    const t = commitAct(draft, content, 'npc.lan_qiuye', 'ledger_forgery', 'player').trace;
    const { domain, flaw } = t.check;
    const reach = scrutinyBase(draft, content, domain) + knowledgeBonus(draft, content, domain, flaw) + STAKEOUT_BONUS + peekCheckRoll(draft, 'scrutiny');
    t.check = { ...t.check, concealment: reach + margin };
    const cmd: GameCommand = { type: 'commit_activity', params: { activity: 'stakeout', target: t.site } };
    return { run: reduce(draft, cmd, content).run, trace: t.id };
  }

  it('catches what was laid that day in the watched zone with exactly +20', () => {
    expect(STAKEOUT_BONUS).toBe(20);
    const hit = watched(0);
    expect(hit.run.world.traces.find((t) => t.id === hit.trace)).toMatchObject({ discovered: true });
    const miss = watched(1);
    expect(miss.run.world.traces.find((t) => t.id === miss.trace)).toMatchObject({ discovered: false, suspected: true });
  });
});

describe('exposure and accusation (docs/03 §5.4)', () => {
  it('an exposure zeroes forged merit and costs 50; the second expels', () => {
    const draft = draftOf(newRun());
    const ctx = newContext(content);
    Object.assign(draft.rivals['npc.hua_yue']!, { merit: 120, falsifiedMerit: 60, sabotages: 1 });
    exposeRival(draft, ctx, 'npc.hua_yue', 'player');
    expect(draft.rivals['npc.hua_yue']).toMatchObject({ merit: 70, falsifiedMerit: 0, exposed: true, exposures: 1, expelled: false });
    exposeRival(draft, ctx, 'npc.hua_yue', 'sect');
    expect(draft.rivals['npc.hua_yue']).toMatchObject({ merit: 20, exposures: 2, expelled: true });
  });

  it('after three sabotages the first exposure expels', () => {
    const draft = draftOf(newRun());
    Object.assign(draft.rivals['npc.zhao_tiehan']!, { merit: 30, sabotages: 3 });
    exposeRival(draft, newContext(content), 'npc.zhao_tiehan', 'player');
    expect(draft.rivals['npc.zhao_tiehan']).toMatchObject({ merit: 0, expelled: true });
  });

  /** Before Steward Pang with a forged ledger of Lan Qiuye's (found or only sensed). */
  function evidence(found: boolean): { run: RunSaveState; trace: string } {
    const draft = draftOf(standNear(atSlot(newRun(), 1), 'npc.steward_pang'));
    const t = commitAct(draft, content, 'npc.lan_qiuye', 'ledger_forgery', 'player').trace;
    if (found) t.discovered = true;
    else t.suspected = true;
    return { run: draft, trace: t.id };
  }
  const accuse = (run: RunSaveState, rival: NpcId, trace: string) =>
    reduce(run, { type: 'accuse', judge: 'npc.steward_pang', rival, evidence: trace }, content);

  it('upheld: the right rival with found evidence is exposed, and the disciple is a whistleblower', () => {
    const { run, trace } = evidence(true);
    const faction = content.npcs.get('npc.steward_pang').faction!;
    const res = accuse(run, 'npc.lan_qiuye', trace);
    expect(res.events).toContainEqual({ type: 'accused', rival: 'npc.lan_qiuye', judge: 'npc.steward_pang', upheld: true });
    expect(res.run.rivals['npc.lan_qiuye']).toMatchObject({ exposed: true, exposures: 1 });
    expect(res.run.world.traces.find((t) => t.id === trace)!.spent).toBe(true);
    expect(res.run.character.fateTags).toContain('fate.whistleblower');
    // +10, through the disciple's standing-gain modifiers (an origin can sour a faction's favor).
    const gain = applyModifiers(10, collectModifiers(run, content), { kind: 'standing_gain', faction });
    expect(gain).toBeGreaterThan(0);
    expect(res.run.social.standing[faction]).toBe(run.social.standing[faction] + gain);
    expect(accuse(res.run, 'npc.lan_qiuye', trace).events).toContainEqual({ type: 'denied', reason: 'you have no such evidence' });
  });

  it('backfire: the wrong rival, or a mere suspicion, costs standing and makes the rival warier', () => {
    const faction = content.npcs.get('npc.steward_pang').faction!;
    for (const [found, rival] of [[true, 'npc.zhao_tiehan'], [false, 'npc.lan_qiuye']] as const) {
      const { run, trace } = evidence(found);
      const res = accuse(run, rival, trace);
      expect(res.events).toContainEqual({ type: 'accused', rival, judge: 'npc.steward_pang', upheld: false });
      expect(res.run.rivals[rival]).toMatchObject({ exposed: false, paranoia: run.rivals[rival]!.paranoia + 20 });
      expect(res.run.social.standing[faction]).toBe(run.social.standing[faction] - 10);
    }
  });
});
