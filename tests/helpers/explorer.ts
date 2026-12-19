/**
 * A test-only "sect explorer" (docs/08 M5 gate: the Perception Firewall
 * property). It plays the free actions of the Living Sect at random: buying,
 * selling, looks at wares, things, sites, traces and rivals' weapons,
 * appraisals, eavesdrops and accusations, and (M6) conversations: it talks to
 * whoever is near and answers at random until the talk closes (a choice that
 * opens a fight or a session ends the exploration). It ends each slot with a rest, a
 * stakeout or a chore. It walks by `devTeleport`, so every reachable person and
 * place gets visited within a few slots.
 *
 * The explorer's own choices use a test-local Rng; the run's streams are
 * touched only by the reducer.
 */
import { Rng } from '../../src/core/rng/prng';
import { devTeleport } from '../../src/core/run/devTools';
import { choiceEnabled, choiceVisible } from '../../src/core/narrative/dialogue';
import { reduce } from '../../src/core/run/reduce';
import type { DomainEvent, GameCommand, NpcId, RunSaveState, TilePos, ZoneId } from '../../src/core/schema';
import { cloneJson } from '../../src/core/util/json';
import { findInteractable } from '../../src/core/world/zones';
import { content } from './run';

export const FREE_ACTIONS = ['buy', 'sell', 'look_stock', 'look_item', 'appraise', 'look_site', 'look_trace', 'eavesdrop', 'look_weapon', 'accuse', 'talk'] as const;
/** Most answers a conversation gets before the explorer walks away. */
const MAX_ANSWERS = 6;
export type FreeAction = (typeof FREE_ACTIONS)[number];

const SITES = [...new Set(Object.values(content.sabotage).map((s) => s.site))];
const QUIET_CHORES = content.chores.all.filter((c) => !c.minigame);
const REST: GameCommand = { type: 'commit_activity', params: { activity: 'rest' } };

export interface Step {
  readonly action: FreeAction | 'answer' | 'rest' | 'stakeout' | 'chore';
  readonly cmd: GameCommand;
  readonly before: RunSaveState;
  readonly run: RunSaveState;
  readonly events: readonly DomainEvent[];
  readonly denied: boolean;
}

function pick<T>(rng: Rng, xs: readonly T[]): T | undefined {
  return xs.length === 0 ? undefined : xs[rng.int(0, xs.length - 1)];
}

/** Stand on a walkable tile within `reach` of `at` (never on it). */
function near(run: RunSaveState, zone: ZoneId, at: TilePos, reach: number, rng: Rng): RunSaveState | null {
  const offsets: TilePos[] = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (dx || dy) offsets.push({ x: dx, y: dy });
  const start = rng.int(0, offsets.length - 1);
  for (let i = 0; i < offsets.length; i++) {
    const o = offsets[(start + i) % offsets.length]!;
    const p = devTeleport(run, zone, { x: at.x + o.x, y: at.y + o.y }, content);
    if (p.ok) return p.run;
  }
  return null;
}

function nearNpc(run: RunSaveState, npc: NpcId, reach: number, rng: Rng): RunSaveState | null {
  const p = run.world.present.find((x) => x.npc === npc);
  return p ? near(run, p.zone, p.at, reach, rng) : null;
}

function present(run: RunSaveState, has: (npc: NpcId) => boolean): NpcId[] {
  return run.world.present.map((p) => p.npc).filter(has);
}

const isMerchant = (id: NpcId): boolean => !!content.npcs.find(id)?.merchant;
const isAppraiser = (id: NpcId): boolean => !!content.npcs.find(id)?.appraiser;
const isJudge = (id: NpcId): boolean => !!content.npcs.find(id)?.judge;

/** The explorer may read the truth: it aims looks at flawed things more often, to test the hard cases. */
function flawedFirst(items: RunSaveState['inventory']['items'], rng: Rng): RunSaveState['inventory']['items'] {
  const flawed = items.filter((i) => i.flaws.length > 0);
  return flawed.length > 0 && rng.chance(0.6) ? flawed : items;
}

