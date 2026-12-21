/**
 * @module data/dialoguesGutter
 * The Black Market and the margins (docs/06 §5–§6): Auntie Rong, Lame Feng,
 * Old Sweeper Bai and Examiner Yan. Feng is the Gutter Lantern: he sells goods,
 * appraisals and testimony against rivals (the `testimony` effect, laid at his
 * corner), and he collects debts first (Indebted). Yan explains the Assessment
 * and will take Pang's ledger on the last days. Since M7 two Drowned Moon clues
 * are found here: Feng's silver scale (30 stones) and Bai's lament (a friend at
 * Dawn, or one shared sweep).
 */
import type { Condition, DialogueChoice, DialogueTree, NpcId } from '../core/schema/index.ts';
import { ALWAYS, LEAVE, all, at, attitude, check, flag, goTo, node, not, pay, say, stones, tell } from './narrativeKit.ts';

const RECIPE = 'quest.masters_last_recipe';
const SCROLL = 'quest.whose_scroll';
const THROWN = 'quest.the_thrown_duel';
const MOON = 'quest.moonlit_pact';
const RAT = 'quest.ninth_rat';
const LEDGER = 'quest.ledger_of_lies';

const RONG: NpcId = 'npc.auntie_rong';
const FENG: NpcId = 'npc.lame_feng';
const BAI: NpcId = 'npc.sweeper_bai';
const YAN: NpcId = 'npc.examiner_yan';
export const TESTIMONY_PRICE = 30;
/** Lame Feng's moon-silvered scale (docs/04 §8.1). */
export const SCALE_PRICE = 30;
const SWEPT = 'flag.swept_with_bai';
const DAWN: Condition = { kind: 'time_slot', slots: ['dawn'] };

const RIVAL_NAMES: readonly (readonly [NpcId, string])[] = [
  ['npc.lan_qiuye', 'Lan Qiuye.'],
  ['npc.zhao_tiehan', 'Zhao Tiehan.'],
  ['npc.mo_xianling', 'Mo Xianling.'],
  ['npc.gu_shen', 'Gu Shen.'],
  ['npc.hua_yue', 'Hua Yue.'],
  ['npc.ren_jiu', 'Ren Jiu.'],
];

const testimony = (rival: NpcId, text: string): DialogueChoice =>
  say(`testify_${rival.slice(4)}`, text, [pay(TESTIMONY_PRICE), { kind: 'testimony', rival }], 'sold_word', {
    showIf: not({ kind: 'rival_exposed', rival }),
    enableIf: stones(TESTIMONY_PRICE),
  });

