/**
 * Minigame test helpers: play the pending session of a run with a scripted
 * player (tools/lib/players.ts) and return the `resolve_minigame` command;
 * open one pending session of each kind and reseed it.
 */
import { reduce } from '../../src/core/run/reduce';
import { deriveState, Rng } from '../../src/core/rng/prng';
import type { GameCommand, ItemInstanceId, MinigameKind, RunSaveState } from '../../src/core/schema';
import { cloneJson } from '../../src/core/util/json';
import { makePlayer, playSession, type PlayedSession, type PlayerName } from '../../tools/lib/players';
import { content, newRun } from './run';

export type PlayableKind = Exclude<MinigameKind, 'inheritance_trial'>;
export const PLAYABLE_KINDS: readonly PlayableKind[] = ['qi_gathering', 'body_tempering', 'pill_refining', 'meridian_circulation', 'scripture_study'];

export function played(run: RunSaveState, player: PlayerName = 'perfect', seed = 'player'): PlayedSession {
  const out = playSession(run, content, makePlayer(player, Rng.fromSeed(seed)));
  if (!out) throw new Error('no playable minigame is pending');
  return out;
}

export function resolveWith(run: RunSaveState, player: PlayerName = 'perfect', seed = 'player'): GameCommand {
  const p = played(run, player, seed);
  return { type: 'resolve_minigame', inputs: p.inputs, endTick: p.endTick };
}

/** A frozen-free run with `kind` pending at tier 1 (meridian: a breakthrough at the Layer 3 bottleneck). */
export function pendingRun(kind: PlayableKind): RunSaveState {
  const base = cloneJson(newRun());
  base.character.skills.alchemy = 50;
  if (kind === 'meridian_circulation') {
    base.character.cultivation.layer = 3;
    base.character.cultivation.atBottleneck = true;
    base.character.cultivation.progress = 220;
  }
  const inv = (def: string): ItemInstanceId => {
    const found = base.inventory.items.find((i) => i.def === def);
    if (!found) throw new Error(`no ${def} in the starting inventory`);
    return found.id;
  };
  const params: Record<PlayableKind, GameCommand> = {
    qi_gathering: { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'train' } },
    body_tempering: { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'body_tempering', tier: 1, purpose: 'train' } },
    pill_refining: {
      type: 'commit_activity',
      params: { activity: 'refine_pill', recipe: 'recipe.qi_gathering_pill', herbs: [inv('item.herb_dewdrop_grass'), inv('item.herb_jade_lotus')] },
    },
    meridian_circulation: { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'breakthrough' } },
    scripture_study: {
      type: 'commit_activity',
      params: { activity: 'study_scripture', manual: 'manual.outer_sect_sword', copy: inv('item.manual_outer_sect_sword') },
    },
  };
  const r = reduce(base, params[kind], content);
  if (!r.run.pending) throw new Error(`${kind} did not start: ${JSON.stringify(r.events[0])}`);
  return r.run;
}

/** The same pending session under another seed. */
export function reseeded(run: RunSaveState, label: string): RunSaveState {
  const d = cloneJson(run);
  if (d.pending?.kind !== 'minigame') throw new Error('no minigame is pending');
  d.pending = { ...d.pending, seed: deriveState(label, 'minigame') };
  return d;
}
