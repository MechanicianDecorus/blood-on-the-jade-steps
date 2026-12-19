/**
 * The bots' social life (docs/08 M6 gate): walking to someone, talking, and
 * answering, through the perceived view only (visible choices, enabled flags,
 * shown odds). Each bot keeps a little memory per run (`BotMemory`), made by
 * the harness, so a conversation is not reopened in the same slot.
 *
 *   visit     cautious on even days' Afternoons, greedy on odd days' Nights
 *             (the Black Market's hours): the disciple walks to one of the folk
 *             whose routine puts them about (a rotation by day and slot), talks
 *             once, and then goes on with the slot's activity
 *   answer    cautious: no forgery, no betrayal, no check below even odds;
 *             asks for endorsements first. greedy: buys ledger lines, takes
 *             any check at 30%+. A conversation gets at most five answers
 *   random    any visible choice (disabled ones too), or walking away
 */
import type { ContentDB, Facing, GameCommand, NpcId, PerceivedRun, Rng, TimeSlot } from '../../src/core/index.ts';
import { pathToward } from './walk.ts';

export interface BotMemory {
  /** The slot of the last conversation opened (no second talk in one slot). */
  talkedSlot: number;
  /** Answers given in the open conversation. */
  answers: number;
}
export const newMemory = (): BotMemory => ({ talkedSlot: -1, answers: 0 });

export type Temper = 'cautious' | 'greedy';
const MAX_ANSWERS = 5;
/** Things a careful disciple never says. */
const CAUTIOUS_NEVER: ReadonlySet<string> = new Set(['arrange', 'join', 'extort', 'betray', 'sell', 'sell_note', 'sell_ren', 'buy_slip', 'wager', 'keep', 'taken']);
const GREEDY_NEVER: ReadonlySet<string> = new Set(['betray']);
const END: GameCommand = { type: 'end_dialogue' };

/** Answer the open conversation, or null when none is open. */
export function converse(v: PerceivedRun, rng: Rng, mem: BotMemory, temper: Temper | 'random'): GameCommand[] | null {
  const d = v.dialogue;
  if (!d) {
    mem.answers = 0;
    return null;
  }
  mem.talkedSlot = v.calendar.slot;
  if (mem.answers >= MAX_ANSWERS) return [END];
  mem.answers += 1;
  const say = (id: string): GameCommand => ({ type: 'choose', choice: id });
  if (temper === 'random') return [...rng.shuffle(d.choices.map((c) => say(c.id))), END];
  const never = temper === 'cautious' ? CAUTIOUS_NEVER : GREEDY_NEVER;
  const floor = temper === 'cautious' ? 0.5 : 0.3;
  const ok = d.choices.filter((c) => c.enabled && !never.has(c.id) && (c.check === null || (c.check.odds ?? 0.5) >= floor));
  const first = ok.filter((c) => c.id === 'endorse' || (temper === 'greedy' && c.id === 'arrange'));
  const onward = ok.filter((c) => !c.closes && !first.includes(c));
  const rest = ok.filter((c) => c.closes && !first.includes(c));
  return [...first, ...rng.shuffle(onward), ...rng.shuffle(rest)].map((c) => say(c.id)).concat(END);
}

/** Who the disciple means to visit this slot (null: not a visiting slot, or no one about). */
function target(v: PerceivedRun, content: ContentDB, temper: Temper): { npc: NpcId; zone: string; at: { x: number; y: number } } | null {
  const ts: TimeSlot = v.calendar.timeSlot;
  // Cautious calls on someone the afternoon of every even day; greedy goes out the night of every odd one.
  if (temper === 'cautious' ? ts !== 'afternoon' || v.calendar.day % 2 !== 0 : ts !== 'night' || v.calendar.day % 2 !== 1) return null;
  const about = content.npcs.all.filter((n) => {
    const e = n.schedule.base[ts];
    return e !== 'absent' && content.dialogues.find(n.dialogue) && !v.rivals.some((r) => r.id === n.id && r.expelled);
  });
  if (about.length === 0) return null;
  const pick = about[(v.calendar.day * 5 + v.calendar.slot * 3) % about.length]!;
  const here = v.world.present.find((p) => p.npc === pick.id);
  if (here) return { npc: pick.id, zone: v.world.location.zone, at: here.at };
  const e = pick.schedule.base[ts];
  return e === 'absent' ? null : { npc: pick.id, zone: e.zone, at: e.at };
}

/** Walk toward today's visit and talk on arrival; null when there is nothing (more) to do this slot. */
export function visit(v: PerceivedRun, content: ContentDB, mem: BotMemory, temper: Temper): (GameCommand | { readonly walk: readonly Facing[] })[] | null {
  if (mem.talkedSlot === v.calendar.slot || v.pending || v.battle || v.assessment) return null;
  const t = target(v, content, temper);
  if (!t) return null;
  const path = pathToward(content, v.world.location, t.zone as never, t.at, 2);
  if (path === null) return null;
  // The harness walks the whole path, one `step` command per tile.
  if (path.length > 0) return [{ walk: path }];
  // Arrived: talk once (if they are not here after all, the slot goes on without them).
  mem.talkedSlot = v.calendar.slot;
  return [{ type: 'talk', npc: t.npc }];
}

/** Day 30: advance through each phase once nothing else is waiting. */
export function assessmentTurn(v: PerceivedRun): GameCommand[] | null {
  if (!v.assessment || v.pending || v.battle || v.dialogue) return null;
  return [{ type: 'advance_assessment' }];
}
