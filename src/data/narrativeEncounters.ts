/**
 * @module data/narrativeEncounters
 * Fights the cRPG layer starts (docs/06 §6–§7): the six sanctioned duels of the
 * Day 30 bracket on the Jade Summit (non-lethal, no fleeing, no purse: the
 * bracket itself records the win), and the quest bouts that settle a
 * grievance the honest way, or the other way.
 */
import type { EncounterDef, EncounterId, EnemyId } from '../core/schema/index.ts';

const summitDuel = (id: EncounterId, enemy: EnemyId): EncounterDef => ({
  id,
  arena: 'arena.jade_summit',
  context: 'assessment',
  enemies: [{ enemy, slot: 0 }],
  allies: [],
  lethal: false,
  fleeable: false,
  rewards: [],
  defeatEffects: [],
});

export const NARRATIVE_ENCOUNTERS: readonly EncounterDef[] = [
  summitDuel('enc.summit_lan', 'enemy.rival_lan_qiuye'),
  summitDuel('enc.summit_zhao', 'enemy.rival_zhao_tiehan'),
  summitDuel('enc.summit_mo', 'enemy.rival_mo_xianling'),
  summitDuel('enc.summit_gu', 'enemy.rival_gu_shen'),
  summitDuel('enc.summit_hua', 'enemy.rival_hua_yue'),
  summitDuel('enc.summit_ren', 'enemy.rival_ren_jiu'),
  {
    id: 'enc.honor_bout_zhao',
    arena: 'arena.stone_ring',
    context: 'duel',
    enemies: [{ enemy: 'enemy.rival_zhao_tiehan', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [
      { kind: 'quest_stage', quest: 'quest.spiked_blade', stage: 'honest_bout' },
      { kind: 'standing', faction: 'martial_hall', delta: 10 },
    ],
    defeatEffects: [
      { kind: 'quest_stage', quest: 'quest.spiked_blade', stage: 'beaten' },
      { kind: 'setback', setback: 'injury', amount: 1, cause: 'an honest beating' },
    ],
  },
  {
    id: 'enc.grudge_bout_zhao',
    arena: 'arena.stone_ring',
    context: 'duel',
    enemies: [{ enemy: 'enemy.rival_zhao_tiehan', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [{ kind: 'quest_stage', quest: 'quest.the_thrown_duel', stage: 'blood_paid' }],
    defeatEffects: [
      { kind: 'quest_stage', quest: 'quest.the_thrown_duel', stage: 'grudge' },
      { kind: 'setback', setback: 'injury', amount: 1, cause: 'a cousin’s fists' },
    ],
  },
  {
    id: 'enc.scroll_hunter',
    arena: 'arena.back_alley',
    context: 'ambush',
    enemies: [{ enemy: 'enemy.alley_needle_assassin', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [{ kind: 'quest_stage', quest: 'quest.whose_scroll', stage: 'kept' }],
    defeatEffects: [
      { kind: 'quest_stage', quest: 'quest.whose_scroll', stage: 'taken' },
      { kind: 'take_item', item: 'item.manual_nameless_fragment', qty: 1 },
    ],
  },
];
