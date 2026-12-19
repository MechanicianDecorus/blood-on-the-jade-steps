/**
 * The headless run harness (docs/01 §7.1 "Simulation", docs/08 M1 gate). It
 * creates a run, lets a bot pick commands from the perceived view, applies the
 * first one the reducer accepts, and checks every run invariant after every
 * applied command. It records the applied commands as a replay capsule.
 *
 * A bot's `{ play }` choice is played here with a scripted player that reads
 * only the perceived session (tools/lib/players.ts); the capsule records the
 * resulting `resolve_minigame` with its whole input log.
 *
 * A run that has not ended after MAX_COMMANDS applied commands, or a turn in
 * which no candidate (nor the fallbacks) is accepted, is a stuck run: an error.
 */
import {
  assertRunInvariants,
  createMeta,
  createRun,
  currentTimeSlot,
  netMerit,
  questStatus,
  perceiveRun,
  reduce,
  stateHash,
} from '../../src/core/index.ts';
import type { ContentDB, CreationChoices, GameCommand, RunSaveState } from '../../src/core/index.ts';
import { REPLAY_PROFILE, type GoldenReplay } from '../../src/core/run/replay.ts';
import type { Rng } from '../../src/core/rng/prng.ts';
import { BOTS, botRng, type BotChoice, type BotName } from './bots.ts';
import { newMemory } from './socialBot.ts';
import { makePlayer, playSession } from './players.ts';

/** 116 slots and Day 30, each with resolutions, walks, talks and free actions, with room to spare. */
export const MAX_COMMANDS = 10_000;

const FALLBACKS: readonly GameCommand[] = [
  { type: 'battle', command: { kind: 'wait' } },
  { type: 'auto_resolve_minigame' },
  { type: 'expedition_choice', option: 1 },
  { type: 'commit_activity', params: { activity: 'rest' } },
  { type: 'end_dialogue' },
  { type: 'advance_assessment' },
];

/** Trait picks the bots draw from: each within the 3-point budget, no exclusive pair (docs/06 §2.4). */
const TRAIT_SETS = [
  [],
  ['trait.iron_stomach'],
  ['trait.keen_nose', 'trait.light_sleeper'],
  ['trait.silver_tongue', 'trait.frail'],
  ['trait.tone_deaf', 'trait.steady_hands', 'trait.deep_lungs'],
  ['trait.indebted', 'trait.keen_nose', 'trait.iron_stomach'],
  ['trait.greedy_breath', 'trait.gullible', 'trait.iron_stomach', 'trait.keen_nose'],
] as const;
const SPREADS = [
  { constitution: 2, agility: 2, spirit: 2, comprehension: 2, willpower: 2 },
  { spirit: 5, willpower: 5 },
  { constitution: 4, agility: 4, willpower: 2 },
  { comprehension: 6, spirit: 4 },
] as const;

/** The default disciple, varied per seed so sims cover the four open origins, every base root, traits and spreads. */
export function simCreation(seed: string): CreationChoices {
  const rng = botRng('random', `creation:${seed}`);
  const roots = [
    { root: 'root.single_heavenly', rootElements: ['fire'] },
    { root: 'root.dual', rootElements: ['water', 'wood'] },
    { root: 'root.tri', rootElements: ['metal', 'earth', 'water'] },
    { root: 'root.mottled', rootElements: [] },
  ] as const;
  const r = rng.pick(roots);
  return {
    name: 'Bot Disciple',
    origin: rng.pick(['origin.fallen_apothecary', 'origin.disgraced_duelist', 'origin.desperate_beggar', 'origin.exiled_heir'] as const),
    root: r.root,
    rootElements: [...r.rootElements],
    attributeSpend: { ...rng.pick(SPREADS) },
    traits: [...rng.pick(TRAIT_SETS)],
    carriedEchoes: [],
    heirloom: null,
    seed,
  };
}

