/**
 * @module core/narrative/dialogue
 * The dialogue runner (docs/06 §4.4, §6; docs/07 §11). Talking is modal: while
 * `run.dialogue` is open only `choose`, `end_dialogue` and `abandon_run` are
 * accepted (run/reduce.ts).
 *
 *   open    the first `entries[]` whose condition holds is the start node
 *   enter   the node's `effects` run (author them idempotent: a node can be
 *           re-entered), then its passive `scrutiny` look, once per node per
 *           slot; the told line is kept as the node's `whisper`
 *   choose  hidden unless `showIf`; refused unless `enableIf`; a `check` rolls
 *           on the 'npc' stream and routes to `next` or `fail`. A choice with
 *           `next: null` closes the dialogue (`dialogue_closed` names it, so the
 *           UI may open the trade, appraisal or cure panel the choice led to)
 *
 * After every choice the quests are advanced (core/narrative/quests.ts). A
 * choice that starts a battle, consumes the slot or ends the run closes the
 * dialogue first: nothing else may be modal at the same time.
 */
import { evaluateCondition } from '../rules/conditions.ts';
import { emit, type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type {
  AppraisalVerdict,
  DialogueChoice,
  DialogueNode,
  DialogueTree,
  NpcId,
  RunSaveState,
  ScrutinyCheckDef,
} from '../schema/index.ts';
import { requirementText } from './describe.ts';
import { CLOSER_LOOK_BONUS, DOMAIN_STATS, SCRUTINY_XP, classify, knowledgeBonus, rollScrutiny, scrutinyBase, skillCheck } from '../scrutiny/check.ts';
import { advanceQuests } from './quests.ts';

/** The tree an NPC speaks, or why it cannot be opened. */
export function openDialogue(draft: RunSaveState, ctx: EffectContext, npc: NpcId): string | null {
  const def = ctx.content.npcs.get(npc);
  const tree = ctx.content.dialogues.find(def.dialogue);
  if (!tree) return `${def.name} has nothing to say`;
  const entry = tree.entries.find((e) => evaluateCondition(draft, e.when, ctx.content));
  if (!entry) return `${def.name} has nothing to say to you now`;
  draft.dialogue = { tree: tree.id, node: entry.node, whisper: null };
  enterNode(draft, ctx, tree, entry.node);
  return null;
}

export function currentNode(run: RunSaveState, tree: DialogueTree): DialogueNode | undefined {
  return run.dialogue ? tree.nodes[run.dialogue.node] : undefined;
}

export function choiceVisible(run: RunSaveState, ctx: Pick<EffectContext, 'content'>, c: DialogueChoice): boolean {
  return c.showIf === undefined || evaluateCondition(run, c.showIf, ctx.content);
}

export function choiceEnabled(run: RunSaveState, ctx: Pick<EffectContext, 'content'>, c: DialogueChoice): boolean {
  return c.enableIf === undefined || evaluateCondition(run, c.enableIf, ctx.content);
}

function enterNode(draft: RunSaveState, ctx: EffectContext, tree: DialogueTree, nodeId: string): void {
  const node = tree.nodes[nodeId];
  const open = draft.dialogue;
  if (!node || !open) {
    close(draft, ctx, null);
    return;
  }
  open.node = nodeId;
  open.whisper = null;
  emit(ctx, { type: 'dialogue', tree: tree.id, node: nodeId });
  if (node.effects && node.effects.length > 0) applyEffectsTo(draft, node.effects, ctx);
  if (node.scrutiny && draft.dialogue === open) passiveLook(draft, ctx, `dlg:${tree.id}:${nodeId}`, node.scrutiny);
  settle(draft, ctx, null);
}

const PERCEIVED: Readonly<Record<'revealed' | 'suspicion' | 'deceived', AppraisalVerdict>> = {
  revealed: 'flawed',
  suspicion: 'suspicious',
  deceived: 'genuine',
};

/** A node's passive look: one 'scrutiny' roll, once per node per slot (a later slot looks closer). */
function passiveLook(draft: RunSaveState, ctx: EffectContext, subject: string, check: ScrutinyCheckDef): void {
  const key = `scrutiny:${subject}`;
  const open = draft.dialogue;
  if (!open) return;
  const prior = draft.world.looked[subject];
  if (draft.world.slotKeys.includes(key)) {
    // Already weighed this slot: a revealed tell stays known, nothing new is learned.
    if (prior?.verdict === 'flawed') open.whisper = { perceived: 'flawed', text: check.reveal };
    return;
  }
  draft.world.slotKeys.push(key);
  if (prior?.verdict === 'flawed') {
    open.whisper = { perceived: 'flawed', text: check.reveal };
    return;
  }
  const closer = prior !== undefined && prior.slot < draft.calendar.slot ? CLOSER_LOOK_BONUS : 0;
  const value =
    scrutinyBase(draft, ctx.content, check.domain) +
    knowledgeBonus(draft, ctx.content, check.domain, check.flaw) +
    closer +
    rollScrutiny(draft);
  const outcome = classify(value, check.concealment);
  const perceived = PERCEIVED[outcome];
  const text = outcome === 'revealed' ? check.reveal : outcome === 'suspicion' ? check.suspicion : check.deceived;
  draft.world.looked[subject] = { slot: draft.calendar.slot, verdict: perceived };
  open.whisper = { perceived, text };
  emit(ctx, { type: 'scrutiny', by: 'self', subject, perceived, text });
  if (outcome === 'revealed') {
    draft.stats.scrutinyReveals += 1;
    applyEffectsTo(draft, [...check.onReveal, { kind: 'skill_xp', skill: DOMAIN_STATS[check.domain].skill, amount: SCRUTINY_XP }], ctx);
  } else if (outcome === 'suspicion') {
    if (check.onSuspicion.length > 0) applyEffectsTo(draft, check.onSuspicion, ctx);
  } else draft.stats.timesDeceived += 1;
}

/** `choose`: pick a visible, enabled choice of the current node. */
export function choose(draft: RunSaveState, ctx: EffectContext, choiceId: string): string | null {
  const open = draft.dialogue;
  if (!open) return 'no one is speaking with you';
  if (typeof choiceId !== 'string') return 'choose what?';
  const tree = ctx.content.dialogues.get(open.tree);
  const node = tree.nodes[open.node];
  const choice = node?.choices.find((c) => c.id === choiceId);
  if (!node || !choice || !choiceVisible(draft, ctx, choice)) return 'that is not something you can say';
  if (!choiceEnabled(draft, ctx, choice) && choice.enableIf) return `you cannot say that yet: ${requirementText(choice.enableIf, ctx.content)}`;

  let effects = choice.effects;
  let next = choice.next;
  if (choice.check) {
    const result = skillCheck(draft, ctx.content, choice.check);
    emit(ctx, { type: 'check', label: choice.check.label, passed: result.success });
    if (!result.success) {
      effects = choice.fail?.effects ?? [];
      next = choice.fail?.next ?? null;
    }
  }
  if (effects.length > 0) applyEffectsTo(draft, effects, ctx);
  if (draft.dialogue !== open) return null;
  if (next === null || interrupted(draft, ctx)) return close(draft, ctx, choiceId);
  enterNode(draft, ctx, tree, next);
  return null;
}

/** `end_dialogue`: walk away (always allowed). */
export function endDialogue(draft: RunSaveState, ctx: EffectContext): string | null {
  if (!draft.dialogue) return 'no one is speaking with you';
  close(draft, ctx, null);
  return null;
}

function interrupted(draft: RunSaveState, ctx: EffectContext): boolean {
  return draft.ended !== null || draft.battle !== null || draft.pending !== null || ctx.consumeSlot !== null;
}

/** After node effects: an interruption closes the dialogue; quests advance either way. */
function settle(draft: RunSaveState, ctx: EffectContext, choice: string | null): void {
  if (draft.dialogue && interrupted(draft, ctx)) close(draft, ctx, choice);
  else advanceQuests(draft, ctx);
}

function close(draft: RunSaveState, ctx: EffectContext, choice: string | null): null {
  if (draft.dialogue) {
    draft.dialogue = null;
    emit(ctx, { type: 'dialogue_closed', choice });
  }
  if (!draft.ended) advanceQuests(draft, ctx);
  return null;
}
