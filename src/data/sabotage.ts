/**
 * @module data/sabotage
 * The seven sabotage methods (docs/03 §5.3): where each trace lies, how the
 * disciple can find it (a look at the site, an eavesdrop in its zone, or the
 * ledger-copying chore), the flaws planted and what each does to a rival.
 *
 * `caught` is the chance the sect catches the actor in the act, an exposure
 * without the disciple. Tuned by tools/balance.ts against the §5.5 bands:
 * a rival is expelled in about 15–30% of seeds, none in more than 40%.
 */
import type { SabotageMethod, SabotageMethodDef } from '../core/schema/index.ts';
import { FLAW_HEAVY_METAL, FLAW_INVERTED_MERIDIAN, FLAW_POISON_NEEDLE, FLAW_ROTTEN_BINDER } from './flaws.ts';

export const SABOTAGE: Readonly<Record<SabotageMethod, SabotageMethodDef>> = {
  spike_blade: {
    method: 'spike_blade',
    name: 'Spiked Blade',
    site: 'obj.mg_weapon_rack',
    via: 'look',
    check: {
      domain: 'martial',
      concealment: 45,
      reveal: 'An oil smear on one rack peg, black at the edge: needle venom, wiped off in a hurry.',
      suspicion: 'One peg on the rack is cleaner than the others.',
      deceived: 'Practice blades, dust and the smell of whetstones.',
      onReveal: [],
      onSuspicion: [],
    },
    flaws: [FLAW_POISON_NEEDLE],
    caught: 0.03,
    vsRival: { injury: 1 },
  },
  adulterate_herbs: {
    method: 'adulterate_herbs',
    name: 'Adulterated Herbs',
    site: 'obj.hg_herb_beds',
    via: 'look',
    check: {
      domain: 'alchemical',
      concealment: 40,
      reveal: 'Grey, chalky soil turned into one bed: it is not from this garden. Someone has salted the roots.',
      suspicion: 'One bed has been dug over, though it is not weeding day.',
      deceived: 'Rows of herbs, the gurgle of the channel. Nothing out of place.',
      onReveal: [],
      onSuspicion: [],
    },
    flaws: [FLAW_ROTTEN_BINDER, FLAW_HEAVY_METAL],
    uses: 2,
    days: 3,
    caught: 0.03,
    vsRival: { progress: 30 },
  },
  doctor_manual: {
    method: 'doctor_manual',
    name: 'Doctored Manual',
    site: 'obj.sp_shelves',
    via: 'look',
    check: {
      domain: 'scriptural',
      concealment: 50,
      reveal: 'Fresh ink in an old margin, the brush pressed the way Gu Shen presses it: a verse rewritten.',
      suspicion: 'A copy on the shelf smells of new ink.',
      deceived: 'The shelves, the dust, the quiet.',
      onReveal: [],
      onSuspicion: [],
    },
    flaws: [FLAW_INVERTED_MERIDIAN],
    uses: 1,
    days: 5,
    caught: 0.02,
    vsRival: { progress: 40 },
  },
  false_rumor: {
    method: 'false_rumor',
    name: 'False Rumour',
    site: 'obj.court_notice_board',
    via: 'eavesdrop',
    check: {
      domain: 'social',
      concealment: 35,
      reveal: 'The story has a beginning: the gossips all heard it from the same mouth.',
      suspicion: 'Everyone has heard it; nobody will say from whom.',
      deceived: 'Idle talk, the same as every day.',
      onReveal: [],
      onSuspicion: [],
    },
    standing: 8,
    caught: 0.02,
    vsRival: { merit: 15 },
  },
  ledger_forgery: {
    method: 'ledger_forgery',
    name: 'Forged Ledger Line',
    site: 'obj.ch_ledger_archive',
    via: 'chore',
    check: {
      domain: 'social',
      concealment: 55,
      reveal: 'A merit line in a second hand, the ink a day younger than the page: a forged entry.',
      suspicion: 'The totals add up. They add up a little too neatly.',
      deceived: 'Columns of merit, signed and sealed.',
      onReveal: [],
      onSuspicion: [],
    },
    falsified: [25, 35],
    caught: 0.04,
    vsRival: {},
  },
  bribe_appraiser: {
    method: 'bribe_appraiser',
    name: 'Bought Appraiser',
    site: 'obj.bm_rong_table',
    via: 'look',
    check: {
      domain: 'social',
      concealment: 50,
      reveal: 'A coin purse under the table cloth, knotted the way only one rival knots them.',
      suspicion: 'The appraiser’s eyes go to the table cloth before they go to you.',
      deceived: 'A loupe, a lamp, a patient smile.',
      onReveal: [],
      onSuspicion: [],
    },
    days: 3,
    cost: 20,
    caught: 0.03,
    vsRival: {},
  },
  hire_ambush: {
    method: 'hire_ambush',
    name: 'Hired Ambush',
    site: 'obj.bm_feng_corner',
    via: 'eavesdrop',
    check: {
      domain: 'social',
      concealment: 40,
      reveal: 'A thug brags over cheap wine: paid in advance to wait on the foothill trail for “the new one”.',
      suspicion: 'Someone at Feng’s corner has money tonight and is spending it loudly.',
      deceived: 'Dice, cheap wine, loud men.',
      onReveal: [],
      onSuspicion: [],
    },
    encounter: 'enc.alley_shakedown',
    uses: 1,
    days: 7,
    cost: 15,
    caught: 0.03,
    vsRival: { injury: 1 },
  },
};
