/**
 * @module data/questsRival
 * The six rival arcs (docs/06 §6.1): every rival can be exposed, allied with or
 * out-schemed, and every arc can be lost. Stages only move forward (the
 * interpreter ignores a `quest_stage` that would rewind); terminal stages lock
 * the quest; an arc still open after its deadline fails at the next Dawn.
 * The dialogue, eavesdrops, looks and bouts that move them are in
 * data/dialogues*.ts, data/npcs.ts, data/zones/ and data/narrativeEncounters.ts.
 */
import type { QuestDef } from '../core/schema/index.ts';
import { all, any, at, day, not } from './narrativeKit.ts';

const ATT = (npc: `npc.${string}`, value: number) => ({ kind: 'attitude_at_least', npc, value }) as const;

export const RIVAL_QUESTS: readonly QuestDef[] = [
  {
    id: 'quest.ledger_of_lies',
    name: 'Ledger of Lies',
    giver: null,
    origin: null,
    summary: 'Someone is buying merit from the Contribution Hall. Expose it, exploit it, or join it.',
    deadline: 29,
    stages: [
      { id: 'rumor', journal: 'Pang mentioned “silver that doesn’t show in a ledger.”', onEnter: [], next: [] },
      { id: 'suspected', journal: 'Steward Pang keeps a second ledger. Lifting it, or reading your own copy against his, would settle it.', onEnter: [], next: [] },
      {
        id: 'evidence',
        journal: 'You hold the second ledger. Lan Qiuye’s name is on every page.',
        onEnter: [{ kind: 'give_item', item: 'item.key_second_ledger', qty: 1, source: 'stolen' }],
        next: [],
      },
      {
        id: 'exposed',
        journal: 'The Examiner has the ledger. Lan Qiuye’s forged merit is void, and Steward Pang will not forget whose hand carried it.',
        onEnter: [
          { kind: 'standing', faction: 'scripture_pavilion', delta: 10 },
          { kind: 'standing', faction: 'stewardry', delta: -40 },
          { kind: 'attitude', npc: 'npc.steward_pang', delta: -50 },
          { kind: 'set_flag', flag: 'flag.stewardry_exposed' },
          { kind: 'expose_rival', rival: 'npc.lan_qiuye' },
          { kind: 'fate_tag', tag: 'fate.whistleblower' },
          { kind: 'take_item', item: 'item.key_second_ledger', qty: 1 },
        ],
        next: [],
        terminal: 'success',
      },
      {
        id: 'extorted',
        journal: 'Pang owes you three favors and hates you precisely. The ledger stays where you put it.',
        onEnter: [
          { kind: 'favor', npc: 'npc.steward_pang', delta: 3 },
          { kind: 'fate_tag', tag: 'fate.ruthless' },
        ],
        next: [],
        terminal: 'success',
      },
      {
        id: 'complicit',
        journal: 'You burned the copy and bought a page of your own. Ink is a forgiving substance, until the thirtieth.',
        onEnter: [
          { kind: 'take_item', item: 'item.key_second_ledger', qty: 1 },
          { kind: 'merit', delta: 80, reason: 'ledger adjustment', falsified: true },
          { kind: 'fate_tag', tag: 'fate.ledger_buyer' },
        ],
        next: [],
        terminal: 'neutral',
      },
      {
        id: 'buried',
        journal: 'The second ledger went into the Steward’s brazier, and with it the only proof anyone had.',
        onEnter: [{ kind: 'take_item', item: 'item.key_second_ledger', qty: 1 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.spiked_blade',
    name: 'The Spiked Blade',
    giver: null,
    origin: null,
    summary: 'Practice blades at the Martial Grounds are drawing poisoned blood. Someone oils the third peg.',
    deadline: 26,
    stages: [
      { id: 'overheard', journal: 'A needle-wound from a practice blade, and a racks-peg that smells of almond oil.', onEnter: [], next: [] },
      { id: 'marked', journal: 'Zhao Tiehan oils the third peg when he thinks the ring is empty. Kuang would want to know. So would Zhao’s fists.', onEnter: [], next: [] },
      {
        id: 'honest_bout',
        journal: 'You beat Zhao with a clean blade before witnesses. He stopped oiling pegs, mostly out of embarrassment.',
        onEnter: [{ kind: 'attitude', npc: 'npc.zhao_tiehan', delta: 20 }, { kind: 'rival_merit', rival: 'npc.zhao_tiehan', delta: -30 }],
        next: [],
        terminal: 'success',
      },
      {
        id: 'reported',
        journal: 'Instructor Kuang watched the racks for one night and broke one hand. Zhao’s merit took the rest of the punishment.',
        onEnter: [
          { kind: 'standing', faction: 'martial_hall', delta: 10 },
          { kind: 'rival_merit', rival: 'npc.zhao_tiehan', delta: -60 },
          { kind: 'attitude', npc: 'npc.zhao_tiehan', delta: -30 },
        ],
        next: [],
        terminal: 'success',
      },
      { id: 'needle_in_the_dark', journal: 'Nobody looked at the third peg. Somebody will bleed for that on the summit, and it may be you.', onEnter: [], next: [], terminal: 'failure' },
      {
        id: 'beaten',
        journal: 'You called him out and he put you in the sand. An honest beating proves nothing but the beating.',
        onEnter: [{ kind: 'attitude', npc: 'npc.zhao_tiehan', delta: -10 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.bitter_harvest',
    name: 'Bitter Harvest',
    giver: null,
    origin: null,
    summary: 'Mo Xianling’s herbs are half the Hall’s price. There is a reason, and it is grey.',
    deadline: 25,
    stages: [
      { id: 'grey_chalk', journal: 'Grey chalk under Mo’s fingernails. None of the garden’s soil is grey.', onEnter: [], next: [] },
      {
        id: 'confirmed',
        journal: 'Pill Master Ouyang rubbed the chalk between two fingers and went very quiet. She owes you for the warning.',
        onEnter: [{ kind: 'favor', npc: 'npc.pill_master_ouyang', delta: 1 }, { kind: 'learn_knowledge', knowledge: 'know.grey_chalk' }],
        next: [],
      },
      {
        id: 'exposed',
        journal: 'The Pill Pavilion closed Mo’s stall and opened an inquiry. Her protector in the Pavilion has found other things to do.',
        onEnter: [{ kind: 'expose_rival', rival: 'npc.mo_xianling' }, { kind: 'standing', faction: 'pill_pavilion', delta: 15 }],
        next: [],
        terminal: 'success',
      },
      {
        id: 'bought_off',
        journal: 'Mo paid thirty stones for your silence and stopped cutting the herbs. She will remember the price.',
        onEnter: [{ kind: 'spirit_stones', delta: 30 }, { kind: 'fate_tag', tag: 'fate.ruthless' }],
        next: [],
        terminal: 'neutral',
      },
      { id: 'poisoned_well', journal: 'By the time anyone listened, half the outer sect had bought her herbs and blamed their cauldrons.', onEnter: [], next: [], terminal: 'failure' },
      {
        id: 'turned_tables',
        journal: 'You warned Mo before you warned anyone else. She went to Ouyang first, with your name.',
        onEnter: [{ kind: 'standing', faction: 'pill_pavilion', delta: -20 }, { kind: 'attitude', npc: 'npc.pill_master_ouyang', delta: -20 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.false_canon',
    name: 'False Canon',
    giver: null,
    origin: null,
    summary: 'Gu Shen copies manuals for the Pavilion. Some of his copies send Qi where it should not go.',
    deadline: 27,
    stages: [
      { id: 'seventh_verse', journal: 'Gu Shen warned you about the seventh verse. Nobody warns you about a verse they did not touch.', onEnter: [], next: [] },
      {
        id: 'fresh_ink',
        journal: 'Elder Wen laid the Pavilion copy beside the original. The seventh verse is newer than the paper.',
        onEnter: [{ kind: 'learn_knowledge', knowledge: 'know.azure_cloud_inversion' }],
        next: [],
      },
      {
        id: 'confession',
        journal: 'Gu Shen confessed, to you, in a whisper. He will not touch another verse, and he owes you a debt he does not like.',
        onEnter: [{ kind: 'attitude', npc: 'npc.gu_shen', delta: 15 }, { kind: 'rival_merit', rival: 'npc.gu_shen', delta: -40 }, { kind: 'favor', npc: 'npc.gu_shen', delta: 1 }],
        next: [],
        terminal: 'success',
      },
      {
        id: 'pupil',
        journal: 'Elder Wen struck Gu Shen’s name from the copyists’ roll and wrote yours in the margin of his own book.',
        onEnter: [
          { kind: 'expose_rival', rival: 'npc.gu_shen' },
          { kind: 'standing', faction: 'scripture_pavilion', delta: 15 },
          { kind: 'attitude', npc: 'npc.elder_wen', delta: 20 },
        ],
        next: [],
        terminal: 'success',
      },
      { id: 'canon_stands', journal: 'The doctored copies are still on the shelves. Someone is cultivating from them tonight.', onEnter: [], next: [], terminal: 'failure' },
      {
        id: 'smeared',
        journal: 'Gu Shen told the Pavilion you defaced the copy yourself. His hand is neater than your story.',
        onEnter: [{ kind: 'standing', faction: 'scripture_pavilion', delta: -20 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.moonlit_pact',
    name: 'The Moonlit Pact',
    giver: 'npc.hua_yue',
    origin: null,
    summary: 'Hua Yue wants a friend. Friends carry things, and are not asked what.',
    deadline: 28,
    stages: [
      { id: 'sworn', journal: 'You swore a pact with Hua Yue under the courtyard plum. She laughed, which may have been part of it.', onEnter: [], next: [] },
      {
        id: 'accomplice',
        journal: 'You carried Hua’s sealed note to the Black Market and did not read it. She will need you until the twenty-sixth. After that, she will need you to be fond of her.',
        onEnter: [{ kind: 'spirit_stones', delta: 20 }],
        next: [
          { when: all(day(26), not({ kind: 'attitude_at_least', npc: 'npc.hua_yue', value: 30 })), stage: 'sold_down_the_river' },
          { when: all(day(27), ATT('npc.hua_yue', 30), { kind: 'pact', rival: 'npc.hua_yue', pact: 'allied' }), stage: 'kept_faith' },
        ],
      },
      {
        id: 'kept_faith',
        journal: 'Hua Yue kept her word, to everyone’s surprise including hers. Whatever was in the note happened to someone else.',
        onEnter: [{ kind: 'merit', delta: 40, reason: 'Hua Yue’s good word' }, { kind: 'attitude', npc: 'npc.hua_yue', delta: 10 }],
        next: [],
        terminal: 'success',
      },
      {
        id: 'sold_down_the_river',
        journal: 'The note was about you. Hua Yue was very sorry, in front of the Steward.',
        onEnter: [
          { kind: 'merit', delta: -30, reason: 'named in a sealed complaint' },
          { kind: 'standing', faction: 'stewardry', delta: -15 },
          { kind: 'pact', rival: 'npc.hua_yue', pact: 'none' },
        ],
        next: [],
        terminal: 'failure',
      },
      {
        id: 'oath_broken',
        journal: 'You sold Hua’s note to Lame Feng unopened. Forty stones, and every pact on the mountain closed to you.',
        onEnter: [{ kind: 'pact', rival: 'npc.hua_yue', pact: 'betrayed' }, { kind: 'spirit_stones', delta: 40 }, { kind: 'take_item', item: 'item.key_sealed_note', qty: 1 }],
        next: [],
        terminal: 'neutral',
      },
    ],
  },
  {
    id: 'quest.ninth_rat',
    name: 'The Ninth Rat',
    giver: 'npc.ren_jiu',
    origin: null,
    summary: 'Nine came up from the gutter and one is left. Ren Jiu means to stay, and he is counting who helps.',
    deadline: 27,
    stages: [
      { id: 'stranger', journal: 'Ren Jiu sleeps with his back to the wall and his bowl under his arm.', onEnter: [], next: [] },
      { id: 'shared_bowl', journal: 'You shared your rations. Ren ate like it was a trick, then thanked you like it was not.', onEnter: [], next: [] },
      { id: 'debt_paid', journal: 'Ren owed Lame Feng a marker. Now he owes you, which he finds harder.', onEnter: [{ kind: 'attitude', npc: 'npc.ren_jiu', delta: 15 }], next: [] },
      {
        id: 'brothers',
        journal: 'Ren Jiu cut his palm and then, after some argument, yours. He will speak for you on the Jade Steps.',
        onEnter: [{ kind: 'pact', rival: 'npc.ren_jiu', pact: 'allied' }, { kind: 'fate_tag', tag: 'fate.rats_friend' }],
        next: [],
        terminal: 'success',
      },
      { id: 'left_in_the_rain', journal: 'Ren waited on the bridge for a while. Then he stopped waiting, which is the thing he is best at.', onEnter: [], next: [], terminal: 'failure' },
      {
        id: 'sold_out',
        journal: 'You sold Ren Jiu’s hiding place to Lame Feng. He knows. Rats always know.',
        onEnter: [{ kind: 'pact', rival: 'npc.ren_jiu', pact: 'betrayed' }, { kind: 'spirit_stones', delta: 30 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
];

/** Conditions the rival dialogues share. */
export const NOT_OATHBREAKER = not({ kind: 'fate', tag: 'fate.oathbreaker' });
export const PANG_SUSPECTED = any(at('quest.ledger_of_lies', 'rumor', 'suspected'));
