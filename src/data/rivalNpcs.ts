/**
 * @module data/rivalNpcs
 * The six rivals as people in the world (docs/03 §6, docs/06 §6.1): where each
 * stands after what they did last slot. Schedules resolve after the rivals act
 * (endSlot), so a rival seen at the ring has just sparred, one at the cauldrons
 * has just refined, and one in the Black Market at night has been up to
 * something. Expeditions take them off the map; covert work hides them by day.
 *
 * `rivalSchedule` turns six spots into the base table plus `rival_action`
 * overrides for every slot (first match wins, docs/03 §6).
 */
import type { NpcDef, NpcId, RivalAction, ScheduleDef, ScheduleEntry, ScheduleOverride, TimeSlot } from '../core/schema/index.ts';
import { TIME_SLOTS } from '../core/schema/index.ts';
import { GARDEN_STALL } from './merchants.ts';

type Spot = ScheduleEntry | 'absent';

interface RivalSpots {
  /** Cultivating or resting (the Dormitories, mostly). */
  readonly cultivate: Spot;
  readonly chore: Spot;
  readonly alchemy: Spot;
  readonly spar: Spot;
  /** Sabotage, bribes and schemes: the Black Market at night, out of sight by day. */
  readonly covert: Spot;
  /** Where they sleep. */
  readonly night: Spot;
  /** Slots pinned regardless of the last action (Mo's afternoon stall). */
  readonly fixed?: Partial<Record<TimeSlot, Spot>>;
}

const DAY_GROUPS: readonly (readonly [readonly RivalAction[], keyof RivalSpots])[] = [
  [['spar'], 'spar'],
  [['chore'], 'chore'],
  [['alchemy'], 'alchemy'],
  [['cultivate', 'rest'], 'cultivate'],
];

export function rivalSchedule(rival: NpcId, s: RivalSpots): ScheduleDef {
  const pick = (k: keyof RivalSpots): Spot => s[k] as Spot;
  const overrides: ScheduleOverride[] = [];
  const when = (actions: readonly RivalAction[]) => ({ kind: 'rival_action' as const, rival, actions });
  for (const slot of TIME_SLOTS) {
    overrides.push({ when: when(['expedition']), slot, entry: 'absent' });
    if (s.fixed?.[slot] !== undefined) continue;
    overrides.push({ when: when(['sabotage', 'bribe', 'scheme']), slot, entry: slot === 'night' ? s.covert : 'absent' });
    if (slot === 'night') continue;
    for (const [actions, key] of DAY_GROUPS) overrides.push({ when: when(actions), slot, entry: pick(key) });
  }
  return {
    base: {
      dawn: s.fixed?.dawn ?? s.cultivate,
      morning: s.fixed?.morning ?? s.chore,
      afternoon: s.fixed?.afternoon ?? s.spar,
      night: s.fixed?.night ?? s.night,
    },
    overrides,
  };
}

const at = (zone: ScheduleEntry['zone'], x: number, y: number, doing: string, eavesdrop?: ScheduleEntry['eavesdrop']): ScheduleEntry =>
  eavesdrop ? { zone, at: { x, y }, doing, eavesdrop } : { zone, at: { x, y }, doing };

const listen = (difficulty: number, line: string, effects: NonNullable<ScheduleEntry['eavesdrop']>['effects'] = []) => ({
  check: { label: 'Listen in', skill: 'social_perception' as const, attribute: 'agility' as const, difficulty, revealOdds: true },
  lines: [line],
  effects,
});

const DORM = 'zone.bamboo_dormitories';
const RING = 'zone.martial_grounds';
const GARDEN = 'zone.herb_garden';
const MARKET = 'zone.black_market';

