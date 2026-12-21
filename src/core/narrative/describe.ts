/**
 * @module core/narrative/describe
 * Plain-language text for Conditions and Modifiers (docs/06 §3, §5): the reason
 * a disabled dialogue choice gives, a faction rank's perks, a trait's effect in
 * the creation flow. Text only, never truth: a condition names what is asked of
 * the disciple, not what the world hides.
 */
import type { Condition, ContentDB, Modifier, ModifierTarget } from '../schema/index.ts';
import { assertNever } from '../assert.ts';

const title = (s: string): string => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const words = (id: string): string => title(id.slice(id.indexOf('.') + 1));
const join = (parts: readonly string[], last: string): string =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} ${last} ${parts.at(-1)}`;

/** What a condition asks for, e.g. "Requires Stewardry standing 60". */
export function describeCondition(cond: Condition, content: ContentDB): string {
  const npc = (id: string): string => content.npcs.find(id as never)?.name ?? words(id);
  switch (cond.kind) {
    case 'all':
      return join(cond.of.map((c) => describeCondition(c, content)), 'and');
    case 'any':
      return join(cond.of.map((c) => describeCondition(c, content)), 'or');
    case 'not':
      return `not: ${describeCondition(cond.cond, content)}`;
    case 'flag':
      return `${words(cond.flag)}`;
    case 'day_between':
      return cond.min === cond.max ? `Day ${cond.min}` : `Days ${cond.min}–${cond.max}`;
    case 'time_slot':
      return join(cond.slots.map(title), 'or');
    case 'weather':
      return `${join(cond.weathers.map(title), 'or')} weather`;
    case 'moon':
      return `a ${join(cond.phases.map((p) => p.replace(/_/g, ' ')), 'or')} moon`;
    case 'in_zone':
      return `in ${content.zones.find(cond.zone)?.name ?? words(cond.zone)}`;
    case 'attribute_at_least':
      return `${title(cond.attribute)} ${cond.value}`;
    case 'skill_at_least':
      return `${title(cond.skill)} ${cond.value}`;
    case 'layer_at_least':
      return `Qi Condensation Layer ${cond.layer}`;
    case 'has_item':
      return `${(cond.qty ?? 1) > 1 ? `${cond.qty}× ` : ''}${content.items.find(cond.item)?.name ?? words(cond.item)}`;
    case 'origin':
      return `the ${content.origins.find(cond.origin)?.name ?? words(cond.origin)}`;
    case 'root_grade':
      return `a ${cond.grade.replace(/_/g, ' ')} root`;
    case 'trait':
      return content.traits.find(cond.trait)?.name ?? words(cond.trait);
    case 'fate':
      return `the ${content.fateTags.find(cond.tag)?.name ?? words(cond.tag)} fate`;
    case 'knows':
      return `knowing ${content.knowledge.find(cond.knowledge)?.name ?? words(cond.knowledge)}`;
    case 'clue_known':
      return `the clue ${content.clues.find(cond.clue)?.title ?? words(cond.clue)}`;
    case 'quest_stage':
      return `${content.quests.find(cond.quest)?.name ?? words(cond.quest)} at ${cond.stage.replace(/_/g, ' ')}`;
    case 'quest_status':
      return `${content.quests.find(cond.quest)?.name ?? words(cond.quest)} ${cond.status === 'unstarted' ? 'not begun' : cond.status}`;
    case 'standing_at_least':
      return `${content.factions.find(cond.faction)?.name ?? title(cond.faction)} standing ${cond.value}`;
    case 'attitude_at_least':
      return `${npc(cond.npc)}'s regard ${cond.value}`;
    case 'favor_at_least':
      return cond.value > 0 ? `${cond.value} favor owed by ${npc(cond.npc)}` : `no debt to ${npc(cond.npc)}`;
    case 'spirit_stones_at_least':
      return `${cond.amount} spirit stones`;
    case 'merit_at_least':
      return `${cond.amount} merit`;
    case 'affliction_at_least':
      return `${title(cond.setback)} ${cond.value}`;
    case 'rival_exposed':
      return `${npc(cond.rival)} exposed`;
    case 'rival_action':
      return `${npc(cond.rival)} busy with ${join(cond.actions.map(title), 'or')}`;
    case 'echo_carried':
      return `the echo ${content.echoes.find(cond.echo)?.name ?? words(cond.echo)}`;
    case 'pact':
      return cond.pact === 'none' ? `no pact with ${npc(cond.rival)}` : `a pact ${cond.pact} with ${npc(cond.rival)}`;
    default:
      return assertNever(cond, 'describeCondition');
  }
}

/** Why a disabled choice is disabled: "Requires …". */
export function requirementText(cond: Condition, content: ContentDB): string {
  return `Requires ${describeCondition(cond, content)}`;
}

function targetText(t: ModifierTarget, content: ContentDB): string {
  switch (t.kind) {
    case 'attribute':
      return title(t.attribute);
    case 'skill':
      return title(t.skill);
    case 'skill_check':
      return `${title(t.skill)} checks`;
    case 'intimidation':
      return 'intimidation';
    case 'derived':
      return title(t.stat);
    case 'scrutiny':
      return `${title(t.domain)} scrutiny`;
    case 'element_power':
      return `${title(t.element)} power`;
    case 'stance_power':
      return `${title(t.stance)} stance`;
    case 'counter_power':
      return `${title(t.stance)} counters`;
    case 'minigame':
      return `${title(t.minigame)} ${t.param.replace(/_/g, ' ')}`;
    case 'setback_gain':
      return `${title(t.setback)} gained`;
    case 'cultivation_gain':
      return 'cultivation';
    case 'merit_gain':
      return 'merit earned';
    case 'standing_gain':
      return `${content.factions.find(t.faction)?.name ?? title(t.faction)} standing gained`;
    case 'price':
      return t.market === 'hall' ? 'Hall prices' : 'Black Market prices';
    case 'flee':
      return 'chance to flee';
    default:
      return assertNever(t, 'targetText');
  }
}

/** "+10 Social checks", "×1.1 merit earned", optionally "(when …)". */
export function describeModifier(m: Modifier, content: ContentDB): string {
  const pct = Math.round((m.value - 1) * 100);
  const amount = m.op === 'add' ? `${m.value >= 0 ? '+' : '−'}${Math.abs(m.value)}` : `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%`;
  const when = m.when ? ` (${describeCondition(m.when, content)})` : '';
  return `${amount} ${targetText(m.target, content)}${when}`;
}
