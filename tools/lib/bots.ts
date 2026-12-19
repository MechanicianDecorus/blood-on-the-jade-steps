/**
 * Headless bots for the run (docs/01 §7.2, docs/08 M1 and M4 gates).
 * A bot reads ONLY the perceived view (core/scrutiny/perceive.ts) plus static
 * content, so every simulated run also exercises the Perception Firewall.
 * It returns candidate choices in priority order; the harness (tools/lib/sim.ts)
 * applies the first one the reducer accepts. A `{ play }` choice asks the
 * harness to play the pending minigame with a scripted player
 * (tools/lib/players.ts, which reads only the perceived session) and to send
 * the resulting `resolve_minigame`. Bot randomness uses its own Rng, never the
 * run's streams.
 *
 *   cautious  plays every session perfectly until it is a practiced routine,
 *             then auto-resolves (but always plays its breakthroughs and
 *             clearings); rests when hurt, sees Physician Su for serious
 *             injuries, stills the heart at Dawn, clears blocked channels,
 *             studies the manual copies it carries, cultivates at Dawn and
 *             Night, works chores (Martial Forms in the morning) until the
 *             merit cutoff is safe, breaks through only when healthy
 *   greedy    auto-resolves whatever it can, plays the rest perfectly, but
 *             under a bright moon sometimes Deep-Draws its Qi Gathering; refines
 *             and swallows Qi pills, presses every expedition (until badly
 *             hurt), breaks through at once, rests only near collapse (low HP,
 *             or Qi Deviation one step from fatal)
 *   random    fuzzes: free actions (legal or not), every activity, odd options,
 *             random / idle / greedy minigame play
 *
 * Since M6 every bot has a social life (tools/lib/socialBot.ts): cautious and
 * greedy walk to someone about on alternate slots, talk and answer by temper;
 * random answers anything. On Day 30 they advance the Assessment, play its
 * final hold (cautious in earnest, greedy by routine) and fight its duels.
 *
 * In battle (M3) cautious and greedy play the perfect-read policy
 * (tools/lib/battleBots.ts) and flee from a fleeable fight below 35% / 15% HP;
 * random plays the uniform-random policy plus the odd malformed command.
 */
import { Rng } from '../../src/core/index.ts';
import type { ContentDB, Facing, GameCommand, PerceivedRun } from '../../src/core/index.ts';
import { FACINGS, STANCES } from '../../src/core/schema/index.ts';
import { randomPolicy, reader, type BattlePolicy } from './battleBots.ts';
import { assessmentTurn, converse, visit, type BotMemory } from './socialBot.ts';
import { PLAYER_NAMES, type PlayerName } from './players.ts';

export const BOT_NAMES = ['cautious', 'greedy', 'random'] as const;
export type BotName = (typeof BOT_NAMES)[number];

/** A command, a request to play the pending minigame with a scripted player, or a planned walk. */
export type BotChoice = GameCommand | { readonly play: PlayerName } | { readonly walk: readonly Facing[] };
export type Bot = (view: PerceivedRun, rng: Rng, content: ContentDB, memory: BotMemory) => BotChoice[];

const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };
const cultivate = (minigame: 'qi_gathering' | 'body_tempering' | 'meridian_circulation', purpose: 'train' | 'clear' | 'breakthrough' | 'still_heart'): GameCommand => ({
  type: 'commit_activity',
  params: { activity: 'cultivate', minigame, tier: 1, purpose },
});
const TRAIN = cultivate('qi_gathering', 'train');
const TEMPER = cultivate('body_tempering', 'train');
const BREAKTHROUGH = cultivate('meridian_circulation', 'breakthrough');
const CLEAR = cultivate('meridian_circulation', 'clear');
const STILL_HEART = cultivate('qi_gathering', 'still_heart');
const AUTO: GameCommand = { type: 'auto_resolve_minigame' };
const PRESS_ON: GameCommand = { type: 'expedition_choice', option: 0 };
const TURN_BACK: GameCommand = { type: 'expedition_choice', option: 1 };
const PHYSICIAN = 'npc.physician_su';
const treat = (setback: 'injury' | 'pill_toxicity' | 'meridian_damage'): GameCommand => ({
  type: 'commit_activity',
  params: { activity: 'treatment', physician: PHYSICIAN, setback },
});
const MARTIAL_FORMS = 'chore.martial_forms';
/** Moons whose cultivation bonus tempts the greedy bot into a Deep Draw (docs/03 §1.2). */
const BRIGHT_MOONS: ReadonlySet<string> = new Set(['waxing_gibbous', 'full', 'waning_gibbous']);
const GREED_CHANCE = 0.1;
/**
 * The net merit a bot banks before it stops working chores: the Assessment scores merit 1:1
 * beside steps, duels, layer and endorsements, and the 3rd seat sits near 1,300 (docs/03 §5.5).
 */
