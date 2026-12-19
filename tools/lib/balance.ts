/**
 * The rival balance harness (docs/03 §5.5, docs/08 M5 gate). Runs whole months
 * headlessly and measures the bands the rival simulation must land in:
 *
 *   passive    the disciple rests every slot: the field alone decides the
 *              3rd-seat cutoff and the expulsions
 *   contender  the disciple rests too, but the harness keeps its projected
 *              score level with the field's 2nd seat (merit effects applied
 *              between slots), so it sits in the projected top 4 all month:
 *              the case the "≥ 1 sabotage targets the player" band is about
 *
 * The cutoff is the 3rd-highest provisional score (core/rivals/standings.ts)
 * among candidates at or above the Assessment's minimum layer, read on the
 * morning of Day 30. Only core functions are called: reduce for the slots,
 * applyEffects for the contender's pace.
 */
import { applyEffects, createMeta, createRun, projectedStandings, rankOf, reduce } from '../../src/core/index.ts';
import type { ContentDB, GameCommand, NpcId, RunSaveState, SabotageMethod } from '../../src/core/index.ts';
import { simCreation } from './sim.ts';

export const BALANCE_SCENARIOS = ['passive', 'contender'] as const;
export type BalanceScenario = (typeof BALANCE_SCENARIOS)[number];

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

export interface SeedReport {
  readonly seed: string;
  readonly scenario: BalanceScenario;
  /** The 3rd-seat cutoff score on Day 30. */
  readonly cutoff: number;
  readonly expelled: readonly NpcId[];
  /** Covert acts by method, and how many were aimed at the disciple. */
  readonly acts: Readonly<Partial<Record<SabotageMethod, number>>>;
  readonly actsOnPlayer: number;
  /** Covert acts by actor. */
  readonly actsBy: Readonly<Record<string, number>>;
  /** Rivals the sect caught in the act. */
  readonly caught: number;
  /** Slots the disciple started in the projected top 4. */
  readonly topFourSlots: number;
  /** Final layer and counted merit per rival. */
  readonly rivals: Readonly<Record<string, { readonly layer: number; readonly merit: number; readonly score: number }>>;
}

/** Third seat among candidates who may sit the Assessment (layer ≥ minLayer). */
export function cutoffOf(run: RunSaveState, content: ContentDB): number {
  const eligible = projectedStandings(run, content).filter((s) => s.layer >= content.assessment.minLayer);
  return eligible[content.assessment.seats - 1]?.score ?? 0;
}

/** Lift the contender's merit until it matches the 2nd seat's projected score. */
function keepPace(run: RunSaveState, content: ContentDB): RunSaveState {
  const standings = projectedStandings(run, content);
  const field = standings.filter((s) => s.candidate !== 'player');
  const target = field[1]?.score ?? 0;
  const mine = standings.find((s) => s.candidate === 'player')?.score ?? 0;
  const gap = Math.ceil(target - mine) + 1;
  if (gap <= 0) return run;
  return applyEffects(run, [{ kind: 'merit', delta: gap, reason: 'balance harness: keeping pace' }], content).run;
}

