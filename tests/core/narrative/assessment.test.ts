/**
 * The Day 30 Inner Sect Assessment (docs/06 §7, docs/08 M6 gate): golden score
 * arithmetic (the docs/06 reference 1,580), the audit's odds and expulsions,
 * the foundation reading, the ascent, tie-breaks, the bracket, and a whole day
 * played through the reducer with a real duel on the Jade Summit.
 */
import { describe, expect, it } from 'vitest';
import {
  ascentSteps,
  assessmentScore,
  auditChance,
  foundationReading,
  nextRound,
  rankEntries,
  rivalAuditEntries,
  seedBracket,
} from '../../../src/core/narrative/assessmentScore';
import { endorsedFlag, playerEndorsements, rivalEndorsements } from '../../../src/core/narrative/endorsements';
import { reduce } from '../../../src/core/run/reduce';
import type { AssessmentEntry, GameCommand, RunSaveState } from '../../../src/core/schema';
import { content, draftOf, frozenRun, newRun, playAssessment } from '../../helpers/run';

const cfg = content.assessment;
const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

/** The eve of Day 30 (slot 115), arranged; one rest opens the Assessment. */
function eve(arrange: (d: RunSaveState) => void = () => {}, seed = 'jade-0001'): RunSaveState {
  return frozenRun((d) => {
    d.calendar.slot = 115;
    d.character.cultivation.layer = 6;
    d.merit.earned = 650;
    // A month's field: every rival has reached the Assessment's bar.
    for (const r of Object.values(d.rivals)) {
      r.layer = 5;
      r.merit = 400;
    }
    arrange(d);
  }, { seed });
}
const dawn = (run: RunSaveState): RunSaveState => reduce(run, REST, content).run;

describe('score arithmetic (docs/06 §7.5)', () => {
  it('the reference disciple scores 1,580', () => {
    const parts = { merit: 650, steps: 80, duelWins: 2, layer: 6, endorsements: 1, foundationAdjust: foundationReading(92, cfg.foundation) };
    expect(parts.foundationAdjust).toBe(50);
    expect(assessmentScore(cfg, parts)).toBe(1580);
  });

  it('each weight is linear and the reading signed', () => {
    const zero = { merit: 0, steps: 0, duelWins: 0, layer: 0, endorsements: 0, foundationAdjust: 0 };
    expect(assessmentScore(cfg, { ...zero, merit: 1 })).toBe(1);
    expect(assessmentScore(cfg, { ...zero, steps: 1 })).toBe(3);
    expect(assessmentScore(cfg, { ...zero, duelWins: 1 })).toBe(150);
    expect(assessmentScore(cfg, { ...zero, layer: 1 })).toBe(40);
    expect(assessmentScore(cfg, { ...zero, endorsements: 1 })).toBe(100);
    expect(assessmentScore(cfg, { ...zero, foundationAdjust: -100 })).toBe(-100);
  });

  it('the foundation reading: below 50 −100, 90 and above +50 (docs/06 §7.3)', () => {
    expect([0, 49, 50, 89, 90, 100].map((p) => foundationReading(p, cfg.foundation))).toEqual([-100, -100, 0, 0, 50, 50]);
  });

  it('the ascent counts layer, will, purity, demons, injury and the hold, clamped to 0–99', () => {
    const f = { layer: 6, willpower: 12, purity: 92, heartDemon: 0, injury: 0, hold: 'A' as const };
    expect(ascentSteps(cfg, f)).toBe(30 + 36 + 12 + 9 + 10);
    expect(ascentSteps(cfg, { ...f, hold: null })).toBe(87);
    expect(ascentSteps(cfg, { ...f, heartDemon: 2, injury: 1 })).toBe(97 - 16 - 5);
    expect(['S', 'A', 'B', 'C', 'F'].map((g) => ascentSteps(cfg, { ...f, layer: 1, hold: g as never }))).toEqual([72, 67, 62, 57, 47]);
    expect(ascentSteps(cfg, { layer: 9, willpower: 20, purity: 100, heartDemon: 0, injury: 0, hold: 'S' })).toBe(99);
    expect(ascentSteps(cfg, { layer: 1, willpower: 8, purity: 0, heartDemon: 5, injury: 5, hold: 'F' })).toBe(0);
  });
});

