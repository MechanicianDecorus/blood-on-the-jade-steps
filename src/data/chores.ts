/**
 * @module data/chores
 * The ten sect chores (docs/03 §8.2): reliable merit (15–35), a little skill
 * xp and a rumour chance, at least one in every zone. `chore.copy_ledgers`
 * puts the ledgers under the disciple's eyes (the main way to find forged
 * lines); cleaning the weapon racks is a close look at Zhao's favourite peg.
 * `risk` effects land 10% of the time (CHORE_RISK_CHANCE).
 */
import type { ChoreDef } from '../core/schema/index.ts';

const DAYLIGHT = { kind: 'time_slot', slots: ['dawn', 'morning', 'afternoon'] } as const;

export const CHORES: readonly ChoreDef[] = [
  {
    id: 'chore.copy_ledgers',
    name: 'Copy the Merit Ledgers',
    zone: 'zone.contribution_hall',
    merit: [20, 30],
    skill: 'social_perception',
    skillXp: 6,
    rumorChance: 0.25,
    available: { kind: 'time_slot', slots: ['morning', 'afternoon'] },
    uncovers: { methods: ['ledger_forgery'], bonus: 10 },
  },
  {
    id: 'chore.martial_forms',
    name: 'Drill the Martial Forms',
    zone: 'zone.martial_grounds',
    merit: [15, 25],
    skill: 'martial_insight',
    skillXp: 5,
    rumorChance: 0.1,
    minigame: 'body_tempering',
  },
  {
    id: 'chore.clean_weapon_racks',
    name: 'Oil the Weapon Racks',
    zone: 'zone.martial_grounds',
    merit: [15, 22],
    skill: 'martial_insight',
    skillXp: 4,
    rumorChance: 0.15,
    available: DAYLIGHT,
    risk: [{ kind: 'setback', setback: 'injury', amount: 1, cause: 'a blade slipped off the rack' }],
    uncovers: { methods: ['spike_blade'], bonus: 5 },
  },
  {
    id: 'chore.weed_herb_beds',
    name: 'Weed the Herb Beds',
    zone: 'zone.herb_garden',
    merit: [15, 25],
    skill: 'alchemy',
    skillXp: 5,
    rumorChance: 0.15,
    available: DAYLIGHT,
    uncovers: { methods: ['adulterate_herbs'], bonus: 5 },
  },
  {
    id: 'chore.feed_furnaces',
    name: 'Feed the Alchemy Furnaces',
    zone: 'zone.herb_garden',
    merit: [20, 30],
    skill: 'alchemy',
    skillXp: 4,
    rumorChance: 0.1,
    risk: [{ kind: 'setback', setback: 'pill_toxicity', amount: 10, cause: 'furnace fumes' }],
  },
  {
    id: 'chore.copy_sutras',
    name: 'Copy Fading Sutras',
    zone: 'zone.scripture_pavilion',
    merit: [15, 25],
    skill: 'scripture_insight',
    skillXp: 6,
    rumorChance: 0.15,
    available: { kind: 'time_slot', slots: ['morning', 'afternoon'] },
    uncovers: { methods: ['doctor_manual'], bonus: 5 },
  },
  {
    id: 'chore.sweep_courtyard',
    name: 'Sweep the Courtyard',
    zone: 'zone.outer_courtyard',
    merit: [15, 20],
    skill: null,
    skillXp: 0,
    rumorChance: 0.35,
    available: DAYLIGHT,
  },
  {
    id: 'chore.haul_water',
    name: 'Haul Water for the Dormitories',
    zone: 'zone.bamboo_dormitories',
    merit: [15, 22],
    skill: null,
    skillXp: 0,
    rumorChance: 0.25,
    available: { kind: 'time_slot', slots: ['dawn', 'morning'] },
  },
  {
    id: 'chore.night_patrol',
    name: 'Walk the Night Patrol',
    zone: 'zone.black_market',
    merit: [25, 35],
    skill: 'subterfuge',
    skillXp: 5,
    rumorChance: 0.3,
    available: { kind: 'time_slot', slots: ['night'] },
    risk: [{ kind: 'setback', setback: 'injury', amount: 1, cause: 'a scuffle in the alleys' }],
  },
  {
    id: 'chore.sweep_jade_steps',
    name: 'Sweep the Jade Steps',
    zone: 'zone.mountain_gate',
    merit: [18, 26],
    skill: null,
    skillXp: 0,
    rumorChance: 0.2,
    available: { kind: 'time_slot', slots: ['dawn', 'morning'] },
  },
];