export interface SimSummary {
  readonly seed: string;
  readonly bot: BotName;
  readonly endKind: string;
  readonly cause: string;
  readonly day: number;
  readonly slot: number;
  readonly timeSlot: string;
  readonly layer: number;
  readonly netMerit: number;
  /** The disciple's place on the Day 30 verdict (null when the run ended before it). */
  readonly rank: number | null;
  /** The disciple's Assessment score (null when the run ended before it, or they never competed). */
  readonly score: number | null;
  readonly spiritStones: number;
  readonly setbacksSuffered: number;
  readonly afflictions: RunSaveState['character']['afflictions'];
  readonly commands: number;
  readonly deniedAttempts: number;
  /** Conversations opened and answers given (M6). */
  readonly talks: number;
  readonly answers: number;
  /** Every quest the run started, at its final status. */
  readonly quests: Readonly<Record<string, string>>;
  /** Real duels the disciple fought on the summit, and those won. */
  readonly summitDuels: number;
  readonly summitWins: number;
  readonly hash: string;
}

export interface SimResult {
  readonly run: RunSaveState;
  readonly summary: SimSummary;
  readonly capsule: GoldenReplay;
}

const isDenied = (events: readonly { type: string }[]): boolean => events.length === 1 && events[0]?.type === 'denied';

interface PlayOut {
  readonly run: RunSaveState;
  readonly commands: GameCommand[];
  readonly applied: number;
  readonly deniedAttempts: number;
  readonly talks: number;
  readonly answers: number;
}

/** A bot choice as a command: `{ play }` plays the pending session and resolves it with the log. */
function toCommand(run: RunSaveState, choice: Exclude<BotChoice, { walk: unknown }>, rng: Rng, content: ContentDB): GameCommand | null {
  if (!('play' in choice)) return choice;
  const played = playSession(run, content, makePlayer(choice.play, rng));
  return played ? { type: 'resolve_minigame', inputs: played.inputs, endTick: played.endTick } : null;
}

/** Let `bot` play `start` until the run ends, asserting invariants after every applied command. */
function playOut(start: RunSaveState, bot: BotName, content: ContentDB): PlayOut {
  let run = start;
  assertRunInvariants(run, content);
  const choose = BOTS[bot];
  const rng = botRng(bot, run.seed);
  const memory = newMemory();
  const commands: GameCommand[] = [];
  let applied = 0;
  let deniedAttempts = 0;
  let talks = 0;
  let answers = 0;
  while (!run.ended) {
    if (applied >= MAX_COMMANDS) throw new Error(`sim ${run.seed}/${bot}: no end after ${MAX_COMMANDS} commands`);
    const candidates = [...choose(perceiveRun(run, content), rng, content, memory), ...FALLBACKS];
    let accepted = false;
    for (const choice of candidates) {
      if ('walk' in choice) {
        // A planned walk: one `step` per tile, each applied and checked like any command.
        for (const dir of choice.walk) {
          const step: GameCommand = { type: 'step', dir };
          const r = reduce(run, step, content);
          commands.push(step);
          if (isDenied(r.events)) break;
          run = r.run;
          applied++;
          assertRunInvariants(run, content);
        }
        accepted = true;
        break;
      }
      const cmd = toCommand(run, choice, rng, content);
      if (!cmd) continue;
      const r = reduce(run, cmd, content);
      commands.push(cmd);
      if (isDenied(r.events)) {
        deniedAttempts++;
        continue;
      }
      run = r.run;
      applied++;
      if (r.events.some((e) => e.type === 'dialogue') && cmd.type === 'talk') talks++;
      if (cmd.type === 'choose') answers++;
      accepted = true;
      break;
    }
    if (!accepted) throw new Error(`sim ${run.seed}/${bot}: stuck at slot ${run.calendar.slot}`);
    assertRunInvariants(run, content);
  }
  return { run, commands, applied, deniedAttempts, talks, answers };
}

