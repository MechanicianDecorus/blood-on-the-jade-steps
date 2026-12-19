/**
 * @module data/questsOrigin
 * The four origin spines (docs/06 §2.4, §6.2). Each opens on the first morning
 * for its own origin only (createRun, `exclusiveQuests`); a `quest_stage` on an
 * origin quest is ignored for anyone else. Each can be won and lost.
 */
import type { QuestDef } from '../core/schema/index.ts';
import { day } from './narrativeKit.ts';

export const ORIGIN_QUESTS: readonly QuestDef[] = [
  {
    id: 'quest.masters_last_recipe',
    name: 'Master’s Last Recipe',
    giver: null,
    origin: 'origin.fallen_apothecary',
    summary: 'Your master hanged for a poisoned pill he did not make. The pill came from somewhere.',
    deadline: 28,
    stages: [
      { id: 'grief', journal: 'Your master hanged for a tainted pill. Pill Master Ouyang sat on the tribunal. Start with her.', onEnter: [], next: [] },
      { id: 'heard', journal: 'Ouyang says the pill that killed the magistrate shone like a mirror. Your master’s never did. Mirror-gloss pills come from the Black Market.', onEnter: [], next: [] },
      { id: 'trail', journal: 'Auntie Rong remembers a batch of twelve, sold to a man in a magistrate’s livery. She keeps receipts. She keeps everything.', onEnter: [], next: [] },
      {
        id: 'proof',
        journal: 'You hold Rong’s receipt page. Twelve mirror pills, six months before the hanging.',
        onEnter: [{ kind: 'give_item', item: 'item.key_rong_receipt', qty: 1, source: 'quest' }],
        next: [],
      },
      {
        id: 'cleared',
        journal: 'Ouyang read the receipt twice and burned incense for your master. She does not apologise. She does pour you tea.',
        onEnter: [
          { kind: 'take_item', item: 'item.key_rong_receipt', qty: 1 },
          { kind: 'attitude', npc: 'npc.pill_master_ouyang', delta: 40 },
          { kind: 'standing', faction: 'pill_pavilion', delta: 25 },
        ],
        next: [],
        terminal: 'success',
      },
      {
        id: 'ash',
        journal: 'Rong’s receipt book is ash now, and your master stays a poisoner in every record that matters.',
        onEnter: [{ kind: 'attitude', npc: 'npc.auntie_rong', delta: -20 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.the_thrown_duel',
    name: 'The Thrown Duel',
    giver: null,
    origin: 'origin.disgraced_duelist',
    summary: 'You were paid to lose. You lost too well. Zhao Tiehan’s cousin is dead, and someone made money on it.',
    deadline: 27,
    stages: [
      { id: 'disgrace', journal: 'Zhao Tiehan has not yet put a name to your face. He will.', onEnter: [], next: [] },
      { id: 'doubt', journal: 'You told Zhao the duel was bought. He did not believe you, but he did not hit you either.', onEnter: [{ kind: 'attitude', npc: 'npc.zhao_tiehan', delta: 5 }], next: [] },
      { id: 'name', journal: 'Lame Feng says the river-town wager went through a Stewardry runner. Wagers leave slips.', onEnter: [], next: [] },
      {
        id: 'proof',
        journal: 'You hold the wager slip: a bet on your losing, placed the night before, under a Steward’s chop.',
        onEnter: [{ kind: 'give_item', item: 'item.key_wager_slip', qty: 1, source: 'quest' }],
        next: [],
      },
      {
        id: 'absolved',
        journal: 'Zhao read the slip and sat down on the ring’s edge for a long time. He knows who to hate now. It is not you.',
        onEnter: [{ kind: 'take_item', item: 'item.key_wager_slip', qty: 1 }, { kind: 'attitude', npc: 'npc.zhao_tiehan', delta: 40 }],
        next: [],
        terminal: 'success',
      },
      { id: 'blood_paid', journal: 'You let Zhao settle it in the ring, and he lost. He stopped asking. That is not the same as forgiving.', onEnter: [], next: [], terminal: 'neutral' },
      {
        id: 'grudge',
        journal: 'Zhao Tiehan knows your face and nothing else. On the summit, he will not be trying to win. He will be trying to hurt you.',
        onEnter: [{ kind: 'attitude', npc: 'npc.zhao_tiehan', delta: -20 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.whose_scroll',
    name: 'Whose Scroll?',
    giver: null,
    origin: 'origin.desperate_beggar',
    summary: 'You stole a fragment from a dying man. Dying men have friends, and the fragment has a smell.',
    deadline: 26,
    stages: [
      { id: 'stolen', journal: 'Half a page in a hand older than the sect. You cannot read it, and somebody is looking for it.', onEnter: [], next: [{ when: day(12), stage: 'hunted' }] },
      {
        id: 'read',
        journal: 'Elder Wen read three lines and put the page down very carefully. “Whoever wrote this drowned.” He would not say more.',
        onEnter: [{ kind: 'manual_mastery', manual: 'manual.nameless_fragment', amount: 10 }],
        next: [{ when: day(8), stage: 'hunted' }],
      },
      { id: 'hunted', journal: 'A stranger with needle-calluses is asking the Black Market about a beggar with a scroll.', onEnter: [], next: [] },
      {
        id: 'returned',
        journal: 'Lame Feng sold the fragment back to its owners for you. You got forty stones; they got the page; you kept what you had learned from it.',
        onEnter: [{ kind: 'take_item', item: 'item.manual_nameless_fragment', qty: 1 }, { kind: 'spirit_stones', delta: 40 }, { kind: 'standing', faction: 'gutter_lantern', delta: 10 }],
        next: [],
        terminal: 'success',
      },
      { id: 'kept', journal: 'The hunter went back down the mountain without the page. Nobody else has come asking. Yet.', onEnter: [], next: [], terminal: 'success' },
      { id: 'taken', journal: 'The hunter took the page and a little of your blood. You still remember what you read.', onEnter: [], next: [], terminal: 'failure' },
      {
        id: 'sold',
        journal: 'Auntie Rong gave you fifteen stones for it. She sold it on that night for a hundred and fifty.',
        onEnter: [{ kind: 'take_item', item: 'item.manual_nameless_fragment', qty: 1 }, { kind: 'spirit_stones', delta: 15 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
  {
    id: 'quest.blood_of_the_branch',
    name: 'Blood of the Branch',
    giver: null,
    origin: 'origin.exiled_heir',
    summary: 'The main branch of the Lan took your name, your hall and your father’s seal. Your cousin Qiuye wears the proceeds.',
    deadline: 28,
    stages: [
      { id: 'cast_out', journal: 'Lan Qiuye has not acknowledged you. That is its own kind of acknowledgement.', onEnter: [], next: [] },
      { id: 'offer', journal: 'Qiuye offers to restore the lesser branch’s name, if you carry her water to the Inner Sect. The succession seal she holds has no nick in its lower stroke.', onEnter: [], next: [] },
      {
        id: 'restored',
        journal: 'You knelt to your cousin and the lesser hall has its name back. The price is that you are hers until the thirtieth, and probably after.',
        onEnter: [{ kind: 'pact', rival: 'npc.lan_qiuye', pact: 'allied' }, { kind: 'standing', faction: 'stewardry', delta: 15 }, { kind: 'attitude', npc: 'npc.lan_qiuye', delta: 30 }],
        next: [],
        terminal: 'success',
      },
      {
        id: 'reckoning',
        journal: 'Elder Wen compared the seals and wrote to the clan elders. The main branch is very quiet. Qiuye is not.',
        onEnter: [
          { kind: 'attitude', npc: 'npc.lan_qiuye', delta: -30 },
          { kind: 'rival_merit', rival: 'npc.lan_qiuye', delta: -60 },
          { kind: 'standing', faction: 'scripture_pavilion', delta: 10 },
          { kind: 'standing', faction: 'stewardry', delta: -10 },
        ],
        next: [],
        terminal: 'success',
      },
      { id: 'refused', journal: 'You told Qiuye no. She smiled as if you had confirmed something.', onEnter: [], next: [], terminal: 'neutral' },
      {
        id: 'disowned',
        journal: 'Word reached the main branch before your proof did. The pendant is declared forfeit, and so are you.',
        onEnter: [{ kind: 'take_item', item: 'item.relic_branch_jade_pendant', qty: 1 }, { kind: 'standing', faction: 'stewardry', delta: -10 }],
        next: [],
        terminal: 'failure',
      },
    ],
  },
];
