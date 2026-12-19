/**
 * @module data/dialoguesHall
 * The sect officials' trees (docs/06 §5–§6): Steward Pang, Instructor Kuang,
 * Pill Master Ouyang, Physician Su and Elder Wen. Choices that end with
 * `trade`, `appraise` or `treat` close the conversation and the UI opens that
 * service. Each official leader can be asked for an endorsement at standing 60
 * (core/narrative/endorsements.ts). Node effects are idempotent.
 */
import type { DialogueChoice, DialogueTree, Faction, NpcId } from '../core/schema/index.ts';
import { ALWAYS, LEAVE, all, at, attitude, check, flag, goTo, node, not, pay, say, standing, stones, tell, unstarted } from './narrativeKit.ts';

const LEDGER = 'quest.ledger_of_lies';
const SPIKED = 'quest.spiked_blade';
const HARVEST = 'quest.bitter_harvest';
const CANON = 'quest.false_canon';
const RECIPE = 'quest.masters_last_recipe';
const SCROLL = 'quest.whose_scroll';
const BRANCH = 'quest.blood_of_the_branch';

/** Ask a leader for their word at the Assessment (enabled at standing 60). */
export function endorseChoice(faction: Faction, text: string): DialogueChoice {
  return say('endorse', text, [{ kind: 'set_flag', flag: `flag.endorsed_${faction}` }], 'endorsed', {
    showIf: not(flag(`flag.endorsed_${faction}`)),
    enableIf: standing(faction, 60),
  });
}

/** Labour for an official's favor: the choice spends the slot. */
function favorWork(id: string, text: string, npc: NpcId, c: ReturnType<typeof check>, gain: DialogueChoice['effects'], next: string, failNext: string): DialogueChoice {
  return say(id, text, [{ kind: 'consume_slot', reason: text }, { kind: 'favor', npc, delta: 1 }, ...gain], next, {
    check: c,
    fail: { effects: [{ kind: 'consume_slot', reason: text }, attitude(npc, -2)], next: failNext },
  });
}

const PANG: NpcId = 'npc.steward_pang';
const KUANG: NpcId = 'npc.instructor_kuang';
const OUYANG: NpcId = 'npc.pill_master_ouyang';
const SU: NpcId = 'npc.physician_su';
const WEN: NpcId = 'npc.elder_wen';

