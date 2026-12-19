/**
 * CLI: the rival balance harness (docs/03 §5.5, docs/08 M5).
 *
 *   node tools/balance.ts                       # 1,000 passive + 300 contender seeds
 *   node tools/balance.ts --seeds 200 --scenario passive
 *
 * Prints the 3rd-seat cutoff (median, p10–p90, share in 1,100–1,500), the
 * expulsion rates (any rival, and per rival), the share of contending seeds
 * with at least one sabotage aimed at the disciple, and the field's mean end
 * state. Exits 1 when a band is missed.
 */
import { buildContentDB } from '../src/data/index.ts';
import { BALANCE_SCENARIOS, runBalance, summarize, type BalanceScenario, type BalanceSummary } from './lib/balance.ts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const content = buildContentDB();
const pct = (x: number): string => `${(100 * x).toFixed(1)}%`;

function report(scenario: BalanceScenario, s: BalanceSummary): string[] {
  const lines = [`── ${scenario} · ${s.seeds} seeds`];
  lines.push(`3rd-seat cutoff  median ${s.cutoffMedian} · p10 ${s.cutoffP10} · p90 ${s.cutoffP90} · in 1,100–1,500: ${pct(s.cutoffInBand)}`);
  lines.push(`expelled         any ${pct(s.anyExpelled)} · ${Object.entries(s.expelledBy).map(([k, v]) => `${k.replace('npc.', '')} ${pct(v)}`).join(' · ') || 'none'}`);
  lines.push(`covert acts      ${s.meanActs.toFixed(1)} per month · caught ${s.meanCaught.toFixed(2)}`);
  if (scenario === 'contender') lines.push(`targeted         ${pct(s.targetedWhenContending)} of ${s.contendingSeeds} contending seeds`);
  for (const [id, r] of Object.entries(s.meanRival))
    lines.push(`  ${id.replace('npc.', '').padEnd(12)} L${r.layer.toFixed(2)} · merit ${r.merit.toFixed(0)} · score ${r.score.toFixed(0)}`);
  return lines;
}

const only = arg('scenario');
const scenarios = BALANCE_SCENARIOS.filter((s) => !only || s === only);
let ok = true;
for (const scenario of scenarios) {
  const seeds = Number(arg('seeds') ?? (scenario === 'passive' ? 1000 : 300));
  const s = summarize(runBalance(scenario, seeds, content));
  console.log(report(scenario, s).join('\n'));
  if (scenario === 'passive') {
    const misses = [
      s.cutoffMedian < 1200 || s.cutoffMedian > 1400 ? `cutoff median ${s.cutoffMedian} is not ~1,300` : null,
      s.cutoffInBand < 0.8 ? `only ${pct(s.cutoffInBand)} of cutoffs in 1,100–1,500` : null,
      s.anyExpelled < 0.15 || s.anyExpelled > 0.3 ? `a rival is expelled in ${pct(s.anyExpelled)} of seeds (band 15–30%)` : null,
      ...Object.entries(s.expelledBy).filter(([, v]) => v > 0.4).map(([k, v]) => `${k} is expelled in ${pct(v)} of seeds (> 40%)`),
    ].filter((m): m is string => m !== null);
    for (const m of misses) console.log(`✗ ${m}`);
    ok &&= misses.length === 0;
  } else if (s.targetedWhenContending < 0.9) {
    console.log(`✗ only ${pct(s.targetedWhenContending)} of contending seeds draw a sabotage`);
    ok = false;
  }
}
process.exit(ok ? 0 : 1);
