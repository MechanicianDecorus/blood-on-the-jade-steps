/**
 * M5 gate (docs/08, docs/03 §5.5): the 1,000-seed rival balance harness
 * (tools/lib/balance.ts). With a passive disciple the 3rd-seat cutoff has a
 * median near 1,300 with 80% of seeds in 1,100–1,500, a rival is expelled in
 * 15–30% of seeds and no rival in more than 40%. A disciple held in the
 * projected top 4 draws at least one sabotage in ≥ 90% of seeds.
 */
import { describe, expect, it } from 'vitest';
import { buildContentDB } from '../../src/data';
import { runBalance, summarize, type BalanceSummary } from '../../tools/lib/balance';

describe('rival balance', () => {
  const content = buildContentDB();
  let passive: BalanceSummary;

  it('passive disciple, 1,000 seeds: cutoff near 1,300, 80% in 1,100–1,500', { timeout: 120_000 }, () => {
    passive = summarize(runBalance('passive', 1000, content));
    expect(passive.cutoffMedian).toBeGreaterThanOrEqual(1200);
    expect(passive.cutoffMedian).toBeLessThanOrEqual(1400);
    expect(passive.cutoffInBand).toBeGreaterThanOrEqual(0.8);
  });

  it('passive disciple: a rival is expelled in 15–30% of seeds, none in more than 40%', () => {
    expect(passive.anyExpelled).toBeGreaterThanOrEqual(0.15);
    expect(passive.anyExpelled).toBeLessThanOrEqual(0.3);
    for (const [rival, share] of Object.entries(passive.expelledBy)) expect(share, rival).toBeLessThanOrEqual(0.4);
  });

  it('every rival but Ren Jiu acts covertly; an unbetrayed Ren Jiu never does', { timeout: 60_000 }, () => {
    const reports = runBalance('contender', 200, content, 'targets');
    const actors = new Set(reports.flatMap((r) => Object.keys(r.actsBy)));
    expect([...actors].sort()).toEqual(['npc.gu_shen', 'npc.hua_yue', 'npc.lan_qiuye', 'npc.mo_xianling', 'npc.zhao_tiehan']);
    // All seven methods turn up across the field.
    expect(new Set(reports.flatMap((r) => Object.keys(r.acts))).size).toBe(7);
  });

  it('a disciple in the projected top 4 draws ≥ 1 sabotage in ≥ 90% of seeds', { timeout: 120_000 }, () => {
    const s = summarize(runBalance('contender', 300, content));
    expect(s.contendingSeeds).toBeGreaterThanOrEqual(270);
    expect(s.targetedWhenContending).toBeGreaterThanOrEqual(0.9);
  });
});
