/**
 * @module data/fateTags
 * Fate & Karma tags (docs/06 §2.6), earned in-run by choices (`fate_tag`
 * effects). They carry modifiers for the rest of the run, a polarity for the
 * meta karma, and sometimes an echo when the run ends (M7). Some work by rule:
 * Ledger Buyer raises the audit's catch chance (core/narrative/assessment.ts),
 * Ruthless turns a betrayal into a Heart Demon stack and Oathbreaker refuses
 * pacts (core/narrative/pacts.ts), the Ninth Rat's Friend counts as an
 * endorsement (core/narrative/endorsements.ts); Merciful opens Lame Feng's jobs.
 */
import type { FateTagDef } from '../core/schema/index.ts';

export const FATE_TAGS: readonly FateTagDef[] = [
  {
    id: 'fate.whistleblower',
    name: 'Whistleblower',
    description: 'You exposed sect corruption. The Stewardry remembers; so do the honest.',
    polarity: 'virtuous',
    modifiers: [{ target: { kind: 'standing_gain', faction: 'stewardry' }, op: 'mul', value: 0.5 }],
    echoOnRunEnd: 'echo.ledger_sight',
  },
  {
    id: 'fate.ledger_buyer',
    name: 'Ledger Buyer',
    description: 'You bought merit you did not earn. The ink is dry; the audit is not.',
    polarity: 'ruthless',
    modifiers: [],
  },
  {
    id: 'fate.ruthless',
    name: 'Ruthless',
    description: 'You have learned what people will pay to keep a secret. They have learned it about you.',
    polarity: 'ruthless',
    modifiers: [{ target: { kind: 'intimidation' }, op: 'add', value: 10 }],
    echoOnRunEnd: 'echo.cold_eyes',
  },
  {
    id: 'fate.merciful',
    name: 'Merciful',
    description: 'You let a beaten man walk away. The alleys noticed, which is not the same as approving.',
    polarity: 'virtuous',
    modifiers: [{ target: { kind: 'standing_gain', faction: 'gutter_lantern' }, op: 'mul', value: 1.25 }],
  },
  {
    id: 'fate.oathbreaker',
    name: 'Oathbreaker',
    description: 'You broke a sworn pact. No one on this mountain will swear another with you.',
    polarity: 'scar',
    modifiers: [],
  },
  {
    id: 'fate.rats_friend',
    name: 'Ninth Rat’s Friend',
    description: 'Ren Jiu calls you brother when he thinks you cannot hear. He will speak for you on the Jade Steps.',
    polarity: 'bond',
    modifiers: [],
    echoOnRunEnd: 'echo.rats_friend',
  },
];
