/**
 * Headless bots for the M1 run skeleton (docs/01 §7.2, docs/08 M1 gate).
 * A bot reads ONLY the perceived view (core/scrutiny/perceive.ts) plus static
 * content, so every simulated run also exercises the Perception Firewall.
 * It returns candidate commands in priority order; the harness (tools/lib/sim.ts)
 * applies the first one the reducer accepts. Bot randomness uses its own Rng,
 * never the run's streams.
 *
 *   cautious  rests when hurt (and while rest can still mend it), cultivates at
 *             Dawn and Night, does chores by day until the merit cutoff is
 *             safe, breaks through only when healthy
 *   greedy    swallows Qi pills, presses every expedition (until badly hurt),
 *             breaks through at once, rests only near collapse (low HP, or Qi
 *             Deviation one step from fatal)
 *   random    fuzzes: free actions (legal or not), every activity, odd options
 *
 * In battle (M3) cautious and greedy play the perfect-read policy
 * (tools/lib/battleBots.ts) and flee from a fleeable fight below 35% / 15% HP;
 * random plays the uniform-random policy plus the odd malformed command.
 */
import { M1_STUB_MERIT_CUTOFF, Rng } from '../../src/core/index.ts';
import type { ContentDB, GameCommand, PerceivedRun } from '../../src/core/index.ts';
import { FACINGS, STANCES } from '../../src/core/schema/index.ts';
import { randomPolicy, reader, type BattlePolicy } from './battleBots.ts';

export const BOT_NAMES = ['cautious', 'greedy', 'random'] as const;
export type BotName = (typeof BOT_NAMES)[number];

export type Bot = (view: PerceivedRun, rng: Rng, content: ContentDB) => GameCommand[];

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const TRAIN: GameCommand = {
  type: 'commit_activity',
  params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'train' },
};
const BREAKTHROUGH: GameCommand = {
  type: 'commit_activity',
  params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'breakthrough' },
};
const AUTO: GameCommand = { type: 'auto_resolve_minigame' };
const PRESS_ON: GameCommand = { type: 'expedition_choice', option: 0 };
const TURN_BACK: GameCommand = { type: 'expedition_choice', option: 1 };

const chore = (content: ContentDB): GameCommand[] =>
  content.chores.all.map((c) => ({ type: 'commit_activity', params: { activity: 'sect_chore', chore: c.id } }));
const expedition = (content: ContentDB): GameCommand[] =>
  content.expeditions.all.map((x) => ({ type: 'commit_activity', params: { activity: 'expedition', expedition: x.id } }));

const hpShare = (v: PerceivedRun): number => v.character.hp / Math.max(1, v.character.stats.max_hp);
const daytime = (v: PerceivedRun): boolean => v.calendar.timeSlot === 'morning' || v.calendar.timeSlot === 'afternoon';
const canBreakThrough = (v: PerceivedRun): boolean =>
  v.character.cultivation.atBottleneck && v.character.cultivation.layer < v.character.cultivation.maxLayer;

/** Battle turn: flee below `fleeBelow` HP share (when allowed), else the policy's picks. */
function fight(v: PerceivedRun, rng: Rng, policy: BattlePolicy, fleeBelow: number): GameCommand[] | null {
  const b = v.battle;
  if (!b) return null;
  const hero = b.combatants.find((c) => c.id === b.player?.id);
  const out: GameCommand[] = [];
  if (b.fleeable && hero && hero.hp / Math.max(1, hero.stats.maxHp) < fleeBelow) out.push({ type: 'battle', command: { kind: 'flee' } });
  for (const command of policy(b, rng)) out.push({ type: 'battle', command });
  return out;
}

function resolvePending(v: PerceivedRun, pressOn: boolean): GameCommand[] | null {
  if (!v.pending) return null;
  if (v.pending.kind === 'minigame') return [AUTO];
  if (v.pending.kind === 'expedition') return pressOn ? [PRESS_ON, TURN_BACK] : [TURN_BACK];
  return [{ type: 'abandon_run' }];
}