export const MERIT_TARGET = 700;

const chore = (content: ContentDB, first?: string): GameCommand[] =>
  [...content.chores.all]
    .sort((a, b) => Number(b.id === first) - Number(a.id === first))
    .map((c) => ({ type: 'commit_activity', params: { activity: 'sect_chore', chore: c.id } }));
const expedition = (content: ContentDB): GameCommand[] =>
  content.expeditions.all.map((x) => ({ type: 'commit_activity', params: { activity: 'expedition', expedition: x.id } }));

/** Study a carried manual copy whose manual the disciple has not learned yet. */
function study(v: PerceivedRun, content: ContentDB): GameCommand[] {
  return v.inventory.items.flatMap((i): GameCommand[] => {
    const def = content.items.find(i.def as never);
    if (!def || def.kind !== 'manual' || v.character.manuals[def.manual]) return [];
    return [{ type: 'commit_activity', params: { activity: 'study_scripture', manual: def.manual, copy: i.id } }];
  });
}

/** Refine any recipe whose herbs are at hand (each slot takes a stack of that herb). */
function refine(v: PerceivedRun, content: ContentDB): GameCommand[] {
  return content.recipes.all.flatMap((r): GameCommand[] => {
    if ((v.character.skills['alchemy'] ?? 0) < r.alchemyRequired) return [];
    const herbs = r.herbs.map((h) => v.inventory.items.find((i) => i.def === h.herb && i.qty >= h.qty)?.id);
    if (herbs.some((h) => h === undefined)) return [];
    return [{ type: 'commit_activity', params: { activity: 'refine_pill', recipe: r.id, herbs: herbs as never } }];
  });
}

const hpShare = (v: PerceivedRun): number => v.character.hp / Math.max(1, v.character.stats.max_hp);
const daytime = (v: PerceivedRun): boolean => v.calendar.timeSlot === 'morning' || v.calendar.timeSlot === 'afternoon';
const canBreakThrough = (v: PerceivedRun): boolean =>
  v.character.cultivation.atBottleneck && v.character.cultivation.layer < v.character.cultivation.maxLayer;
const blockedChannels = (v: PerceivedRun): number => Object.values(v.character.meridians).filter((m) => m === 'blocked').length;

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

function resolvePending(v: PerceivedRun, pressOn: boolean, playAlways: (minigame: string) => boolean): BotChoice[] | null {
  const p = v.pending;
  if (!p) return null;
  if (p.kind === 'minigame') return p.practiced && !playAlways(p.minigame) ? [AUTO] : [{ play: 'perfect' }];
  if (p.kind === 'expedition') return pressOn ? [PRESS_ON, TURN_BACK] : [TURN_BACK];
  return [{ type: 'abandon_run' }];
}

export const cautious: Bot = (v, rng, content, memory) => {
  const battle = fight(v, rng, reader, 0.35);
  if (battle) return battle;
  const talk = converse(v, rng, memory, 'cautious');
  if (talk) return talk;
  const a = v.character.afflictions;
  // Breakthroughs, clearings and the Assessment's final hold are always played in earnest.
  const pending = resolvePending(v, hpShare(v) >= 0.6 && a.injury === 0, (m) => m === 'meridian_circulation' || v.assessment !== null);
  if (pending) return pending;
  const day30 = assessmentTurn(v);
  if (day30) return day30;
  const go = visit(v, content, memory, 'cautious');
  if (go) return [...go, ...cautiousSlot(v, content)];
  return cautiousSlot(v, content);
};