describe('the Dawn audit (docs/06 §7.2)', () => {
  const odds = (ledgerBuyer: boolean, whistleblown: boolean, favorsOwed: number) => auditChance(cfg, { ledgerBuyer, whistleblown, favorsOwed });

  it('0.35, +0.1 Ledger Buyer, +0.2 after the Stewardry is exposed, −0.15 per favor Pang owes, at least 0.05', () => {
    expect(odds(false, false, 0)).toBeCloseTo(0.35, 10);
    expect(odds(true, false, 0)).toBeCloseTo(0.45, 10);
    expect(odds(false, true, 0)).toBeCloseTo(0.55, 10);
    expect(odds(true, true, 0)).toBeCloseTo(0.65, 10);
    expect(odds(false, false, 1)).toBeCloseTo(0.2, 10);
    expect(odds(false, false, 2)).toBeCloseTo(0.05, 10);
    expect(odds(false, false, 5)).toBeCloseTo(0.05, 10);
    expect(odds(false, false, -3)).toBeCloseTo(0.35, 10); // a debt TO Pang buys nothing
  });

  it("rivals' forged merit is audited in 30-merit entries", () => {
    expect([0, 1, 30, 31, 95].map((f) => rivalAuditEntries(cfg, f))).toEqual([0, 1, 1, 2, 4]);
  });

  /** One forged ledger line of `amount`, on the eve of Day 30. */
  const forger = (amount: number, seed: string, arrange: (d: RunSaveState) => void = () => {}) =>
    eve((d) => {
      d.merit.earned += amount;
      d.merit.falsified = amount;
      d.merit.ledger.push({ slot: 60, delta: amount, reason: 'ledger adjustment', falsified: true });
      arrange(d);
    }, seed);

  it('over 400 seeds a single forged line is caught about 35% of the time (55% once the Stewardry is exposed)', () => {
    const rate = (arrange?: (d: RunSaveState) => void) => {
      let caught = 0;
      for (let i = 0; i < 400; i++) if ((dawn(forger(40, `audit-${i}`, arrange)).assessment?.candidates[0]?.caught ?? 0) > 0) caught++;
      return caught / 400;
    };
    expect(rate()).toBeGreaterThan(0.28);
    expect(rate()).toBeLessThan(0.42);
    const exposed = rate((d) => d.world.flags.push('flag.stewardry_exposed'));
    expect(exposed).toBeGreaterThan(0.48);
    expect(exposed).toBeLessThan(0.62);
  });

  it('a catch voids the forgery and fines as much again; under 100 the disciple still competes', () => {
    const seed = Array.from({ length: 50 }, (_, i) => `catch-${i}`).find((s) => (dawn(forger(60, s)).assessment?.candidates[0]?.caught ?? 0) > 0)!;
    const run = dawn(forger(60, seed));
    expect(run.assessment?.candidates[0]).toMatchObject({ merit: 710 - 120, penalty: 120, disqualified: false, eligible: true });
    expect(run.ended).toBeNull();
  });

  it('caught with 100 or more forged merit: disqualified, the day goes on without them, the run ends expelled', () => {
    const seed = Array.from({ length: 50 }, (_, i) => `expel-${i}`).find((s) => (dawn(forger(120, s)).assessment?.candidates[0]?.caught ?? 0) > 0)!;
    const run = dawn(forger(120, seed));
    expect(run.ended?.kind).toBe('expelled');
    expect(run.ended?.cause).toContain('120 forged merit');
    const me = run.ended?.assessment?.entries.find((e) => e.candidate === 'player');
    expect(me).toMatchObject({ disqualified: true });
    expect(run.ended?.assessment?.promoted).not.toContain('player');
    expect(run.ended?.assessment?.promoted).toHaveLength(3);
    expect(run.calendar.slot).toBe(119);
  });
});

describe('ranking and the bracket (docs/06 §7.4–§7.5)', () => {
  const entry = (candidate: string, score: number, layer: number, merit: number, over: Partial<AssessmentEntry> = {}): AssessmentEntry => ({
    candidate: candidate as never,
    score,
    layer,
    merit,
    steps: 0,
    duelWins: 0,
    endorsements: 0,
    foundationAdjust: 0,
    eligible: true,
    disqualified: false,
    ...over,
  });

  it('ties go to the higher layer, then the higher net merit; the ineligible and disqualified rank last', () => {
    const ranked = rankEntries([
      entry('npc.a', 1200, 5, 400),
      entry('npc.b', 1200, 6, 300),
      entry('npc.c', 1200, 6, 350),
      entry('npc.d', 2000, 9, 900, { disqualified: true }),
      entry('player', 1500, 3, 900, { eligible: false }),
      entry('npc.e', 1300, 4, 100),
    ]);
    expect(ranked.map((e) => e.candidate)).toEqual(['npc.e', 'npc.c', 'npc.b', 'npc.a', 'npc.d', 'player']);
  });

  it('seeds 1v8, 4v5, 2v7, 3v6 so the top two meet only in the final; a missing seed is a bye', () => {
    const seeds = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'] as never[];
    expect(seedBracket(seeds).map((m) => `${m.a}v${m.b}`)).toEqual(['s1vs8', 's4vs5', 's2vs7', 's3vs6']);
    const five = seedBracket(seeds.slice(0, 5));
    expect(five.map((m) => [m.a, m.b])).toEqual([['s1', null], ['s4', 's5'], ['s2', null], ['s3', null]]);
    const semis = nextRound(seedBracket(seeds).map((m) => ({ ...m, winner: m.a })), 1);
    expect(semis.map((m) => `${m.a}v${m.b}`)).toEqual(['s1vs4', 's2vs3']);
  });
});