export const cautious: Bot = (v, rng, content) => {
  const battle = fight(v, rng, reader, 0.35);
  if (battle) return battle;
  const a = v.character.afflictions;
  const pending = resolvePending(v, hpShare(v) >= 0.6 && a.injury === 0);
  if (pending) return pending;
  // Rest mends only light injuries (≤ 1); serious ones wait for a physician (M4).
  if (a.injury === 1 || a.qiDeviation > 0 || hpShare(v) < 0.5) return [REST];
  if (canBreakThrough(v)) return hpShare(v) >= 0.9 ? [BREAKTHROUGH, REST] : [REST];
  if (daytime(v) && v.merit.net < M1_STUB_MERIT_CUTOFF + 50) return [...chore(content), TRAIN, REST];
  return [TRAIN, REST];
};

export const greedy: Bot = (v, rng, content) => {
  const battle = fight(v, rng, reader, 0.15);
  if (battle) return battle;
  const a = v.character.afflictions;
  const pending = resolvePending(v, hpShare(v) >= 0.25 && a.injury < 2);
  if (pending) return pending;
  const deviationFatal = content.setbacks.find('qi_deviation')?.fatalAt ?? Number.POSITIVE_INFINITY;
  if (hpShare(v) < 0.3 || a.qiDeviation >= deviationFatal - 1) return [REST];
  const out: GameCommand[] = [];
  const pill = v.inventory.items.find((i) => i.def === 'item.pill_qi_gathering');
  if (pill && a.toxicity < 60) out.push({ type: 'use_item', item: pill.id });
  if (canBreakThrough(v)) out.push(BREAKTHROUGH);
  if (v.calendar.timeSlot === 'morning' && hpShare(v) >= 0.7 && a.injury < 2) out.push(...expedition(content));
  if (v.calendar.timeSlot === 'afternoon' && v.merit.net < M1_STUB_MERIT_CUTOFF + 100) out.push(...chore(content));
  out.push(TRAIN, REST);
  return out;
};

export const random: Bot = (v, rng, content) => {
  const battle = fight(v, rng, randomPolicy, 0);
  if (battle) return rng.chance(0.05) ? [{ type: 'battle', command: { kind: 'technique', technique: 'tech.nope' as never, targets: [] } }, ...battle] : battle;
  if (v.pending) {
    const options: GameCommand[] = [AUTO, PRESS_ON, TURN_BACK, { type: 'expedition_choice', option: rng.int(-1, 3) }, REST];
    return rng.shuffle(options);
  }
  const items = [...v.inventory.items.map((i) => i.id), 'ii.9999' as const];
  const techniques = [...v.character.techniques, ...content.techniques.all.map((t) => t.id).slice(0, 2)];
  const free: GameCommand[] = [
    { type: 'step', dir: rng.pick(FACINGS) },
    { type: 'equip', item: rng.chance(0.2) ? null : rng.pick(items), slot: rng.pick(['weapon', 'relic0', 'belt0', 'belt3'] as const) },
    {
      type: 'slot_technique',
      stance: rng.pick(STANCES),
      slot: rng.pick(['technique0', 'technique1', 'counter_art', 'passive'] as const),
      technique: rng.chance(0.2) ? null : (rng.pick(techniques) as never),
    },
    { type: 'use_item', item: rng.pick(items) },
    { type: 'talk', npc: 'npc.steward_pang' },
  ];
  const activities: GameCommand[] = [REST, TRAIN, BREAKTHROUGH, ...chore(content), ...expedition(content)];
  const out = rng.chance(0.35) ? [rng.pick(free)] : [];
  if (rng.chance(0.0005)) out.push({ type: 'abandon_run' });
  return [...out, ...rng.shuffle(activities)];
};

export const BOTS: Readonly<Record<BotName, Bot>> = { cautious, greedy, random };

export function isBotName(name: string): name is BotName {
  return (BOT_NAMES as readonly string[]).includes(name);
}

/** The bot's private generator: separate from every run stream. */
export function botRng(bot: BotName, seed: string): Rng {
  return Rng.fromSeed(`bot:${bot}:${seed}`);
}
