/**
 * @module data/npcs
 * The nine sect NPCs (docs/03 §6): who stands where in each slot, what they
 * sell or appraise, who hears accusations, and what an eavesdropper within
 * three tiles may overhear (docs/03 §6.1). The six rivals' NpcDefs live in
 * data/rivalNpcs.ts; their simulation profiles in data/rivals.ts.
 *
 * Appraisers (docs/06 §4.3): Kuang (martial), Ouyang (alchemical, favors
 * only), Wen (scriptural, favors only), Lame Feng (social) and Auntie Rong
 * (alchemical, talismanic). Only Rong (honesty 40) can be bought by a rival.
 * Judges (docs/03 §5.4): Steward Pang, Elder Wen and, from Day 28, Examiner Yan.
 */
import type { EavesdropDef, NpcDef, ScheduleEntry } from '../core/schema/index.ts';
import { BLACK_MARKET, HALL_MARKET, PAVILION_COUNTER } from './merchants.ts';

const listen = (difficulty: number, lines: EavesdropDef['lines'], effects: EavesdropDef['effects'] = []): EavesdropDef => ({
  check: { label: 'Listen in', skill: 'social_perception', attribute: 'agility', difficulty, revealOdds: true },
  lines,
  effects,
});

const at = (zone: ScheduleEntry['zone'], x: number, y: number, doing: string, eavesdrop?: EavesdropDef): ScheduleEntry =>
  eavesdrop ? { zone, at: { x, y }, doing, eavesdrop } : { zone, at: { x, y }, doing };