/** Arrange a free action: where to stand and what to send (null: nothing to do). */
function plan(run: RunSaveState, action: FreeAction, rng: Rng): [RunSaveState, GameCommand] | null {
  const items = run.inventory.items;
  switch (action) {
    case 'buy':
    case 'sell':
    case 'look_stock': {
      const npc = pick(rng, present(run, isMerchant));
      const at = npc && nearNpc(run, npc, 1, rng);
      if (!npc || !at) return null;
      if (action === 'sell') {
        const item = pick(rng, items.filter((i) => !i.bound));
        return item ? [at, { type: 'sell', merchant: npc, item: item.id }] : null;
      }
      const stock = run.world.merchants[npc]?.stock ?? [];
      if (stock.length === 0) return null;
      const index = rng.int(0, stock.length - 1);
      // Keep the purse full enough to shop: the property is about what is SEEN.
      const funded = cloneJson(at);
      funded.inventory.spiritStones = Math.max(funded.inventory.spiritStones, 80);
      if (action === 'buy') return [funded, { type: 'buy', merchant: npc, index }];
      return [funded, { type: 'scrutinize', target: { kind: 'stock', merchant: npc, index } }];
    }
    case 'look_item': {
      const item = pick(rng, flawedFirst(items, rng));
      return item ? [run, { type: 'scrutinize', target: { kind: 'item', item: item.id } }] : null;
    }
    case 'appraise': {
      const npc = pick(rng, present(run, isAppraiser));
      const item = pick(rng, flawedFirst(items, rng));
      const at = npc && nearNpc(run, npc, 1, rng);
      if (!npc || !item || !at) return null;
      const funded = cloneJson(at);
      funded.inventory.spiritStones = Math.max(funded.inventory.spiritStones, 80);
      // Pill Master Ouyang takes only a favor (docs/06 §4.3): keep one owed, as the purse is kept full.
      const fee = content.npcs.find(npc)?.appraiser;
      const favorOnly = fee !== undefined && fee.feeSpiritStones <= 0;
      if (favorOnly) funded.social.favors[npc] = Math.max(funded.social.favors[npc] ?? 0, fee.feeFavor);
      const payWith = favorOnly || rng.chance(0.15) ? 'favor' : 'spirit_stones';
      return [funded, { type: 'request_appraisal', appraiser: npc, item: item.id, payWith }];
    }
    case 'look_site':
    case 'look_trace': {
      const traces = run.world.traces.filter((t) => !t.discovered && (action === 'look_site' || t.suspected));
      // Mostly where something was left: looks at empty sites are cheap and say little.
      const site = action === 'look_trace' || (traces.length > 0 && rng.chance(0.7)) ? pick(rng, traces)?.site : pick(rng, SITES);
      const found = site ? findInteractable(content, site) : null;
      const at = found && near(run, found.zone.id, found.obj.at, 1, rng);
      if (!site || !at) return null;
      if (action === 'look_site') return [at, { type: 'scrutinize', target: { kind: 'interactable', target: site } }];
      const trace = traces.find((t) => t.site === site)!;
      return [at, { type: 'scrutinize', target: { kind: 'trace', trace: trace.id } }];
    }
    case 'eavesdrop': {
      const p = pick(rng, run.world.present.filter((x) => x.eavesdrop));
      const at = p && near(run, p.zone, p.at, 2, rng);
      return p && at ? [at, { type: 'eavesdrop', npc: p.npc }] : null;
    }
    case 'look_weapon': {
      const npc = pick(rng, present(run, (id) => id in run.rivals));
      const at = npc && nearNpc(run, npc, 1, rng);
      return npc && at ? [at, { type: 'scrutinize', target: { kind: 'opponent_weapon', opponent: npc } }] : null;
    }
    case 'talk': {
      const p = pick(rng, run.world.present.filter((x) => content.dialogues.find(content.npcs.get(x.npc).dialogue)));
      const at = p && near(run, p.zone, p.at, 1, rng);
      if (!p || !at) return null;
      // Purse and debts eased, so paid lines and favor talk get exercised too.
      const funded = cloneJson(at);
      funded.inventory.spiritStones = Math.max(funded.inventory.spiritStones, 60);
      return [funded, { type: 'talk', npc: p.npc }];
    }
    case 'accuse': {
      const t = pick(rng, run.world.traces.filter((x) => (x.discovered || x.suspected) && !x.spent));
      const judge = pick(rng, present(run, isJudge));
      const at = judge && nearNpc(run, judge, 1, rng);
      if (!t || !judge || !at) return null;
      const rival = rng.chance(0.75) ? t.actor : (pick(rng, Object.keys(run.rivals) as NpcId[]) ?? t.actor);
      return [at, { type: 'accuse', judge, rival, evidence: t.id }];
    }
  }
}

