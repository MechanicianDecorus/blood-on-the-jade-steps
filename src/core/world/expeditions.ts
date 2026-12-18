/**
 * @module core/world/expeditions
 * Expeditions (docs/03 §8.1). Nodes are drawn on 'world' at commit and their
 * KINDS are shown as a path; outcomes are not. `expedition_choice` 0 presses
 * on (a node's encounter starts a real battle, M3; a node's `check` is an
 * active skill check, docs/06 §4.4), 1 turns back. The slot ends when the path
 * ends, the disciple leaves, or a battle on the way is lost or fled.
 *
 * A rival's `hire_ambush` (docs/03 §5.3) turns the first node of the next
 * expedition into an ambush: the sabotage's encounter, fought in the alley.
 */
import { invariant } from '../assert.ts';
import { roll, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { consumeSabotage } from '../rivals/pendingSabotage.ts';
import { endSlot } from '../run/pipeline.ts';
import type { Effect, ExpeditionId, ExpeditionNodeKind, RunSaveState } from '../schema/index.ts';
import { skillCheck } from '../scrutiny/check.ts';

export function commitExpedition(draft: RunSaveState, ctx: EffectContext, id: ExpeditionId): string | null {
  const def = ctx.content.expeditions.find(id);
  if (!def) return 'unknown expedition';
  if (def.table.length === 0) return `${def.name} has no path`;
  if (draft.character.cultivation.layer < def.minLayer) return `${def.name} needs Layer ${def.minLayer}`;
  const nodes: ExpeditionNodeKind[] = roll(draft, 'world', (rng) => {
    const weights = def.table.map((n) => n.weight);
    return Array.from({ length: rng.range(def.nodes) }, () => def.table[rng.weightedIndex(weights)]?.kind ?? 'herbs');
  });
  const encounter = ctx.content.sabotage.hire_ambush.encounter;
  const hired = encounter !== undefined && consumeSabotage(draft, 'hire_ambush') !== null;
  if (hired) nodes[0] = 'ambush';
  draft.pending = { kind: 'expedition', expedition: id, nodes, cursor: 0, ambush: hired ? encounter : null };
  return null;
}

export function expeditionChoice(draft: RunSaveState, ctx: EffectContext, option: number): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'expedition') return 'no expedition in progress';
  if (option === 1) {
    draft.pending = null;
    endSlot(draft, ctx, 'expedition');
    return null;
  }
  if (option !== 0) return 'choose 0 to press on or 1 to turn back';
  const def = ctx.content.expeditions.get(p.expedition);
  const cursor = p.cursor + 1;
  draft.pending = { ...p, cursor };

  const effects: Effect[] = [];
  if (p.cursor === 0 && p.ambush !== null) effects.push({ kind: 'start_battle', encounter: p.ambush });
  else {
    const kind = p.nodes[p.cursor];
    const node = def.table.find((n) => n.kind === kind);
    invariant(node, `${p.expedition}: no node of kind ${String(kind)}`);
    if (node.encounter) effects.push({ kind: 'start_battle', encounter: node.encounter });
    if (node.check) effects.push(...(skillCheck(draft, ctx.content, node.check).success ? node.effects : (node.failEffects ?? [])));
    else effects.push(...node.effects);
  }
  applyEffectsTo(draft, effects, ctx);

  // A battle on this node resumes or ends the expedition when it ends (core/run/battle.ts).
  if (draft.ended || draft.battle) return null;
  if (cursor >= p.nodes.length) {
    draft.pending = null;
    endSlot(draft, ctx, 'expedition');
  }
  return null;
}
