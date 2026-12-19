/**
 * @module core/scrutiny/lines
 * Fixed scrutiny text (docs/06 §4.2). A deceived look and a look at something
 * genuinely clean show the SAME line for the domain, so the text never tells
 * the two apart (the Perception Firewall applies to prose as well as fields).
 */
import type { AppraisalVerdict, ScrutinyDomain } from '../schema/index.ts';

/** What a clean thing, or a deceived look, shows. */
export const NOTHING_AMISS: Readonly<Record<ScrutinyDomain, string>> = {
  alchemical: 'Colour, smell and grain are all as they should be.',
  scriptural: 'The strokes run true; nothing in the text catches your eye.',
  martial: 'Honest, balanced work. Nothing about it worries you.',
  social: 'Nothing here seems out of place.',
  talismanic: 'The seal lines are unbroken and the ink lies calm.',
};

/** The domain a site without its own check is read in. */
export const SITE_DOMAIN: ScrutinyDomain = 'social';

/** What a paid appraiser says (their tells and suspicions follow on the item itself). */
export function appraiserLine(name: string, verdict: AppraisalVerdict): string {
  switch (verdict) {
    case 'genuine':
      return `${name} hands it back. "It is what it claims to be."`;
    case 'suspicious':
      return `${name} frowns. "Something is off. I would not trust it."`;
    case 'flawed':
      return `${name} sets it down hard. "Flawed. Look here."`;
  }
}