function apply(before: RunSaveState, action: Step['action'], cmd: GameCommand): Step {
  const r = reduce(before, cmd, content);
  const denied = r.events.some((e) => e.type === 'denied');
  return { action, cmd, before, run: denied ? before : r.run, events: r.events, denied };
}

function endSlot(run: RunSaveState, rng: Rng): Step {
  const roll = rng.float();
  if (roll < 0.2) {
    const site = pick(rng, SITES)!;
    const step = apply(run, 'stakeout', { type: 'commit_activity', params: { activity: 'stakeout', target: site } });
    if (!step.denied) return step;
  } else if (roll < 0.3) {
    const chore = pick(rng, QUIET_CHORES)!;
    const at = devTeleport(run, chore.zone, null, content);
    const step = apply(at.ok ? at.run : run, 'chore', { type: 'commit_activity', params: { activity: 'sect_chore', chore: chore.id } });
    if (!step.denied) return step;
  }
  return apply(run, 'rest', REST);
}

/** Answer an open conversation at random (visible, enabled choices; else walk away). */
function converse(start: RunSaveState, rng: Rng, observe: (step: Step) => void): RunSaveState {
  let run = start;
  for (let i = 0; i < MAX_ANSWERS && run.dialogue && !run.battle && !run.pending && !run.ended; i++) {
    const tree = content.dialogues.get(run.dialogue.tree);
    const choices = (tree.nodes[run.dialogue.node]?.choices ?? []).filter(
      (c) => choiceVisible(run, { content }, c) && choiceEnabled(run, { content }, c),
    );
    const c = pick(rng, choices);
    const step = apply(run, 'answer', c ? { type: 'choose', choice: c.id } : { type: 'end_dialogue' });
    observe(step);
    run = step.run;
  }
  if (run.dialogue) {
    const step = apply(run, 'answer', { type: 'end_dialogue' });
    observe(step);
    run = step.run;
  }
  return run;
}

/**
 * Explore `slots` slots of a fresh run of `seed`, calling `observe` after
 * every command (applied or denied). Stops early if a battle or session opens.
 */
export function explore(start: RunSaveState, slots: number, observe: (step: Step) => void, freePerSlot = 4): RunSaveState {
  const rng = Rng.fromSeed(`explorer:${start.seed}`);
  let run = start;
  for (let s = 0; s < slots && !run.ended && !run.pending && !run.battle; s++) {
    for (let k = 0; k < freePerSlot; k++) {
      const action = FREE_ACTIONS[rng.int(0, FREE_ACTIONS.length - 1)]!;
      const planned = plan(run, action, rng);
      if (!planned) continue;
      const step = apply(planned[0], action, planned[1]);
      observe(step);
      run = step.run;
      if (run.dialogue) run = converse(run, rng, observe);
      if (run.ended || run.pending || run.battle) return run;
    }
    const step = endSlot(run, rng);
    observe(step);
    run = step.run;
  }
  return run;
}
