/**
 * @module data/factions
 * The five factions of the Outer Sect (docs/06 §5). Standing runs −100..100;
 * the highest rank reached (−50, 0, 30, 60) grants its perks as modifiers
 * (core/rules/modifiers.ts). The four official factions' leaders each endorse
 * ONE Assessment candidate: the disciple, if asked at standing ≥ 60, else their
 * protégé among the rivals (core/narrative/endorsements.ts). The Gutter Lantern
 * cannot endorse; Lame Feng sells testimony instead.
 */
import type { FactionDef } from '../core/schema/index.ts';

export const FACTIONS_DATA: readonly FactionDef[] = [
  {
    id: 'stewardry',
    name: 'The Stewardry',
    hanzi: '管事院',
    leader: 'npc.steward_pang',
    seat: 'zone.contribution_hall',
    description: 'Ledgers, chores, rations and favours. Nothing moves in the Outer Sect without a Steward’s chop.',
    ranks: [
      { atLeast: -50, title: 'Troublemaker', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 0.9 }] },
      { atLeast: 0, title: 'Disciple', perks: [] },
      { atLeast: 30, title: 'Reliable Hand', perks: [{ target: { kind: 'price', market: 'hall' }, op: 'mul', value: 0.9 }] },
      { atLeast: 60, title: 'Steward’s Favourite', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 1.1 }] },
    ],
    endorses: true,
    protege: 'npc.lan_qiuye',
  },
  {
    id: 'martial_hall',
    name: 'Martial Hall',
    hanzi: '演武堂',
    leader: 'npc.instructor_kuang',
    seat: 'zone.martial_grounds',
    description: 'Strength shown honestly, in the ring, before witnesses. Kuang has broken more cheats than bones, and he keeps count of both.',
    ranks: [
      { atLeast: -50, title: 'Ring Rat', perks: [{ target: { kind: 'derived', stat: 'max_posture' }, op: 'add', value: -10 }] },
      { atLeast: 0, title: 'Recruit', perks: [] },
      { atLeast: 30, title: 'Steady Blade', perks: [{ target: { kind: 'stance_power', stance: 'sword' }, op: 'mul', value: 1.05 }] },
      { atLeast: 60, title: 'Kuang’s Pick', perks: [{ target: { kind: 'derived', stat: 'max_posture' }, op: 'add', value: 15 }] },
    ],
    endorses: true,
    protege: 'npc.zhao_tiehan',
  },
  {
    id: 'pill_pavilion',
    name: 'Pill Pavilion',
    hanzi: '丹阁',
    leader: 'npc.pill_master_ouyang',
    seat: 'zone.herb_garden',
    description: 'Purity in the cauldron and none in the poisoner. Ouyang has buried three apprentices who thought those were negotiable.',
    ranks: [
      { atLeast: -50, title: 'Suspected Poisoner', perks: [{ target: { kind: 'scrutiny', domain: 'alchemical' }, op: 'add', value: -5 }] },
      { atLeast: 0, title: 'Herb-Carrier', perks: [] },
      { atLeast: 30, title: 'Trusted Hands', perks: [{ target: { kind: 'minigame', minigame: 'pill_refining', param: 'heat_stability' }, op: 'mul', value: 1.1 }] },
      { atLeast: 60, title: 'Cauldron-Keeper', perks: [{ target: { kind: 'setback_gain', setback: 'pill_toxicity' }, op: 'mul', value: 0.85 }] },
    ],
    endorses: true,
    protege: 'npc.mo_xianling',
  },
  {
    id: 'scripture_pavilion',
    name: 'Scripture Pavilion',
    hanzi: '藏经阁',
    leader: 'npc.elder_wen',
    seat: 'zone.scripture_pavilion',
    description: 'Truth in texts. Elder Wen forgives ignorance, slowly, and forgery never.',
    ranks: [
      { atLeast: -50, title: 'Defacer', perks: [{ target: { kind: 'minigame', minigame: 'scripture_study', param: 'hint_count' }, op: 'add', value: -1 }] },
      { atLeast: 0, title: 'Reader', perks: [] },
      { atLeast: 30, title: 'Annotator', perks: [{ target: { kind: 'minigame', minigame: 'scripture_study', param: 'hint_count' }, op: 'add', value: 1 }] },
      { atLeast: 60, title: 'Wen’s Pupil', perks: [{ target: { kind: 'scrutiny', domain: 'scriptural' }, op: 'add', value: 10 }] },
    ],
    endorses: true,
    protege: 'npc.gu_shen',
  },
  {
    id: 'gutter_lantern',
    name: 'Gutter Lantern',
    hanzi: '阴沟灯',
    leader: 'npc.lame_feng',
    seat: 'zone.black_market',
    description: 'Profit, secrets, survival. The Lantern endorses no one; it only knows what everyone did, and what it costs to say so.',
    ranks: [
      { atLeast: -50, title: 'Mark', perks: [{ target: { kind: 'price', market: 'black_market' }, op: 'mul', value: 1.25 }] },
      { atLeast: 0, title: 'Stranger', perks: [] },
      { atLeast: 30, title: 'Known Face', perks: [{ target: { kind: 'price', market: 'black_market' }, op: 'mul', value: 0.9 }] },
      { atLeast: 60, title: 'Lantern-Bearer', perks: [{ target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: 10 }] },
    ],
    endorses: false,
    protege: null,
  },
];
