/**
 * Shared driver for the M1 bot gate (docs/08 M1): run one bot over N literal
 * seeds; every run must end, with zero InvariantErrors and zero uncaught
 * exceptions (simulateRun asserts every invariant after every command).
 */
import { RUN_END_KINDS, type RunEndKind } from '../../src/core/schema';
import { buildContentDB } from '../../src/data';
import type { BotName } from '../../tools/lib/bots';
import { simulateRun, type SimSummary } from '../../tools/lib/sim';

export const FLEET_SEEDS = 1000;
/** Generous: 1,000 runs take a few seconds; slow CI machines get headroom. */
export const FLEET_TIMEOUT_MS = 120_000;

export interface FleetReport {
  readonly errors: readonly string[];
  readonly ends: Readonly<Partial<Record<RunEndKind, number>>>;
  readonly summaries: readonly SimSummary[];
}

export function runFleet(bot: BotName, seeds = FLEET_SEEDS): FleetReport {
  const content = buildContentDB();
  const errors: string[] = [];
  const ends: Partial<Record<RunEndKind, number>> = {};
  const summaries: SimSummary[] = [];
  for (let i = 0; i < seeds; i++) {
    const seed = `fleet-${String(i).padStart(4, '0')}`;
    try {
      const { summary } = simulateRun(seed, bot, content);
      summaries.push(summary);
      const kind = summary.endKind as RunEndKind;
      if (!RUN_END_KINDS.includes(kind)) errors.push(`${seed}: unknown end kind ${kind}`);
      ends[kind] = (ends[kind] ?? 0) + 1;
    } catch (e) {
      errors.push(`${seed}: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    }
  }
  return { errors, ends, summaries };
}
