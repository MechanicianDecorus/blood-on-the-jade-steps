/**
 * @module data/dialoguesRivals
 * The six rivals' trees (docs/06 §6.1): each one's arc can be opened, pushed
 * or turned from here. A look at the speaker (node `scrutiny`) can start an
 * arc; pacts are sworn and broken in words (`pact` effects; an Oathbreaker is
 * refused); bouts are real battles (data/narrativeEncounters.ts).
 */
import type { DialogueTree, NpcId } from '../core/schema/index.ts';
import { ALWAYS, LEAVE, all, at, attitude, check, goTo, node, not, pay, say, stones, tell, unstarted } from './narrativeKit.ts';

const LEDGER = 'quest.ledger_of_lies';
const SPIKED = 'quest.spiked_blade';
const HARVEST = 'quest.bitter_harvest';
const CANON = 'quest.false_canon';
const MOON = 'quest.moonlit_pact';
const RAT = 'quest.ninth_rat';
const THROWN = 'quest.the_thrown_duel';
const BRANCH = 'quest.blood_of_the_branch';

const LAN: NpcId = 'npc.lan_qiuye';
const ZHAO: NpcId = 'npc.zhao_tiehan';
const MO: NpcId = 'npc.mo_xianling';
const GU: NpcId = 'npc.gu_shen';
const HUA: NpcId = 'npc.hua_yue';
const REN: NpcId = 'npc.ren_jiu';

const NOT_OATHBREAKER = not({ kind: 'fate', tag: 'fate.oathbreaker' });
const pact = (rival: NpcId, p: 'none' | 'allied' | 'betrayed') => ({ kind: 'pact', rival, pact: p }) as const;
const holds = (item: `item.${string}`) => ({ kind: 'has_item', item }) as const;