export function simulateBalance(seed: string, scenario: BalanceScenario, content: ContentDB): SeedReport {
  const created = createRun(simCreation(seed), createMeta('profile.balance'), content);
  if (!created.ok) throw new Error(`balance ${seed}: ${created.errors.join('; ')}`);
  let run = created.run;
  let topFourSlots = 0;
  let caught = 0;
  // The standings are read at the dawn of Day 30, before the Assessment plays out.
  while (!run.ended && !run.assessment) {
    if (scenario === 'contender') run = keepPace(run, content);
    const rank = rankOf(projectedStandings(run, content), 'player');
    if (rank >= 1 && rank <= 4) topFourSlots++;
    const r = reduce(run, REST, content);
    if (r.events.length === 1 && r.events[0]?.type === 'denied') throw new Error(`balance ${seed}: rest denied at slot ${run.calendar.slot}`);
    for (const e of r.events) if (e.type === 'rival_exposed' && e.by === 'sect') caught++;
    run = r.run;
  }
  const acts: Partial<Record<SabotageMethod, number>> = {};
  const actsBy: Record<string, number> = {};
  for (const t of run.world.traces) {
    acts[t.method] = (acts[t.method] ?? 0) + 1;
    actsBy[t.actor] = (actsBy[t.actor] ?? 0) + 1;
  }
  const rivals: Record<string, { layer: number; merit: number; score: number }> = {};
  for (const s of projectedStandings(run, content)) if (s.candidate !== 'player') rivals[s.candidate] = { layer: s.layer, merit: s.merit, score: s.score };
  return {
    seed,
    scenario,
    cutoff: cutoffOf(run, content),
    expelled: Object.values(run.rivals).filter((r) => r.expelled).map((r) => r.id),
    acts,
    actsOnPlayer: run.world.traces.filter((t) => t.target === 'player').length,
    actsBy,
    caught,
    topFourSlots,
    rivals,
  };
}

/** A week of slots in the top 4 makes the disciple a contender for the band. */
export const CONTENDER_SLOTS = 28;

export interface BalanceSummary {
  readonly seeds: number;
  readonly cutoffMedian: number;
  readonly cutoffP10: number;
  readonly cutoffP90: number;
  /** Share of seeds whose cutoff lies in 1,100–1,500. */
  readonly cutoffInBand: number;
  /** Share of seeds where at least one rival is expelled. */
  readonly anyExpelled: number;
  /** Per rival: share of seeds where they are expelled. */
  readonly expelledBy: Readonly<Record<string, number>>;
  /** Among seeds with the disciple in the top 4: share with ≥ 1 act aimed at it. */
  readonly targetedWhenContending: number;
  readonly contendingSeeds: number;
  readonly meanActs: number;
  readonly meanCaught: number;
  readonly meanRival: Readonly<Record<string, { readonly layer: number; readonly merit: number; readonly score: number }>>;
}

const quantile = (sorted: readonly number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;

export function summarize(reports: readonly SeedReport[]): BalanceSummary {
  const n = Math.max(1, reports.length);
  const cutoffs = reports.map((r) => r.cutoff).sort((a, b) => a - b);
  const expelledBy: Record<string, number> = {};
  const meanRival: Record<string, { layer: number; merit: number; score: number }> = {};
  for (const r of reports) {
    for (const id of r.expelled) expelledBy[id] = (expelledBy[id] ?? 0) + 1 / n;
    for (const [id, v] of Object.entries(r.rivals)) {
      const m = (meanRival[id] ??= { layer: 0, merit: 0, score: 0 });
      m.layer += v.layer / n;
      m.merit += v.merit / n;
      m.score += v.score / n;
    }
  }
  const contending = reports.filter((r) => r.topFourSlots >= CONTENDER_SLOTS);
  return {
    seeds: reports.length,
    cutoffMedian: quantile(cutoffs, 0.5),
    cutoffP10: quantile(cutoffs, 0.1),
    cutoffP90: quantile(cutoffs, 0.9),
    cutoffInBand: reports.filter((r) => r.cutoff >= 1100 && r.cutoff <= 1500).length / n,
    anyExpelled: reports.filter((r) => r.expelled.length > 0).length / n,
    expelledBy,
    targetedWhenContending: contending.length > 0 ? contending.filter((r) => r.actsOnPlayer > 0).length / contending.length : 0,
    contendingSeeds: contending.length,
    meanActs: reports.reduce((s, r) => s + Object.values(r.acts).reduce((a, b) => a + (b ?? 0), 0), 0) / n,
    meanCaught: reports.reduce((s, r) => s + r.caught, 0) / n,
    meanRival,
  };
}

export function runBalance(scenario: BalanceScenario, seeds: number, content: ContentDB, prefix = 'balance'): SeedReport[] {
  const out: SeedReport[] = [];
  for (let i = 0; i < seeds; i++) out.push(simulateBalance(`${prefix}-${String(i).padStart(4, '0')}`, scenario, content));
  return out;
}