export const GUTTER_DIALOGUES: readonly DialogueTree[] = [
  {
    id: 'dlg.auntie_rong',
    npc: RONG,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', RONG, 'Sit, sit, dearie. Fifteen stones and Auntie tells you what you’ve really got. Honest as the moon, Auntie is.', [
        say('appraise', '[15 Spirit Stones] Have Auntie look at something.'),
        say('mirror', 'Ask about mirror-gloss pills, six months back.', [goTo(RECIPE, 'trail')], 'trail', {
          showIf: at(RECIPE, 'heard'),
          check: check('Jog her memory', 'alchemy', 'spirit', 30),
          fail: { effects: [attitude(RONG, -5)], next: 'forgot' },
        }),
        say('buy_page', '[30 Spirit Stones] Buy the page from her receipt book.', [pay(30), goTo(RECIPE, 'proof')], 'page', {
          showIf: at(RECIPE, 'trail'),
          enableIf: stones(30),
        }),
        say('lift_page', '[Subterfuge] Lift the page while she pours.', [goTo(RECIPE, 'proof')], 'page_lifted', {
          showIf: at(RECIPE, 'trail'),
          check: check('Tear it out quietly', 'subterfuge', 'agility', 23),
          fail: { effects: [goTo(RECIPE, 'ash')], next: 'ash' },
        }),
        say('sell_scroll', 'Sell her the nameless fragment.', [goTo(SCROLL, 'sold')], 'bought_scroll', { showIf: at(SCROLL, 'stolen', 'read', 'hunted') }),
        LEAVE,
      ], {
        scrutiny: tell('social', 45, 'Her eyes slide to a knotted purse under the cloth every time she says “honest”.', 'She smiles a moment too long.', 'A kindly old woman with a lamp.'),
      }),
      trail: node('trail', RONG, 'Mirror pills! Twelve, dearie, to a man in a magistrate’s livery, very polite. Auntie keeps receipts. Auntie keeps everything.', []),
      forgot: node('forgot', RONG, 'So many pills, so many months. Auntie’s memory is a sieve, dearie. Silver helps it hold water.', []),
      page: node('page', RONG, 'Thirty for a page of paper. You are your master’s apprentice, dearie: no sense of a bargain.', []),
      page_lifted: node('page_lifted', 'narrator', 'The page comes away with a sound like a sigh. Auntie Rong is still pouring.', []),
      ash: node('ash', RONG, 'Thief! In Auntie’s own tent! …There. Into the lamp it goes, and now nobody has it, do they?', []),
      bought_scroll: node('bought_scroll', RONG, 'Fifteen, and that is generous for a water stain. Off you go, dearie. Off you go.', []),
    },
  },
  {
    id: 'dlg.lame_feng',
    npc: FENG,
    entries: [
      { when: not({ kind: 'favor_at_least', npc: FENG, value: 0 }), node: 'collect' },
      { when: ALWAYS, node: 'greet' },
    ],
    nodes: {
      collect: node('collect', FENG, 'You owe Feng. Feng remembers. Pay a little, or run a little errand. Then we talk business.', [
        say('pay_debt', '[20 Spirit Stones] Pay down a favor.', [pay(20), { kind: 'favor', npc: FENG, delta: 1 }], 'greet', { enableIf: stones(20) }),
        say('errand', 'Run a package to the Mountain Gate (spends the slot).', [
          { kind: 'consume_slot', reason: 'ran an errand for Lame Feng' },
          { kind: 'favor', npc: FENG, delta: 1 },
          { kind: 'standing', faction: 'gutter_lantern', delta: 3 },
        ]),
        say('later', 'Not tonight.', [{ kind: 'standing', faction: 'gutter_lantern', delta: -2 }]),
      ]),
      greet: node('greet', FENG, 'Everything has a price, little brother, and Feng knows all of them. What are you buying tonight?', [
        say('trade', 'See what is under the cloth.'),
        say('appraise', '[10 Spirit Stones] Ask what he makes of something.'),
        say('testimony', '[30 Spirit Stones] Buy testimony against a rival.', [], 'testimony', { enableIf: stones(TESTIMONY_PRICE) }),
        say('scale', `[${SCALE_PRICE} Spirit Stones] Ask about the cold "river scale" under the cloth.`, [pay(SCALE_PRICE), { kind: 'clue', clue: 'clue.silver_scale' }], 'scale', {
          showIf: not({ kind: 'clue_known', clue: 'clue.silver_scale' }),
          enableIf: stones(SCALE_PRICE),
        }),
        say('deliver', 'Deliver Hua Yue’s sealed note.', [{ kind: 'take_item', item: 'item.key_sealed_note', qty: 1 }, goTo(MOON, 'accomplice')], 'delivered', {
          showIf: all(at(MOON, 'sworn'), { kind: 'has_item', item: 'item.key_sealed_note' }),
        }),
        say('sell_note', 'Sell Hua Yue’s sealed note to him, unopened.', [goTo(MOON, 'oath_broken')], 'note_sold', {
          showIf: all(at(MOON, 'sworn'), { kind: 'has_item', item: 'item.key_sealed_note' }),
        }),
        say('wager', '[10 Spirit Stones] Ask who bought the river-town duel.', [pay(10), goTo(THROWN, 'name')], 'wager', { showIf: at(THROWN, 'doubt'), enableIf: stones(10) }),
        say('slip', '[Social] Press him for the wager slip.', [goTo(THROWN, 'proof')], 'slip', {
          showIf: at(THROWN, 'name'),
          check: check('Lean on him', 'social_perception', 'willpower', 26, { intimidation: true }),
          fail: { effects: [attitude(FENG, -5)], next: 'slip_no' },
        }),
        say('buy_slip', '[25 Spirit Stones] Buy the wager slip.', [pay(25), goTo(THROWN, 'proof')], 'slip', { showIf: at(THROWN, 'name'), enableIf: stones(25) }),
        say('return_scroll', 'Have him sell the fragment back to its owners.', [goTo(SCROLL, 'returned')], 'returned', { showIf: at(SCROLL, 'hunted') }),
        say('marker', '[20 Spirit Stones] Pay off Ren Jiu’s marker.', [pay(20), goTo(RAT, 'debt_paid')], 'marker', { showIf: at(RAT, 'shared_bowl'), enableIf: stones(20) }),
        say('sell_ren', 'Sell him Ren Jiu’s hiding place.', [goTo(RAT, 'sold_out')], 'sold_ren', { showIf: at(RAT, 'stranger', 'shared_bowl', 'debt_paid') }),
        LEAVE,
      ], {
        scrutiny: tell('social', 55, 'He has already decided what you will pay. The limp is real; the smile is not.', 'He is pricing you while he talks.', 'A cheerful cripple with a good memory.'),
      }),
      testimony: node('testimony', FENG, 'Thirty stones, and Feng swears to what Feng saw. If Feng saw nothing, Feng swears anyway, and that is your risk. Whose name?', [
        ...RIVAL_NAMES.map(([rival, text]) => testimony(rival, text)),
        say('none', 'No one, after all.'),
      ]),
      sold_word: node('sold_word', FENG, 'It is written down at my corner. Lay it before a judge when you like. Feng never forgets a customer.', []),
      delivered: node('delivered', FENG, 'Plum-blossom wax. Hua Yue’s. Feng will see it gets where it is going. She left twenty stones for the runner.', []),
      note_sold: node('note_sold', FENG, 'Forty stones for a letter you never read. You will go far, little brother. Not up, but far.', []),
      wager: node('wager', FENG, 'A Stewardry runner placed the river-town bet. Big silver, the night before. A runner leaves slips; a runner always leaves slips.', []),
      slip: node('slip', FENG, 'Here. Feng was never fond of that runner. Remember who gave it to you.', []),
      slip_no: node('slip_no', FENG, 'Feng does not lean, little brother. Feng is leaned upon, and charges for it.', []),
      returned: node('returned', FENG, 'Done. They paid well and asked no questions about you. Feng told them you were dead. You are welcome.', []),
      marker: node('marker', FENG, 'The rat’s marker. Paid. Odd thing to spend stones on, a rat.', []),
      scale: node('scale', FENG, 'Fished from the pool under the old steps, they say. Cold as the moon. Hold it when your hand wants to shake; Feng does.', []),
      sold_ren: node('sold_ren', FENG, 'The culvert under the east bridge. Thirty stones. Feng is sure that is the last time anyone hears of it.', []),
    },
  },
  {
    id: 'dlg.sweeper_bai',
    npc: BAI,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', BAI, 'Leaves come down, I sweep them up. The steps remember every foot. Yours too.', [
        say('steps', 'Ask about the Jade Steps.', [], 'steps'),
        // The lament, for a friend at Dawn (attitude ≥ 10), or for a fellow sweeper once (docs/04 §8.1).
        say('lament', 'Ask what the ninth landing remembers.', [{ kind: 'clue', clue: 'clue.sweepers_lament' }], 'lament', {
          showIf: all(DAWN, { kind: 'attitude_at_least', npc: BAI, value: 10 }, not({ kind: 'clue_known', clue: 'clue.sweepers_lament' })),
        }),
        say('sweep', 'Take up the spare broom and sweep beside him.', [{ kind: 'set_flag', flag: SWEPT }, attitude(BAI, 5), { kind: 'clue', clue: 'clue.sweepers_lament' }], 'lament', {
          showIf: all(DAWN, not(flag(SWEPT))),
        }),
        say('hunter', 'Ask about the stranger with needle-calluses.', [], 'hunter', { showIf: at(SCROLL, 'hunted') }),
        LEAVE,
      ]),
      lament: node(
        'lament',
        BAI,
        'Three hundred years I’ve swept these steps. The ninth landing weeps on nights the moon is fat and the sky is clean. Do not go and look. Everybody goes and looks.',
        [LEAVE],
      ),
      steps: node('steps', BAI, 'Ninety-nine. Climb them on your legs, not your pride. The last ten you hold, like a breath. Heart Demons are heavy on stairs.', [LEAVE]),
      hunter: node('hunter', BAI, 'Waits by the back alley after dark, eating my leaves. Go and see him, or go and hide. Both are honest.', [
        say('meet', 'Go and meet him.', [{ kind: 'start_battle', encounter: 'enc.scroll_hunter' }]),
        LEAVE,
      ]),
    },
  },
  {
    id: 'dlg.examiner_yan',
    npc: YAN,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', YAN, 'Ninety-nine steps. I have watched a thousand disciples climb them. The steps do not lie, and neither will the ledgers.', [
        say('rules', 'Ask how the Assessment is judged.', [], 'rules'),
        say('ledger', 'Lay Steward Pang’s second ledger before her.', [goTo(LEDGER, 'exposed')], 'ledger', {
          showIf: all(at(LEDGER, 'evidence'), { kind: 'has_item', item: 'item.key_second_ledger' }),
          check: check('Make the charge stick', 'social_perception', 'willpower', 30),
          fail: { effects: [goTo(LEDGER, 'buried'), { kind: 'standing', faction: 'stewardry', delta: -30 }], next: 'dismissed' },
        }),
        LEAVE,
      ]),
      rules: node(
        'rules',
        YAN,
        'At dawn, the ledgers: forged merit is voided and fined. Then the steps, three marks each, and I read your foundation at the top. In the afternoon, eight of you duel; a win is a hundred and fifty. Your layer counts forty. An official’s word, a hundred. Three seats. That is all.',
        [LEAVE],
      ),
      ledger: node('ledger', YAN, 'Thank you. I will be auditing the Stewardry myself this year. Go and cultivate; you have done enough clerking.', []),
      dismissed: node('dismissed', YAN, 'This is a list of names and numbers, disciple. So is every ledger. Bring me a reason, not a grudge.', []),
    },
  },
];
