/**
 * @module core/rules/conditions
 * Pure predicates over run state (docs/07 §3). Every `Condition` variant is
 * handled; adding one without a case is a compile error (assertNever).
 * Empty `all: []` is true (vacuous), empty `any: []` is false.
 *
 * Attribute and skill checks read BASE values, never modified ones: modifiers
 * are gated by conditions, so reading modified values here would recurse.
 */
import { assertNever } from '../assert.ts';
import { moonPhaseOf } from '../calendar/time.ts';
import { afflictionValue } from '../character/afflictions.ts';
import { currentDay, currentTimeSlot, itemCount, netMerit, todayWeather } from '../run/selectors.ts';
import type { Condition, ContentDB, RunSaveState } from '../schema/index.ts';

export function evaluateCondition(run: RunSaveState, cond: Condition, content: ContentDB): boolean {
  const ch = run.character;
  switch (cond.kind) {
    case 'all':
      return cond.of.every((c) => evaluateCondition(run, c, content));
    case 'any':
      return cond.of.some((c) => evaluateCondition(run, c, content));
    case 'not':
      return !evaluateCondition(run, cond.cond, content);
    case 'flag':
      return run.world.flags.includes(cond.flag);
    case 'day_between': {
      const day = currentDay(run);
      return day >= cond.min && day <= cond.max;
    }
    case 'time_slot':
      return cond.slots.includes(currentTimeSlot(run));
    case 'weather':
      return cond.weathers.includes(todayWeather(run));
    case 'moon':
      return cond.phases.includes(moonPhaseOf(currentDay(run)));
    case 'in_zone':
      return run.world.location.zone === cond.zone;
    case 'attribute_at_least':
      return ch.attributes[cond.attribute] >= cond.value;
    case 'skill_at_least':
      return ch.skills[cond.skill] >= cond.value;
    case 'layer_at_least':
      return ch.cultivation.layer >= cond.layer;
    case 'has_item':
      return itemCount(run, cond.item) >= (cond.qty ?? 1);
    case 'origin':
      return ch.origin === cond.origin;
    case 'root_grade':
      return content.roots.find(ch.root.def)?.grade === cond.grade;
    case 'trait':
      return ch.traits.includes(cond.trait);
    case 'fate':
      return ch.fateTags.includes(cond.tag);
    case 'knows':
      return run.world.knowledge.includes(cond.knowledge);
    case 'clue_known':
      return run.world.clues.includes(cond.clue);
    case 'quest_stage':
      return run.world.quests[cond.quest] === cond.stage;
    case 'standing_at_least':
      return run.social.standing[cond.faction] >= cond.value;
    case 'attitude_at_least':
      return (run.social.attitude[cond.npc] ?? 0) >= cond.value;
    case 'favor_at_least':
      return (run.social.favors[cond.npc] ?? 0) >= cond.value;
    case 'spirit_stones_at_least':
      return run.inventory.spiritStones >= cond.amount;
    case 'merit_at_least':
      return netMerit(run.merit) >= cond.amount;
    case 'affliction_at_least':
      return afflictionValue(ch, cond.setback) >= cond.value;
    case 'rival_exposed':
      return run.rivals[cond.rival]?.exposed === true;
    case 'rival_action': {
      const lastAction = run.rivals[cond.rival]?.lastAction;
      return lastAction !== undefined && lastAction !== null && cond.actions.includes(lastAction);
    }
    case 'echo_carried':
      return run.carriedEchoes.includes(cond.echo);
    case 'quest_status': {
      const id = run.world.quests[cond.quest];
      const stage = id === undefined ? undefined : content.quests.find(cond.quest)?.stages.find((st) => st.id === id);
      const status = id === undefined ? 'unstarted' : (stage?.terminal ?? 'active');
      return status === cond.status;
    }
    case 'pact':
      return (run.rivals[cond.rival]?.pact ?? 'none') === cond.pact;
    default:
      return assertNever(cond, 'evaluateCondition');
  }
}