describe('endorsements (docs/06 §5)', () => {
  it("a leader's word needs the asking AND standing 60; otherwise it goes to the protégé unless exposed", () => {
    const run = draftOf(newRun());
    expect(playerEndorsements(run, content)).toBe(0);
    expect(rivalEndorsements(run, content, 'npc.lan_qiuye')).toBe(1);
    run.world.flags.push(endorsedFlag('stewardry'));
    expect(playerEndorsements(run, content)).toBe(0); // asked, but standing 0
    run.social.standing.stewardry = 60;
    expect(playerEndorsements(run, content)).toBe(1);
    expect(rivalEndorsements(run, content, 'npc.lan_qiuye')).toBe(0);
    run.social.standing.stewardry = 59;
    expect(playerEndorsements(run, content)).toBe(0); // lapsed
    run.rivals['npc.zhao_tiehan']!.exposed = true;
    expect(rivalEndorsements(run, content, 'npc.zhao_tiehan')).toBe(0);
    run.character.fateTags.push('fate.rats_friend');
    expect(playerEndorsements(run, content)).toBe(1); // Ren Jiu's word
  });
});

describe('Day 30 through the reducer', () => {
  const strong = (seed: string) =>
    eve((d) => {
      d.character.cultivation.layer = 9;
      d.merit.earned = 1500;
      d.character.afflictions.foundationPurity = 95;
    }, seed);

  it('Dawn → Morning (the hold) → three rounds → Night, one slot per phase, every match decided', () => {
    let run = dawn(strong('day30-a'));
    expect(run.assessment?.phase).toBe('dawn');
    run = reduce(run, { type: 'advance_assessment' }, content).run;
    expect(run.assessment?.phase).toBe('morning');
    expect(run.calendar.slot).toBe(117);
    expect(run.pending).toMatchObject({ kind: 'minigame', minigame: 'body_tempering', tier: 3, context: { ascent: true } });
    expect(reduce(run, { type: 'advance_assessment' }, content).events[0]).toMatchObject({ type: 'denied', reason: 'finish the current activity first' });
    run = reduce(run, { type: 'auto_resolve_minigame' }, content).run;
    expect(run.assessment?.hold).toBe('C');
    expect(run.assessment?.candidates[0]?.steps).toBe(99);
    expect(run.assessment?.candidates[0]?.foundationAdjust).toBe(50);
    run = reduce(run, { type: 'advance_assessment' }, content).run;
    expect(run.assessment?.phase).toBe('afternoon');
    expect(run.assessment?.bracket.filter((m) => m.round === 0)).toHaveLength(4);
    // Seven candidates: the top seed (the disciple) has a bye, then a real, non-lethal battle on the summit.
    expect(run.assessment?.bracket[0]).toMatchObject({ a: 'player', b: null, winner: 'player' });
    expect(run.battle).toBeNull();
    run = reduce(run, { type: 'advance_assessment' }, content).run;
    expect(run.assessment?.round).toBe(1);
    expect(run.battle).toMatchObject({ encounter: 'enc.summit_lan', closesSlot: null });
    expect(content.encounters.get(run.battle!.encounter)).toMatchObject({ arena: 'arena.jade_summit', lethal: false, context: 'assessment' });
    expect(run.assessment?.duel).not.toBeNull();
    expect(reduce(run, REST, content).events[0]).toMatchObject({ type: 'denied' });
    const end = playAssessment(run);
    expect(end.ended?.kind).toMatch(/promoted|missed_cutoff/);
    expect(end.calendar.slot).toBe(119);
    const a = end.assessment!;
    expect(a.bracket).toHaveLength(7);
    for (const m of a.bracket) if (m.a && m.b) expect([m.a, m.b]).toContain(m.winner);
    const result = end.ended!.assessment!;
    expect(result.promoted).toHaveLength(3);
    expect(result.entries.map((e) => e.candidate)).toContain('player');
    expect(result.entries[result.playerRank - 1]?.candidate).toBe('player');
    const wins = Object.fromEntries(a.candidates.map((c) => [c.candidate, c.duelWins]));
    for (const e of result.entries) expect(e.duelWins).toBe(wins[e.candidate]);
    expect(result.entries.reduce((n, e) => n + e.duelWins, 0)).toBe(a.bracket.filter((m) => m.a && m.b).length);
    // A bye is no win: the disciple's wins are the duels they actually took.
    expect(wins.player).toBe(a.bracket.filter((m) => m.a && m.b && m.winner === 'player').length);
  });

  it('is deterministic: the same seed reads the same verdict', () => {
    const a = playAssessment(dawn(strong('day30-b')));
    const b = playAssessment(dawn(strong('day30-b')));
    expect(a.ended).toEqual(b.ended);
  });
});
