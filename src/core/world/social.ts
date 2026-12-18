/**
 * @module core/world/social
 * Free social actions with scheduled NPCs (docs/03 §6):
 *
 *   talk       within TALK_REACH: opens the NPC's dialogue at its first entry
 *              whose condition holds (`dialogue` event). Choices are M6.
 *   eavesdrop  within EAVESDROP_REACH of an entry with an EavesdropDef, once
 *              per NPC per slot (docs/03 §6.1): an active check on 'npc'.
 *              Success shows the lines, applies the effects, and lets the
 *              disciple catch gossip traces (`via: 'eavesdrop'`) in this
 *              zone. Failure gives fragments; a critical failure (roll ≤ −8)
 *              is noticed: attitude −5.
 */
import { evaluateCondition } from '../rules/conditions.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { searchTraces, traceVia } from '../rivals/traces.ts';
import type { NpcId, RunSaveState } from '../schema/index.ts';
import { skillCheck } from '../scrutiny/check.ts';
import { EAVESDROP_REACH, TALK_REACH, nearNpc } from './presence.ts';
import { entryOf } from './schedules.ts';

export const NOTICED_ATTITUDE = -5;

/** A failed eavesdrop catches only the first words of each line. */
export function fragment(line: string): string {
  const words = line.split(' ');
  return `${words.slice(0, Math.max(2, Math.ceil(words.length / 3))).join(' ')}…`;
}

export function talk(draft: RunSaveState, ctx: EffectContext, npc: NpcId): string | null {
  const near = nearNpc(draft, ctx.content, npc, TALK_REACH);
  if (typeof near === 'string') return near;
  const def = ctx.content.npcs.get(npc);
  const tree = ctx.content.dialogues.find(def.dialogue);
  if (!tree) return `${def.name} has nothing to say`;
  const entry = tree.entries.find((e) => evaluateCondition(draft, e.when, ctx.content));
  if (!entry) return `${def.name} has nothing to say to you now`;
  emit(ctx, { type: 'dialogue', tree: tree.id, node: entry.node });
  return null;
}

export function eavesdrop(draft: RunSaveState, ctx: EffectContext, npc: NpcId): string | null {
  const near = nearNpc(draft, ctx.content, npc, EAVESDROP_REACH);
  if (typeof near === 'string') return near;
  const def = ctx.content.npcs.get(npc);
  const listen = near.eavesdrop ? entryOf(draft, ctx.content, near)?.eavesdrop : undefined;
  if (!listen) return `${def.name} is saying nothing worth hearing`;
  const key = `eavesdrop:${npc}`;
  if (draft.world.slotKeys.includes(key)) return `you have already listened to ${def.name} this slot`;
  draft.world.slotKeys.push(key);

  const result = skillCheck(draft, ctx.content, listen.check);
  const lines = result.success ? [...listen.lines] : listen.lines.map(fragment);
  emit(ctx, { type: 'eavesdropped', npc, heard: result.success, noticed: result.critical, lines });
  if (result.success) {
    if (listen.effects.length > 0) applyEffectsTo(draft, listen.effects, ctx);
    const gossip = draft.world.traces.filter(
      (t) => t.zone === near.zone && traceVia(ctx.content, t) === 'eavesdrop' && t.slot <= draft.calendar.slot,
    );
    const { found, suspected } = searchTraces(draft, ctx, gossip, 0);
    const told = [...found.map((t) => t.check.reveal), ...suspected.map((t) => t.check.suspicion)];
    if (told.length > 0)
      emit(ctx, { type: 'scrutiny', by: 'self', subject: npc, perceived: found.length > 0 ? 'flawed' : 'suspicious', text: told.join(' ') });
  }
  if (result.critical) applyEffectsTo(draft, [{ kind: 'attitude', npc, delta: NOTICED_ATTITUDE }], ctx);
  return null;
}