export const RIVAL_NPCS: readonly NpcDef[] = [
  {
    id: 'npc.lan_qiuye',
    name: 'Lan Qiuye',
    hanzi: '兰秋叶',
    title: 'Steward’s Niece, Main-Branch Lan',
    faction: 'stewardry',
    sprite: 'sprite.lan_qiuye',
    schedule: rivalSchedule('npc.lan_qiuye', {
      cultivate: at('zone.outer_courtyard', 15, 6, 'cultivating in the sun'),
      chore: at('zone.contribution_hall', 19, 3, 'copying ledgers', listen(50, '"Uncle says the audit is a formality. For family, it is."')),
      alchemy: at(GARDEN, 3, 9, 'refining a pill'),
      spar: at(RING, 12, 7, 'sparring'),
      covert: at(MARKET, 24, 9, 'talking quietly with a stranger'),
      night: 'absent',
    }),
    dialogue: 'dlg.lan_qiuye',
    personality: { greed: 60, honor: 30, ambition: 90, paranoia: 55 },
  },
  {
    id: 'npc.zhao_tiehan',
    name: 'Zhao Tiehan',
    hanzi: '赵铁汉',
    title: '“Iron Ox”',
    faction: 'martial_hall',
    sprite: 'sprite.zhao_tiehan',
    schedule: rivalSchedule('npc.zhao_tiehan', {
      cultivate: at(DORM, 12, 3, 'meditating, badly'),
      chore: at(RING, 23, 8, 'pounding the dummies'),
      alchemy: at(GARDEN, 5, 10, 'scowling at a cauldron'),
      spar: at(RING, 13, 9, 'sparring', listen(40, '"…oil on the third peg, and nobody ever looks at the third peg."')),
      covert: at(MARKET, 11, 14, 'counting coins at Feng’s corner'),
      night: at(DORM, 12, 3, 'snoring'),
    }),
    dialogue: 'dlg.zhao_tiehan',
    personality: { greed: 40, honor: 35, ambition: 70, paranoia: 30 },
  },
  {
    id: 'npc.mo_xianling',
    name: 'Mo Xianling',
    hanzi: '莫仙绫',
    title: 'Herb-Seller of the Garden',
    faction: 'pill_pavilion',
    sprite: 'sprite.mo_xianling',
    schedule: rivalSchedule('npc.mo_xianling', {
      cultivate: at(DORM, 11, 4, 'cultivating'),
      chore: at(GARDEN, 18, 4, 'weeding the beds'),
      alchemy: at(GARDEN, 6, 9, 'refining a pill', listen(45, '"Chalk soil from the quarry road. The beds drink anything you give them."')),
      spar: at(RING, 16, 7, 'sparring'),
      covert: at(MARKET, 18, 13, 'buying chalk by the sack'),
      night: at(DORM, 11, 4, 'asleep'),
      fixed: { afternoon: at(GARDEN, 16, 13, 'minding her stall') },
    }),
    dialogue: 'dlg.mo_xianling',
    personality: { greed: 70, honor: 40, ambition: 65, paranoia: 45 },
    merchant: GARDEN_STALL,
  },
  {
    id: 'npc.gu_shen',
    name: 'Gu Shen',
    hanzi: '顾深',
    title: 'Copyist of the Pavilion',
    faction: 'scripture_pavilion',
    sprite: 'sprite.gu_shen',
    schedule: rivalSchedule('npc.gu_shen', {
      cultivate: at(DORM, 10, 5, 'reading by a candle'),
      chore: at('zone.scripture_pavilion', 7, 7, 'copying sutras', listen(50, '"A verse is a door. Change one word and the door opens onto a wall."')),
      alchemy: at(GARDEN, 9, 9, 'measuring herbs'),
      spar: at(RING, 17, 10, 'sparring'),
      covert: at(MARKET, 6, 9, 'buying ink'),
      night: at(DORM, 10, 5, 'reading by a candle'),
    }),
    dialogue: 'dlg.gu_shen',
    personality: { greed: 35, honor: 45, ambition: 80, paranoia: 65 },
  },
  {
    id: 'npc.hua_yue',
    name: 'Hua Yue',
    hanzi: '花月',
    title: 'The Courtyard’s Darling',
    faction: null,
    sprite: 'sprite.hua_yue',
    schedule: rivalSchedule('npc.hua_yue', {
      cultivate: at(DORM, 12, 5, 'cultivating'),
      chore: at(
        'zone.outer_courtyard',
        8,
        12,
        'humming over her chores',
        listen(40, '"Mirror the moon, mirror the blade; strike as the water strikes back…" (a ballad, half-sung)', [
          { kind: 'clue', clue: 'clue.yue_ballad' },
        ]),
      ),
      alchemy: at(GARDEN, 10, 10, 'refining a pill'),
      spar: at(RING, 12, 10, 'sparring'),
      covert: at(MARKET, 26, 15, 'laughing with strangers'),
      night: at(DORM, 12, 5, 'whispering to someone'),
    }),
    dialogue: 'dlg.hua_yue',
    personality: { greed: 45, honor: 30, ambition: 75, paranoia: 40 },
  },
  {
    id: 'npc.ren_jiu',
    name: 'Ren Jiu',
    hanzi: '任九',
    title: '“Ninth Rat”',
    faction: 'gutter_lantern',
    sprite: 'sprite.ren_jiu',
    schedule: rivalSchedule('npc.ren_jiu', {
      cultivate: at(DORM, 9, 4, 'cultivating'),
      chore: at('zone.contribution_hall', 15, 6, 'sweeping the Hall'),
      alchemy: at(GARDEN, 7, 10, 'scrubbing cauldrons'),
      spar: at(RING, 16, 9, 'sparring'),
      covert: at(MARKET, 9, 12, 'trading favours'),
      night: at(DORM, 9, 4, 'awake, listening', listen(35, '"Nine rats in a sack, and only three get out. I mean to be one of the three."')),
    }),
    dialogue: 'dlg.ren_jiu',
    personality: { greed: 50, honor: 55, ambition: 60, paranoia: 75 },
  },
];