export const SECT_NPCS: readonly NpcDef[] = [
  {
    id: 'npc.steward_pang',
    name: 'Steward Pang Fu',
    hanzi: '庞福',
    title: 'Outer Steward of the Contribution Hall',
    faction: 'stewardry',
    sprite: 'sprite.steward_pang',
    schedule: {
      base: {
        dawn: at('zone.outer_courtyard', 11, 6, 'posting the day’s chores'),
        morning: at('zone.contribution_hall', 9, 4, 'tallying merit'),
        afternoon: at('zone.contribution_hall', 9, 4, 'assigning chores'),
        night: at(
          'zone.black_market',
          21,
          4,
          'drinking alone',
          {
            check: { label: 'Listen in', skill: 'subterfuge', attribute: 'agility', difficulty: 45, revealOdds: true },
            lines: ['"…the Lan girl pays in silver. Silver doesn’t show up in a ledger, does it?"'],
            effects: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'rumor' }],
          },
        ),
      },
      overrides: [{ when: { kind: 'day_between', min: 29, max: 30 }, slot: 'night', entry: 'absent' }],
    },
    dialogue: 'dlg.steward_pang',
    personality: { greed: 80, honor: 25, ambition: 55, paranoia: 60 },
    merchant: HALL_MARKET,
    judge: true,
  },
  {
    id: 'npc.instructor_kuang',
    name: 'Instructor Kuang Lie',
    hanzi: '匡烈',
    title: 'Drill Instructor of the Martial Grounds',
    faction: 'martial_hall',
    sprite: 'sprite.instructor_kuang',
    schedule: {
      base: {
        dawn: at('zone.martial_grounds', 6, 8, 'leading the dawn drills'),
        morning: at('zone.martial_grounds', 6, 8, 'refereeing bouts'),
        afternoon: at(
          'zone.martial_grounds',
          6,
          8,
          'correcting stances',
          listen(40, ['"Somebody has been at my racks again. Third peg. If I catch the hand, I break the hand."']),
        ),
        night: 'absent',
      },
      overrides: [],
    },
    dialogue: 'dlg.instructor_kuang',
    personality: { greed: 20, honor: 75, ambition: 30, paranoia: 40 },
    appraiser: { domains: ['martial'], skill: 70, feeSpiritStones: 10, feeFavor: 0, honesty: 75, table: 'obj.mg_referee_stand' },
  },
  {
    id: 'npc.pill_master_ouyang',
    name: 'Pill Master Ouyang Qin',
    hanzi: '欧阳琴',
    title: 'Master of the Alchemy Shed',
    faction: 'pill_pavilion',
    sprite: 'sprite.pill_master_ouyang',
    schedule: {
      base: {
        dawn: at(
          'zone.herb_garden',
          6,
          3,
          'stoking the furnace',
          listen(45, ['"A good pill is dull. When it shines like a mirror, someone has put mercury in it to sell it twice."'], [
            { kind: 'learn_knowledge', knowledge: 'know.cinnabar_sheen' },
          ]),
        ),
        morning: at('zone.herb_garden', 6, 3, 'weighing cinnabar'),
        afternoon: at('zone.herb_garden', 6, 3, 'judging pills'),
        night: 'absent',
      },
      overrides: [],
    },
    dialogue: 'dlg.pill_master_ouyang',
    personality: { greed: 30, honor: 80, ambition: 40, paranoia: 35 },
    // docs/06 §4.3: one favor, no stones. Favors come from her own work (dialogue: grind cinnabar) and Bitter Harvest.
    appraiser: { domains: ['alchemical'], skill: 80, feeSpiritStones: 0, feeFavor: 1, honesty: 85, table: 'obj.hg_ouyang_table' },
    merchant: PAVILION_COUNTER,
  },
  {
    id: 'npc.physician_su',
    name: 'Physician Su Wan',
    hanzi: '苏婉',
    title: 'Physician of the Outer Infirmary',
    faction: 'pill_pavilion',
    sprite: 'sprite.physician_su',
    schedule: {
      base: {
        dawn: at('zone.outer_courtyard', 24, 6, 'boiling bandages'),
        morning: at('zone.outer_courtyard', 24, 6, 'treating the injured'),
        afternoon: at(
          'zone.outer_courtyard',
          24,
          7,
          'grinding poultices',
          listen(35, ['"Third needle wound this week, all from practice blades. Practice blades do not carry venom."']),
        ),
        night: at('zone.outer_courtyard', 25, 8, 'asleep at her desk'),
      },
      overrides: [],
    },
    dialogue: 'dlg.physician_su',
    personality: { greed: 15, honor: 85, ambition: 20, paranoia: 25 },
  },
  {
    id: 'npc.elder_wen',
    name: 'Elder Wen',
    hanzi: '温长老',
    title: 'Keeper of the Scripture Pavilion',
    faction: 'scripture_pavilion',
    sprite: 'sprite.elder_wen',
    schedule: {
      base: {
        dawn: at('zone.scripture_pavilion', 19, 3, 'meditating'),
        morning: at('zone.scripture_pavilion', 19, 3, 'reading the inner canons'),
        afternoon: 'absent',
        night: 'absent',
      },
      overrides: [],
    },
    dialogue: 'dlg.elder_wen',
    personality: { greed: 5, honor: 90, ambition: 15, paranoia: 30 },
    appraiser: { domains: ['scriptural'], skill: 85, feeSpiritStones: 0, feeFavor: 1, honesty: 90, table: 'obj.sp_wen_desk' },
    judge: true,
  },
  {
    id: 'npc.auntie_rong',
    name: 'Auntie Rong',
    hanzi: '荣婶',
    title: 'Appraiser of the Gutter Lantern',
    faction: 'gutter_lantern',
    sprite: 'sprite.auntie_rong',
    schedule: {
      base: {
        dawn: 'absent',
        morning: 'absent',
        afternoon: 'absent',
        night: at(
          'zone.black_market',
          22,
          12,
          'appraising by lamplight',
          // The ballad of Yue Chenzhou, hummed under her breath (docs/04 §8.1: eavesdrop, social 50).
          listen(50, ['(humming) "Mirror the moon, mirror the blade; strike as the water strikes back…"', '"An old river song, dearie. My mother sang it at the drowning-pool."'], [
            { kind: 'clue', clue: 'clue.yue_ballad' },
          ]),
        ),
      },
      overrides: [],
    },
    dialogue: 'dlg.auntie_rong',
    personality: { greed: 75, honor: 35, ambition: 30, paranoia: 50 },
    appraiser: {
      domains: ['alchemical', 'talismanic'],
      skill: 55,
      feeSpiritStones: 15,
      feeFavor: 0,
      honesty: 40,
      table: 'obj.bm_rong_table',
    },
  },
  {
    id: 'npc.lame_feng',
    name: 'Lame Feng',
    hanzi: '跛冯',
    title: 'Fixer of the Back Alleys',
    faction: 'gutter_lantern',
    sprite: 'sprite.lame_feng',
    schedule: {
      base: {
        dawn: at(
          'zone.outer_courtyard',
          4,
          16,
          'begging by the well',
          listen(35, ['"Steps, steps, ninety-nine steps. The old man counts them every morning and always gets a hundred."']),
        ),
        morning: 'absent',
        afternoon: 'absent',
        night: at('zone.black_market', 13, 9, 'hawking wares'),
      },
      overrides: [],
    },
    dialogue: 'dlg.lame_feng',
    personality: { greed: 85, honor: 20, ambition: 45, paranoia: 70 },
    // Social goods: letters, seals of office, ledger pages (the M6 quest items); he vouches for what he sells.
    appraiser: { domains: ['social'], skill: 60, feeSpiritStones: 10, feeFavor: 0, honesty: 55, table: 'obj.bm_feng_corner' },
    merchant: BLACK_MARKET,
  },
  {
    id: 'npc.sweeper_bai',
    name: 'Old Sweeper Bai',
    hanzi: '白老',
    title: 'Sweeper of the Jade Steps',
    faction: null,
    sprite: 'sprite.sweeper_bai',
    schedule: {
      base: {
        dawn: at(
          'zone.mountain_gate',
          13,
          12,
          'sweeping the Jade Steps',
          // He mutters to his broom; the lament itself he tells only a friend, or a fellow sweeper (dlg.sweeper_bai).
          listen(30, ['"Up and down, up and down. The steps remember every foot. The ninth landing remembers more."']),
        ),
        morning: 'absent',
        afternoon: at('zone.outer_courtyard', 25, 2, 'sweeping leaves'),
        night: 'absent',
      },
      overrides: [],
    },
    dialogue: 'dlg.sweeper_bai',
    personality: { greed: 0, honor: 70, ambition: 0, paranoia: 10 },
  },
  {
    id: 'npc.examiner_yan',
    name: 'Examiner Elder Yan Shuang',
    hanzi: '严霜',
    title: 'Examiner of the Inner Sect Assessment',
    faction: null,
    sprite: 'sprite.examiner_yan',
    schedule: {
      base: { dawn: 'absent', morning: 'absent', afternoon: 'absent', night: 'absent' },
      overrides: (['dawn', 'morning', 'afternoon', 'night'] as const).map((slot) => ({
        when: { kind: 'day_between' as const, min: 28, max: 30 },
        slot,
        entry: at('zone.mountain_gate', 14, 3, 'watching the steps'),
      })),
    },
    dialogue: 'dlg.examiner_yan',
    personality: { greed: 0, honor: 95, ambition: 20, paranoia: 55 },
    judge: true,
  },
];