function cautiousSlot(v: PerceivedRun, content: ContentDB): BotChoice[] {
  const a = v.character.afflictions;
  // Serious injuries need a physician; rest mends only light ones.
  if (a.injury >= 2) return [treat('injury'), REST];
  if (v.calendar.timeSlot === 'dawn' && a.heartDemon > 0) return [STILL_HEART, REST];
  if (a.injury === 1 || a.qiDeviation > 0 || hpShare(v) < 0.5) return [REST];
  if (canBreakThrough(v)) return hpShare(v) >= 0.9 ? [BREAKTHROUGH, REST] : [REST];
  if (blockedChannels(v) > 0) return [CLEAR, REST];
  if (v.calendar.timeSlot === 'afternoon' && v.calendar.day <= 6) {
    const reading = study(v, content);
    if (reading.length > 0) return [...reading, ...chore(content), TRAIN, REST];
  }
  if (daytime(v) && v.merit.net < MERIT_TARGET) {
    const first = v.calendar.timeSlot === 'morning' ? MARTIAL_FORMS : undefined;
    return [...chore(content, first), TRAIN, REST];
  }
  return [TRAIN, REST];
}

export const greedy: Bot = (v, rng, content, memory) => {
  const battle = fight(v, rng, reader, 0.15);
  if (battle) return battle;
  const talk = converse(v, rng, memory, 'greedy');
  if (talk) return talk;
  const a = v.character.afflictions;
  // Under a bright moon greed whispers: hold the breath past the crest (Deep Draw).
  if (v.pending?.kind === 'minigame' && v.pending.minigame === 'qi_gathering' && BRIGHT_MOONS.has(v.calendar.moon) && rng.chance(GREED_CHANCE))
    return [{ play: 'greedy' }];
  const pending = resolvePending(v, hpShare(v) >= 0.25 && a.injury < 2, () => false);
  if (pending) return pending;
  const day30 = assessmentTurn(v);
  if (day30) return day30;
  const go = visit(v, content, memory, 'greedy');
  if (go?.[0] && 'walk' in go[0]) return go;
  const deviationFatal = content.setbacks.find('qi_deviation')?.fatalAt ?? Number.POSITIVE_INFINITY;
  if (hpShare(v) < 0.3 || a.qiDeviation >= deviationFatal - 1) return [REST];
  const out: BotChoice[] = [];
  const pill = v.inventory.items.find((i) => i.def === 'item.pill_qi_gathering');
  if (pill && a.toxicity < 60) out.push({ type: 'use_item', item: pill.id });
  if (canBreakThrough(v)) out.push(BREAKTHROUGH);
  if (v.calendar.timeSlot === 'morning' && hpShare(v) >= 0.7 && a.injury < 2) out.push(...expedition(content));
  if (v.calendar.timeSlot === 'afternoon' && v.merit.net < MERIT_TARGET + 50) out.push(...chore(content));
  if (v.calendar.timeSlot === 'night' && !pill) out.push(...refine(v, content));
  out.push(TRAIN, REST);
  return [...(go ?? []), ...out];
};

export const random: Bot = (v, rng, content, memory) => {
  const talk = converse(v, rng, memory, 'random');
  if (talk && rng.chance(0.9)) return talk;
  const go = !v.pending && !v.battle && rng.chance(0.5) ? visit(v, content, memory, 'greedy') : null;
  if (go) return go;
  const battle = fight(v, rng, randomPolicy, 0);
  if (battle) return rng.chance(0.05) ? [{ type: 'battle', command: { kind: 'technique', technique: 'tech.nope' as never, targets: [] } }, ...battle] : battle;
  if (v.pending) {
    const options: BotChoice[] = [AUTO, PRESS_ON, TURN_BACK, { type: 'expedition_choice', option: rng.int(-1, 3) }, REST];
    if (v.pending.kind === 'minigame') options.push({ play: rng.pick(PLAYER_NAMES) });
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
    ...v.world.present.map((p): GameCommand => ({ type: 'talk', npc: p.npc as never })),
  ];
  const physician = rng.pick(['npc.physician_su', 'npc.elder_wen', 'npc.steward_pang'] as const);
  const setback = rng.pick(['injury', 'qi_deviation', 'heart_demon', 'pill_toxicity', 'meridian_damage'] as const);
  const activities: GameCommand[] = [
    REST,
    TRAIN,
    TEMPER,
    BREAKTHROUGH,
    CLEAR,
    STILL_HEART,
    { type: 'commit_activity', params: { activity: 'treatment', physician, setback } },
    ...study(v, content),
    ...refine(v, content),
    ...chore(content),
    ...expedition(content),
  ];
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