export const HALL_DIALOGUES: readonly DialogueTree[] = [
  {
    id: 'dlg.steward_pang',
    npc: PANG,
    entries: [
      { when: at(LEDGER, 'evidence'), node: 'confront' },
      { when: ALWAYS, node: 'greet' },
    ],
    nodes: {
      greet: node('greet', PANG, 'Merit is earned, disciple. Or… arranged. Which are you here for?', [
        say('trade', 'Show me the Hall’s counter.'),
        say('chores', 'What needs doing?', [], 'chores'),
        say(
          'arrange',
          '[50 Spirit Stones] I would like my merit… arranged.',
          [pay(50), { kind: 'merit', delta: 80, reason: 'ledger adjustment', falsified: true }, { kind: 'fate_tag', tag: 'fate.ledger_buyer' }],
          'arranged',
          { enableIf: stones(50) },
        ),
        say('lift', '[Subterfuge] Lift the second ledger while he counts.', [goTo(LEDGER, 'evidence')], 'lifted', {
          showIf: at(LEDGER, 'suspected'),
          check: check('Lift the ledger', 'subterfuge', 'agility', 50),
          fail: { effects: [attitude(PANG, -10), { kind: 'merit', delta: -10, reason: 'caught in the Steward’s drawer' }], next: 'caught' },
        }),
        say('compare', '[Social] Read your copy of the books back to him, figure by figure.', [goTo(LEDGER, 'evidence')], 'compared', {
          showIf: all(at(LEDGER, 'suspected'), flag('flag.copied_ledgers')),
          check: check('Catch the second set of figures', 'social_perception', 'comprehension', 55),
          fail: { effects: [], next: 'stonewalled' },
        }),
        say('favor', 'Call in a favor: one clean line in the ledger.', [{ kind: 'favor', npc: PANG, delta: -1 }, { kind: 'merit', delta: 30, reason: 'a Steward’s correction' }], 'corrected', {
          showIf: { kind: 'favor_at_least', npc: PANG, value: 1 },
        }),
        endorseChoice('stewardry', 'Ask the Steward to speak for you at the Assessment.'),
        LEAVE,
      ], {
        scrutiny: tell(
          'social',
          40,
          'His thumb brushes the ledger’s spine every time he says “earned”. He keeps a second book.',
          'He is too relaxed for a man who counts other people’s futures.',
          'A tired functionary, nothing more.',
          [goTo(LEDGER, 'suspected')],
        ),
      }),
      chores: node('chores', PANG, 'The board by the door. Sweeping, copying, carrying. Merit for sweat, at the posted rates. The rates are fair. Mostly.', [LEAVE]),
      arranged: node('arranged', PANG, 'Ink is such a forgiving substance. Mind the audit on the thirtieth.', []),
      corrected: node('corrected', PANG, 'There. You were always diligent; it says so here. We are even by one.', []),
      lifted: node('lifted', 'narrator', 'The ledger is in your sleeve before he finishes the column. It is heavier than it looks.', []),
      compared: node('compared', PANG, '…Where did you get these figures. No. Do not tell me. Take the book and get out of my hall.', []),
      caught: node('caught', PANG, 'Your hand is in my drawer, disciple. Take it out, and ten merit with it.', []),
      stonewalled: node('stonewalled', PANG, 'Numbers are hard for the young. Go and practise them somewhere else.', []),
      endorsed: node('endorsed', PANG, 'The Stewardry remembers its friends. On the thirtieth, so will the Examiner.', []),
      confront: node('confront', 'player', 'I have your second ledger, Steward.', [
        say('expose', 'Take it to the Examiner.', [goTo(LEDGER, 'exposed')], 'exposed', {
          check: check('Make the charge stick', 'social_perception', 'willpower', 55),
          fail: { effects: [goTo(LEDGER, 'buried'), { kind: 'standing', faction: 'stewardry', delta: -30 }], next: 'buried' },
        }),
        say('extort', 'Perhaps we can both keep a secret. For a price.', [goTo(LEDGER, 'extorted')], 'extorted'),
        say('join', '[50 Spirit Stones] Burn it. And arrange my page while the brazier is lit.', [pay(50), goTo(LEDGER, 'complicit')], 'arranged', { enableIf: stones(50) }),
        say('later', 'Not yet.'),
      ]),
      exposed: node('exposed', 'narrator', 'Examiner Yan reads the ledger without expression, and then, slowly, with one.', []),
      buried: node('buried', PANG, 'A forgery, Examiner. The disciple has been very busy. Shall I send for the brazier?', []),
      extorted: node('extorted', PANG, 'Three favors. Not four. You will find I have a long memory and a short temper.', []),
    },
  },
  {
    id: 'dlg.instructor_kuang',
    npc: KUANG,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', KUANG, 'Feet wider. No, wider. You want to spar, you sign the book. You want my eye on a blade, it costs ten stones.', [
        say('appraise', '[10 Spirit Stones] Have him look over a blade.'),
        say('drill', 'Drill with the recruits until the gong (spends the slot).', [
          { kind: 'consume_slot', reason: 'drilled with the recruits' },
          { kind: 'standing', faction: 'martial_hall', delta: 3 },
          { kind: 'skill_xp', skill: 'martial_insight', amount: 4 },
        ]),
        say('peg', 'Ask who uses the third peg.', [goTo(SPIKED, 'marked')], 'peg_named', {
          showIf: at(SPIKED, 'overheard'),
          check: check('Get a straight answer', 'martial_insight', 'agility', 40),
          fail: { effects: [], next: 'peg_shrug' },
        }),
        say('report', '[Martial] Show him the oil on the third peg.', [goTo(SPIKED, 'reported')], 'reported', {
          showIf: at(SPIKED, 'marked'),
          check: check('Show him the oiled peg', 'martial_insight', 'agility', 50),
          fail: { effects: [attitude(KUANG, -5)], next: 'not_enough' },
        }),
        endorseChoice('martial_hall', 'Ask him to stand for you before the Examiner.'),
        LEAVE,
      ]),
      peg_named: node('peg_named', KUANG, 'Zhao Tiehan. Third peg is his. Why. No: do not tell me. Bring me something I can break.', []),
      peg_shrug: node('peg_shrug', KUANG, 'Pegs are pegs. Go and drill.', []),
      reported: node('reported', KUANG, 'One night. That is all it took. Go away before I remember you knew first.', []),
      not_enough: node('not_enough', KUANG, 'Oil is oil. Bring me a hand, not a smell.', []),
      endorsed: node('endorsed', KUANG, 'You fight honestly and lose gracefully. That is rarer than talent. I will say so.', []),
    },
  },
  {
    id: 'dlg.pill_master_ouyang',
    npc: OUYANG,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', OUYANG, 'Touch nothing that is smoking. If you want a pill judged, set it on the table and a favor beside it. If you want incense, there is incense.', [
        say('trade', 'Browse the Pavilion counter.'),
        say('appraise', '[1 favor] Set a pill on her table.', [], null, { enableIf: { kind: 'favor_at_least', npc: OUYANG, value: 1 } }),
        favorWork('grind', 'Grind cinnabar for her until the light goes (spends the slot).', OUYANG, check('Grind it fine', 'alchemy', 'spirit', 30), [{ kind: 'skill_xp', skill: 'alchemy', amount: 3 }], 'ground', 'spilled'),
        say('chalk', '[Alchemy] Show her the chalk from Mo Xianling’s stall.', [goTo(HARVEST, 'confirmed')], 'chalk_yes', {
          showIf: at(HARVEST, 'grey_chalk'),
          check: check('Make her see it', 'alchemy', 'spirit', 45),
          fail: { effects: [], next: 'chalk_no' },
        }),
        say('name_mo', 'Name Mo Xianling before the Pavilion.', [goTo(HARVEST, 'exposed')], 'mo_named', { showIf: at(HARVEST, 'confirmed') }),
        say('master', 'Ask about your master’s last batch.', [goTo(RECIPE, 'heard')], 'master', { showIf: at(RECIPE, 'grief') }),
        say('receipt', 'Lay Auntie Rong’s receipt on her table.', [goTo(RECIPE, 'cleared')], 'cleared', {
          showIf: all(at(RECIPE, 'proof'), { kind: 'has_item', item: 'item.key_rong_receipt' }),
        }),
        endorseChoice('pill_pavilion', 'Ask her to vouch for your foundation at the Assessment.'),
        LEAVE,
      ]),
      ground: node('ground', OUYANG, 'Fine enough to breathe. I owe you an hour. Do not make me regret paying it.', []),
      spilled: node('spilled', OUYANG, 'You have ground half of it into the floor. Go. Wash your hands twice.', []),
      chalk_yes: node('chalk_yes', OUYANG, '…Quarry chalk. In my garden. Say nothing to anyone yet. I will remember who brought it.', []),
      chalk_no: node('chalk_no', OUYANG, 'Dust is dust, disciple. Bring me something better than dust.', []),
      mo_named: node('mo_named', OUYANG, 'Then it is said, and cannot be unsaid. Her stall closes tonight.', []),
      master: node('master', OUYANG, 'He did not make it. The pill that killed the magistrate shone like a mirror; his never did. Mirror pills come up from the Black Market. I said so, once. No one wrote it down.', []),
      cleared: node('cleared', OUYANG, 'Twelve. Six months before. …I will burn incense for him tonight. Sit. There is tea.', []),
      endorsed: node('endorsed', OUYANG, 'Your foundation is clean and your hands are steady. I will tell Yan Shuang so, and she will check.', []),
    },
  },
  {
    id: 'dlg.physician_su',
    npc: SU,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', SU, 'Sit. Show me where it hurts, and do not tell me it was a training accident unless it was.', [
        say('treat', 'Have her look at your injuries.'),
        say('needles', 'Ask about the needle wounds she has been stitching.', [goTo(SPIKED, 'overheard')], 'needles', { showIf: unstarted(SPIKED) }),
        say('residue', 'Ask what she makes of a body raised on residue.', [attitude(SU, 5)], 'residue', {
          showIf: all({ kind: 'origin', origin: 'origin.pill_poisoned_orphan' }, not(flag('flag.su_examined'))),
        }),
        LEAVE,
      ]),
      needles: node('needles', SU, 'Practice blades, all of them, all from the Martial Grounds. Practice blades do not carry venom. Someone is oiling them.', []),
      residue: node('residue', SU, 'Your liver is a rumour and your blood is a ledger of other men’s mistakes. You will survive one more collapse than you should. Do not count on two.', [], {
        effects: [{ kind: 'set_flag', flag: 'flag.su_examined' }],
      }),
    },
  },
  {
    id: 'dlg.elder_wen',
    npc: WEN,
    entries: [{ when: ALWAYS, node: 'greet' }],
    nodes: {
      greet: node('greet', WEN, 'A manual is a conversation with the dead. Make sure the dead are the ones speaking.', [
        say('appraise', '[1 favor] Ask him to read a manual for you.', [], null, { enableIf: { kind: 'favor_at_least', npc: WEN, value: 1 } }),
        favorWork('copy', 'Copy a page for the Pavilion (spends the slot).', WEN, check('Copy it clean', 'scripture_insight', 'comprehension', 30), [{ kind: 'standing', faction: 'scripture_pavilion', delta: 2 }], 'copied', 'blotted'),
        say('verse', '[Scripture] Ask him to compare the Pavilion copy with the original.', [goTo(CANON, 'fresh_ink')], 'fresh_ink', {
          showIf: at(CANON, 'seventh_verse'),
          check: check('Find the newer ink', 'scripture_insight', 'comprehension', 45),
          fail: { effects: [], next: 'same_ink' },
        }),
        say('gu', 'Name the copyist.', [goTo(CANON, 'pupil')], 'pupil', { showIf: at(CANON, 'fresh_ink') }),
        say('fragment', '[Scripture] Show him the nameless fragment.', [goTo(SCROLL, 'read')], 'fragment', {
          showIf: at(SCROLL, 'stolen'),
          check: check('Make sense of it', 'scripture_insight', 'comprehension', 40),
          fail: { effects: [], next: 'fragment_no' },
        }),
        say('seal', '[Scripture] Ask him to compare your father’s seal with the one Qiuye holds.', [goTo(BRANCH, 'reckoning')], 'seal_true', {
          showIf: at(BRANCH, 'offer'),
          check: check('Prove the forgery', 'scripture_insight', 'comprehension', 55),
          fail: { effects: [goTo(BRANCH, 'disowned')], next: 'seal_lost' },
        }),
        endorseChoice('scripture_pavilion', 'Ask him to put your name in his letter to the Examiner.'),
        LEAVE,
      ]),
      copied: node('copied', WEN, 'A clean hand. I owe you an hour of my eyes. Spend it wisely; I am old.', []),
      blotted: node('blotted', WEN, 'You have improved the text in three places. That is three too many. Go.', []),
      fresh_ink: node('fresh_ink', WEN, 'The seventh verse is newer than its paper. Someone has sent Qi down the wrong channel and charged the Pavilion for the ink.', []),
      same_ink: node('same_ink', WEN, 'Old ink, old paper. Perhaps you are wrong. Perhaps you are early.', []),
      pupil: node('pupil', WEN, 'Gu Shen. Of course. The neatest hand in the Pavilion. Neatness was always his only virtue.', []),
      fragment: node('fragment', WEN, 'Whoever wrote this drowned. Do not ask me how I know. Keep it close, and keep it quiet.', []),
      fragment_no: node('fragment_no', WEN, 'A water stain with opinions. Come back when you can read it.', []),
      seal_true: node('seal_true', WEN, 'No nick in the lower stroke. The main branch has been sealing with a copy for nine years. I will write to the clan.', []),
      seal_lost: node('seal_lost', WEN, 'I cannot swear to it. And I am afraid someone has already sworn to the opposite.', []),
      endorsed: node('endorsed', WEN, 'You read what is on the page, not what you wish were there. I will write that down.', []),
    },
  },
];
