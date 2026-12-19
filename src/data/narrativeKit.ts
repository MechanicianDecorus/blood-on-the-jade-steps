/**
 * @module data/narrativeKit
 * Small builders for authoring dialogue and quest content (docs/06 §6, docs/07
 * §11). Pure data helpers: they only shorten the literal Conditions, Effects and
 * SkillCheckDefs the registries are made of.
 */
import type {
  Attribute,
  Condition,
  DialogueChoice,
  DialogueNode,
  Effect,
  NpcId,
  QuestId,
  QuestStatus,
  ScrutinyCheckDef,
  Skill,
  SkillCheckDef,
} from '../core/schema/index.ts';

export const ALWAYS: Condition = { kind: 'all', of: [] };
export const all = (...of: Condition[]): Condition => ({ kind: 'all', of });
export const any = (...of: Condition[]): Condition => ({ kind: 'any', of });
export const not = (cond: Condition): Condition => ({ kind: 'not', cond });

/** The quest stands at one of `stages`. */
export function at(quest: QuestId, ...stages: string[]): Condition {
  const conds = stages.map((stage): Condition => ({ kind: 'quest_stage', quest, stage }));
  return conds.length === 1 && conds[0] ? conds[0] : any(...conds);
}
export const status = (quest: QuestId, s: QuestStatus): Condition => ({ kind: 'quest_status', quest, status: s });
export const unstarted = (quest: QuestId): Condition => status(quest, 'unstarted');
export const stones = (amount: number): Condition => ({ kind: 'spirit_stones_at_least', amount });
export const standing = (faction: Extract<Condition, { kind: 'standing_at_least' }>['faction'], value: number): Condition => ({
  kind: 'standing_at_least',
  faction,
  value,
});
export const flag = (f: `flag.${string}`): Condition => ({ kind: 'flag', flag: f });
export const day = (min: number, max = 30): Condition => ({ kind: 'day_between', min, max });

export const goTo = (quest: QuestId, stage: string): Effect => ({ kind: 'quest_stage', quest, stage });
export const pay = (n: number): Effect => ({ kind: 'spirit_stones', delta: -n });
export const attitude = (npc: NpcId, delta: number): Effect => ({ kind: 'attitude', npc, delta });

export function check(label: string, skill: Skill | undefined, attribute: Attribute, difficulty: number, extra: Partial<SkillCheckDef> = {}): SkillCheckDef {
  return skill ? { label, skill, attribute, difficulty, revealOdds: true, ...extra } : { label, attribute, difficulty, revealOdds: true, ...extra };
}

export function tell(
  domain: ScrutinyCheckDef['domain'],
  concealment: number,
  reveal: string,
  suspicion: string,
  deceived: string,
  onReveal: readonly Effect[] = [],
  onSuspicion: readonly Effect[] = [],
): ScrutinyCheckDef {
  return { domain, concealment, reveal, suspicion, deceived, onReveal, onSuspicion };
}

/** A node: `speaker` says `text`; choices follow. */
export function node(id: string, speaker: DialogueNode['speaker'], text: string, choices: readonly DialogueChoice[], extra: Partial<DialogueNode> = {}): DialogueNode {
  return { id, speaker, text, choices, ...extra };
}

/** A choice that closes the conversation (or moves to `next`). */
export function say(id: string, text: string, effects: readonly Effect[] = [], next: string | null = null, extra: Partial<DialogueChoice> = {}): DialogueChoice {
  return { id, text, effects, next, ...extra };
}

export const LEAVE = say('leave', 'Take your leave.');