export const RIVAL_DIALOGUES: readonly DialogueTree[] = [
  {
    id: 'dlg.lan_qiuye',
    npc: LAN,
    entries: [
      { when: all({ kind: 'origin', origin: 'origin.exiled_heir' }, at(BRANCH, 'cast_out')), node: 'cousin' },
      { when: ALWAYS, node: 'greet' },
    ],
    nodes: {
      greet: node('greet', LAN, 'You are in my light. The Inner Sect has three seats, and one of them is already mine.', [
        say('understanding', '[Social] Offer her an understanding: you stay out of her way, she stays out of yours.', [pact(LAN, 'allied')], 'understood', {
          showIf: all(pact(LAN, 'none'), NOT_OATHBREAKER),
          check: check('Sound like an equal', 'social_perception', 'willpower', 55),
          fail: { effects: [attitude(LAN, -5)], next: 'laughed' },
        }),
        say('break', 'Tell her the understanding is over.', [pact(LAN, 'betrayed')], 'over', { showIf: pact(LAN, 'allied') }),
        LEAVE,
      ], {
        scrutiny: tell(
          'social',
          50,
          'Her sleeve hides an ink stain the colour of the Hall’s seal. She has been in the Steward’s books.',
          'She is very sure of a seat no one has awarded yet.',
          'Arrogant, and entitled to be.',
          [goTo(LEDGER, 'suspected')],
          [goTo(LEDGER, 'rumor')],
        ),
      }),
      understood: node('understood', LAN, 'Fine. Keep out of my light and I will not notice you. That is the most generous thing I have said all month.', []),
      laughed: node('laughed', LAN, 'An understanding. With you. Go and sweep something.', []),
      over: node('over', LAN, 'Then I will stop pretending not to see you. You will not enjoy being seen.', []),
      cousin: node('cousin', LAN, 'Cousin. You came up the mountain after all. I could restore your branch’s name, you know. One letter to the clan. You would only need to carry my water to the Inner Sect.', [
        say('kneel', 'Accept, and kneel.', [goTo(BRANCH, 'restored')], 'knelt'),
        say('refuse', 'Refuse her.', [goTo(BRANCH, 'refused')], 'refused'),
        say('think', 'Say you will think about it.'),
      ], { effects: [goTo(BRANCH, 'offer')] }),
      knelt: node('knelt', LAN, 'Good. Stand up; people are looking. The letter goes tonight, and you carry my water tomorrow.', []),
      refused: node('refused', LAN, 'You always did confuse pride with a plan. Enjoy the dormitories.', []),
    },
  },
  {
    id: 'dlg.zhao_tiehan',
    npc: ZHAO,
    entries: [
      { when: all({ kind: 'origin', origin: 'origin.disgraced_duelist' }, at(THROWN, 'disgrace')), node: 'recognised' },
      { when: ALWAYS, node: 'greet' },
    ],
    nodes: {
      greet: node('greet', ZHAO, 'Ha! The little one. Meet me in the ring and we will see how long you stay standing.', [
        say('bout', 'Challenge him to a bout with honest blades, before witnesses.', [{ kind: 'start_battle', encounter: 'enc.honor_bout_zhao' }], null, { showIf: at(SPIKED, 'marked') }),
        say('grudge', 'Settle the river towns in the ring.', [{ kind: 'start_battle', encounter: 'enc.grudge_bout_zhao' }], null, { showIf: at(THROWN, 'doubt', 'name') }),
        say('slip', 'Show him the wager slip.', [goTo(THROWN, 'absolved')], 'absolved', { showIf: all(at(THROWN, 'proof'), holds('item.key_wager_slip')) }),
        LEAVE,
      ], {
        scrutiny: tell(
          'martial',
          45,
          'Almond oil on his sleeve, and his own blade is very clean. The third peg is his.',
          'He smells of almond oil, which is not a smell the ring has.',
          'Big, loud and honest about both.',
          [goTo(SPIKED, 'marked')],
          [goTo(SPIKED, 'overheard')],
        ),
      }),
      recognised: node('recognised', ZHAO, 'I know you. The river towns. My cousin had a face like yours when they carried him off the sand.', [
        say('bought', 'Tell him the fight was bought, and not by you.', [goTo(THROWN, 'doubt')], 'doubt'),
        say('silent', 'Say nothing.'),
      ]),
      doubt: node('doubt', ZHAO, 'Bought. Somebody always says bought. Bring me who, and I will listen. Bring me nothing, and I will not.', []),
      absolved: node('absolved', ZHAO, '…A Steward’s chop. On my cousin. Sit down. No. I will sit down. You go.', []),
    },
  },
  {
    id: 'dlg.mo_xianling',
    npc: MO,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', MO, 'Fresh herbs, picked this morning. Better than the Hall’s and half the price. Buy, or move along.', [
        say('trade', 'See what she has picked.'),
        say('confront', '[Intimidation] Tell her you know about the chalk.', [goTo(HARVEST, 'bought_off')], 'paid_off', {
          showIf: at(HARVEST, 'grey_chalk', 'confirmed'),
          check: check('Make her blink first', 'social_perception', 'willpower', 50, { intimidation: true }),
          fail: { effects: [goTo(HARVEST, 'turned_tables')], next: 'turned' },
        }),
        LEAVE,
      ], {
        scrutiny: tell(
          'alchemical',
          45,
          'Grey chalk under her fingernails, and none of the garden soil is grey.',
          'Her hands are very clean for someone who picked herbs this morning.',
          'A hard-working herb-seller.',
          [goTo(HARVEST, 'grey_chalk')],
        ),
      }),
      paid_off: node('paid_off', MO, 'Thirty stones, and the chalk goes back to the quarry. You are cheaper than I feared and more expensive than I hoped.', []),
      turned: node('turned', MO, 'Chalk? What chalk. I think I should speak to the Pill Master about who has been in my beds at night.', []),
    },
  },
  {
    id: 'dlg.gu_shen',
    npc: GU,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', GU, 'Which manual are you studying? Ah. A difficult text. Be careful with the seventh verse.', [
        say('ink', '[Social] Show him that the seventh verse is fresh ink.', [goTo(CANON, 'confession')], 'confessed', {
          showIf: at(CANON, 'fresh_ink'),
          check: check('Hold his eye', 'social_perception', 'willpower', 55),
          fail: { effects: [goTo(CANON, 'smeared')], next: 'smeared' },
        }),
        LEAVE,
      ], { effects: [goTo(CANON, 'seventh_verse')] }),
      confessed: node('confessed', GU, 'Two copies. Only two. A disciple who cultivates from them for a month will be a disciple who fails the steps. I wanted a seat. I will not touch another verse.', []),
      smeared: node('smeared', GU, 'Fresh ink? I copied that verse myself last spring, and the Elder approved it. Perhaps someone has been at it since. Perhaps you.', []),
    },
  },
  {
    id: 'dlg.hua_yue',
    npc: HUA,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', HUA, 'You are the new one everyone is whispering about. Shall we be friends? Friends tell each other things.', [
        say('swear', 'Swear a pact with her under the plum tree.', [pact(HUA, 'allied'), goTo(MOON, 'sworn')], 'sworn', {
          showIf: all(unstarted(MOON), NOT_OATHBREAKER),
        }),
        say('errand', 'Ask what a friend can do for her.', [{ kind: 'give_item', item: 'item.key_sealed_note', qty: 1, source: 'gift' }], 'errand', {
          showIf: all(at(MOON, 'sworn'), not(holds('item.key_sealed_note'))),
        }),
        say('flatter', '[Social] Tell her something true and flattering.', [attitude(HUA, 15)], 'pleased', {
          showIf: all(at(MOON, 'sworn', 'accomplice'), not({ kind: 'attitude_at_least', npc: HUA, value: 30 })),
          check: check('Find the true thing', 'social_perception', 'willpower', 40),
          fail: { effects: [attitude(HUA, -5)], next: 'bored' },
        }),
        say('wine', '[10 Spirit Stones] Bring her plum wine.', [pay(10), attitude(HUA, 10)], 'pleased', {
          showIf: at(MOON, 'sworn', 'accomplice'),
          enableIf: stones(10),
        }),
        LEAVE,
      ], {
        scrutiny: tell('social', 55, 'She has asked three people today to be her friend. She is keeping a list.', 'Her warmth arrives a beat before her eyes do.', 'Charming, and a little lonely.'),
      }),
      sworn: node('sworn', HUA, 'There. Now we are sisters of the plum, or brothers, or whatever you like. Friends do favours. I will think of one.', []),
      errand: node('errand', HUA, 'Take this to Lame Feng tonight. Don’t read it; it is very boring. Feng will pay the runner.', []),
      pleased: node('pleased', HUA, 'Oh, you are nicer than they say. I will remember that. I remember everything.', []),
      bored: node('bored', HUA, 'Mm. People say that to me a great deal.', []),
    },
  },
  {
    id: 'dlg.ren_jiu',
    npc: REN,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', REN, 'Don’t look at me like that. Nine of us from the gutter, and I’m the one still here. Want to know why?', [
        say('share', '[5 Spirit Stones] Share your rations with him.', [pay(5), attitude(REN, 15), goTo(RAT, 'shared_bowl')], 'shared', {
          showIf: at(RAT, 'stranger'),
          enableIf: stones(5),
        }),
        say('marker', '[Subterfuge] Steal back his marker from Lame Feng’s box.', [goTo(RAT, 'debt_paid')], 'marker', {
          showIf: at(RAT, 'shared_bowl'),
          check: check('Lift the marker', 'subterfuge', 'agility', 45),
          fail: { effects: [attitude(REN, -5)], next: 'marker_caught' },
        }),
        say('brothers', 'Swear brotherhood, the gutter way.', [goTo(RAT, 'brothers')], 'brothers', { showIf: all(at(RAT, 'debt_paid'), NOT_OATHBREAKER) }),
        LEAVE,
      ], { effects: [goTo(RAT, 'stranger')] }),
      shared: node('shared', REN, 'You eat like a disciple. Slow. …Thanks. I owe Lame Feng a marker, if you want to know what I am worth.', []),
      marker: node('marker', REN, 'You took it out of Feng’s own box? Nobody does that. Nobody alive.', []),
      marker_caught: node('marker_caught', REN, 'He saw you. Now we both owe him. That was generous of you, in a stupid way.', []),
      brothers: node('brothers', REN, 'There. Blood on both palms. When they ask who you are on the thirtieth, I will tell them. Loudly.', []),
    },
  },
];
