/**
 * CLI: simulate one 116-slot run headlessly (docs/08 M1, docs/01 §7.1).
 * Runs on Node ≥ 22.18 type stripping, straight from src/.
 *
 *   node tools/run-sim.ts --seed jade-0001 --bot cautious
 *   node tools/run-sim.ts --seed jade-0001 --bot greedy --record tests/fixtures/replays/greedy.json
 *   node tools/run-sim.ts --seeds 200 --bot random          # many seeds: outcome and echo tally
 *   node tools/run-sim.ts --replay tests/fixtures/replays/cautious-jade-0001.json
 *   node tools/run-sim.ts --load save.json --bot cautious   # finish an exported save
 *
 * Prints the final day/slot, layer, net merit, spirit stones, setbacks, end
 * kind and the final state hash. Exits 1 on an invariant breach or a stuck run.
 * With --seeds, every life is concluded into one profile (core/samsara, M7) and
 * the echoes the fleet woke are tallied beside the endings.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { deserializeRun } from '../src/core/persistence/serialize.ts';
import { createMeta } from '../src/core/meta/profile.ts';
import { REPLAY_PROFILE, replay, type GoldenReplay } from '../src/core/run/replay.ts';
import { concludeRun } from '../src/core/samsara/conclude.ts';
import { buildContentDB } from '../src/data/index.ts';
import { BOT_NAMES, isBotName, type BotName } from './lib/bots.ts';
import { formatCapsule, formatSummary, resumeRun, simulateRun } from './lib/sim.ts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const content = buildContentDB();

const replayPath = arg('replay');
if (replayPath) {
  const golden = JSON.parse(readFileSync(replayPath, 'utf8')) as GoldenReplay;
  const r = replay(golden, content);
  if (!r.ok) fail(`replay refused: ${r.errors.join('; ')}`);
  const verdict = r.hash === golden.expectHash ? '✓ matches' : `✗ expected ${golden.expectHash}`;
  console.log(`replay ${replayPath}: ${r.applied} applied, ${r.denied} denied → ${r.hash} ${verdict}`);
  process.exit(r.hash === golden.expectHash ? 0 : 1);
}

const botName = arg('bot') ?? 'cautious';
if (!isBotName(botName)) fail(`unknown bot "${botName}" (expected ${BOT_NAMES.join(' | ')})`);
const bot: BotName = botName;

const many = arg('seeds');
if (many) {
  const n = Number(many);
  if (!Number.isInteger(n) || n < 1) fail('--seeds needs a positive integer');
  const tally = new Map<string, number>();
  const echoes = new Map<string, number>();
  let meta = createMeta(REPLAY_PROFILE);
  for (let i = 0; i < n; i++) {
    const { run, summary } = simulateRun(`sim-${String(i).padStart(4, '0')}`, bot, content);
    tally.set(summary.endKind, (tally.get(summary.endKind) ?? 0) + 1);
    const c = concludeRun(run, meta, content);
    if (!c.ok) fail(`sim-${i}: ${c.reason}`);
    meta = c.meta;
    for (const e of c.earned) echoes.set(e, (echoes.get(e) ?? 0) + 1);
  }
  console.log(`${n} seeds · bot ${bot}: ${[...tally].map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  const woke = [...echoes].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace('echo.', '')} ${v}`);
  console.log(`echoes woken: ${woke.length > 0 ? woke.join(' · ') : 'none'} · karma ${meta.karma.virtuous}/${meta.karma.ruthless}`);
  process.exit(0);
}

const loadPath = arg('load');
if (loadPath) {
  const loaded = deserializeRun(readFileSync(loadPath, 'utf8'));
  if (!loaded.ok) fail(`save refused (${loaded.reason}): ${loaded.errors.slice(0, 5).join('; ')}`);
  if (loaded.value.ended) fail(`that run already ended: ${loaded.value.ended.kind}`);
  try {
    console.log(formatSummary(resumeRun(loaded.value, bot, content).summary));
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
  process.exit(0);
}

const seed = arg('seed') ?? 'jade-0001';
let result;
try {
  result = simulateRun(seed, bot, content);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
console.log(formatSummary(result.summary));

const record = arg('record');
if (record) {
  writeFileSync(record, formatCapsule(result.capsule));
  console.log(`recorded ${result.capsule.commands.length} commands → ${record}`);
}
