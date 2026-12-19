/**
 * @module core/narrative/quests
 * Quests as small state machines (docs/06 §6.2). A quest is in `world.quests`
 * once a `quest_stage` effect starts it (an eavesdrop, a look, a dialogue
 * choice, or for an origin quest, createRun itself).
 *
 *   advance   after every dialogue choice and at every slot end, each open
 *             quest takes the first `next[]` whose condition holds (repeating
 *             while stages keep moving); entering a stage fires its `onEnter`
 *   lock      a terminal stage closes the quest for good (rules/effects.ts
 *             ignores any later `quest_stage` on it)
 *   deadline  an open quest still unfinished after its `deadline` day resolves
 *             to its first `failure` stage at the next Dawn
 */
import { dayOf } from '../calendar/time.ts';
import { evaluateCondition } from '../rules/conditions.ts';
import type { EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { ContentDB, QuestDef, QuestId, QuestStageDef, QuestStatus, RunSaveState } from '../schema/index.ts';

/** Guard against a content loop of `next[]` conditions. */
const MAX_STEPS_PER_QUEST = 12;

export function stageOf(run: RunSaveState, quest: QuestDef): QuestStageDef | undefined {
  const id = run.world.quests[quest.id];
  return id === undefined ? undefined : quest.stages.find((s) => s.id === id);
}

export function questStatus(run: RunSaveState, content: ContentDB, id: QuestId): QuestStatus {
  const quest = content.quests.find(id);
  const stage = quest ? stageOf(run, quest) : undefined;
  if (!stage) return 'unstarted';
  return stage.terminal ?? 'active';
}

export function isOpen(run: RunSaveState, quest: QuestDef): boolean {
  const stage = stageOf(run, quest);
  return stage !== undefined && stage.terminal === undefined;
}

/** Follow `next[]` transitions of every open quest until nothing moves. */
export function advanceQuests(draft: RunSaveState, ctx: EffectContext): void {
  for (const quest of ctx.content.quests.all) {
    for (let i = 0; i < MAX_STEPS_PER_QUEST && !draft.ended; i++) {
      const stage = stageOf(draft, quest);
      if (!stage || stage.terminal !== undefined) break;
      const go = stage.next.find((n) => evaluateCondition(draft, n.when, ctx.content));
      if (!go || go.stage === stage.id) break;
      applyEffectsTo(draft, [{ kind: 'quest_stage', quest: quest.id, stage: go.stage }], ctx);
    }
  }
}

/** At Dawn: open quests past their deadline fail (docs/06 §6.2). */
export function resolveDeadlines(draft: RunSaveState, ctx: EffectContext): void {
  const day = dayOf(draft.calendar.slot);
  for (const quest of ctx.content.quests.all) {
    if (quest.deadline === undefined || day <= quest.deadline || !isOpen(draft, quest)) continue;
    const failure = quest.stages.find((s) => s.terminal === 'failure');
    if (failure) applyEffectsTo(draft, [{ kind: 'quest_stage', quest: quest.id, stage: failure.id }], ctx);
  }
}

/** createRun: an origin's own quests open at their first stage. */
export function startOriginQuests(draft: RunSaveState, ctx: EffectContext): void {
  const origin = ctx.content.origins.get(draft.character.origin);
  for (const id of origin.exclusiveQuests) {
    const first = ctx.content.quests.get(id).stages[0];
    if (first && draft.world.quests[id] === undefined)
      applyEffectsTo(draft, [{ kind: 'quest_stage', quest: id, stage: first.id }], ctx);
  }
}