function summarize(out: PlayOut, bot: BotName, content: ContentDB): SimSummary {
  const { run } = out;
  const duels = (run.assessment?.bracket ?? []).filter((m) => m.a !== null && m.b !== null && (m.a === 'player' || m.b === 'player'));
  const ch = run.character;
  return {
    seed: run.seed,
    bot,
    endKind: run.ended?.kind ?? 'none',
    cause: run.ended?.cause ?? '',
    day: Math.floor(run.calendar.slot / 4) + 1,
    slot: run.calendar.slot,
    timeSlot: currentTimeSlot(run),
    layer: ch.cultivation.layer,
    netMerit: netMerit(run.merit),
    rank: run.ended?.assessment?.playerRank ?? null,
    score: run.ended?.assessment?.entries.find((e) => e.candidate === 'player')?.score ?? null,
    spiritStones: run.inventory.spiritStones,
    setbacksSuffered: run.stats.setbacksSuffered,
    afflictions: { ...ch.afflictions },
    commands: out.applied,
    deniedAttempts: out.deniedAttempts,
    talks: out.talks,
    answers: out.answers,
    quests: Object.fromEntries(Object.keys(run.world.quests).map((q) => [q, questStatus(run, content, q as never)])),
    summitDuels: duels.length,
    summitWins: duels.filter((m) => m.winner === 'player').length,
    hash: stateHash(run),
  };
}

export function simulateRun(seed: string, bot: BotName, content: ContentDB, creation = simCreation(seed)): SimResult {
  const created = createRun(creation, createMeta(REPLAY_PROFILE), content);
  if (!created.ok) throw new Error(`sim ${seed}: invalid creation: ${created.errors.join('; ')}`);
  const out = playOut(created.run, bot, content);
  const summary = summarize(out, bot, content);
  return { run: out.run, summary, capsule: { seed, creation, commands: out.commands, expectHash: summary.hash } };
}

/** `run-sim --load`: let a bot finish a saved run (docs/01 §5 export/import). */
export function resumeRun(save: RunSaveState, bot: BotName, content: ContentDB): { run: RunSaveState; summary: SimSummary } {
  const out = playOut(save, bot, content);
  return { run: out.run, summary: summarize(out, bot, content) };
}

export function formatSummary(s: SimSummary): string {
  const a = s.afflictions;
  return [
    `seed ${s.seed} · bot ${s.bot}`,
    `ended     ${s.endKind} — ${s.cause}`,
    `calendar  Day ${s.day}, ${s.timeSlot} (slot ${s.slot})`,
    `layer     Qi Condensation ${s.layer}`,
    `merit     ${s.netMerit} net`,
    `verdict   ${s.rank === null ? 'no Assessment' : `rank ${s.rank}, score ${s.score ?? '—'}`}`,
    `stones    ${s.spiritStones}`,
    `setbacks  ${s.setbacksSuffered} suffered · injury ${a.injury} · qi deviation ${a.qiDeviation} · toxicity ${a.toxicity} · purity ${a.foundationPurity} · heart demon ${a.heartDemon}`,
    `commands  ${s.commands} applied, ${s.deniedAttempts} denied attempts`,
    `social    ${s.talks} conversations, ${s.answers} answers; quests ${Object.entries(s.quests).map(([q, st]) => `${q.slice(6)} ${st}`).join(', ') || 'none'}`,
    `summit    ${s.summitDuels} duels, ${s.summitWins} won`,
    `hash      ${s.hash}`,
  ].join('\n');
}

/** A reviewable fixture: header fields first, then one command per line. */
export function formatCapsule(c: GoldenReplay): string {
  const lines = c.commands.map((cmd) => `  ${JSON.stringify(cmd)}`).join(',\n');
  return [
    '{',
    `  "seed": ${JSON.stringify(c.seed)},`,
    `  "expectHash": ${JSON.stringify(c.expectHash)},`,
    `  "creation": ${JSON.stringify(c.creation)},`,
    `  "commands": [\n${lines}\n  ]`,
    '}',
    '',
  ].join('\n');
}
