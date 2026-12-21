/**
 * @module core/samsara/epitaph
 * The line the Wheel carves for a finished life (docs/06 §8.5): "Here lies Lan
 * Mei, who bought eighty merit and was caught for it. Day 30, Dawn." Pure and
 * deterministic: the same final run always reads the same. One clause says how
 * the life ended; an optional epithet before it says what it was remembered
 * for (the Drowned Moon, a Fate tag, the sparring ring).
 */
import { dayOf, timeSlotOf } from '../calendar/time.ts';
import type { ContentDB, RunSaveState, TimeSlot } from '../schema/index.ts';
import { RING_CHAMPION_SPARS, stepsClimbed } from './triggers.ts';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 0–999 in words ("eighty", "one hundred and five"); larger numbers stay digits. */
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${numberWords(rest)}` : ''}`;
}

const SLOT_WORD: Readonly<Record<TimeSlot, string>> = { dawn: 'Dawn', morning: 'Morning', afternoon: 'Afternoon', night: 'Night' };

/** What the life was remembered for, or null. */
function epithet(run: RunSaveState, content: ContentDB): string | null {
  for (const def of content.qiyu.all) {
    const status = run.world.qiyu[def.id];
    if (status === 'succeeded') return 'heir of the drowned moon';
    if (status === 'failed') return 'refused by the drowned moon';
  }
  const tags = run.character.fateTags;
  if (tags.includes('fate.whistleblower')) return 'who named the Stewardry’s thieves';
  if (tags.includes('fate.rats_friend')) return 'friend of the Ninth Rat';
  if (tags.includes('fate.ruthless')) return 'feared on the lower steps';
  if (run.stats.sparsWon >= RING_CHAMPION_SPARS) return 'champion of the sparring ring';
  return null;
}

/** How the life ended, as a clause after "who". */
function ending(run: RunSaveState, content: ContentDB): string {
  const end = run.ended;
  const steps = stepsClimbed(run);
  const a = run.character.afflictions;
  switch (end?.kind) {
    case 'promoted':
      return `who climbed ${numberWords(steps)} steps and took a seat in the Inner Sect`;
    case 'expelled':
      return run.merit.falsified > 0 ? `who bought ${numberWords(run.merit.falsified)} merit and was caught for it` : 'who was struck from the rolls';
    case 'killed':
      return run.deeds.includes('ambush_death') ? 'who walked into a hired ambush and did not walk out' : 'who met a stronger blade';
    case 'crippled':
      if (run.deeds.includes('toxic_death')) return 'who trusted the pills one swallow too far';
      if (a.qiDeviation >= (content.setbacks.find('qi_deviation')?.fatalAt ?? Infinity)) return 'whose qi turned against its own channels';
      return 'whose body broke before the month did';
    case 'missed_cutoff':
      if (run.character.cultivation.layer < content.assessment.minLayer)
        return `who never reached Layer ${numberWords(content.assessment.minLayer)} before the bell`;
      return `who climbed ${numberWords(steps)} steps and watched three others take the seats`;
    case 'abandoned':
      return 'who set down the broom and walked away';
    default:
      return 'who is still sweeping the Jade Steps';
  }
}

export function epitaph(run: RunSaveState, content: ContentDB): string {
  const name = run.character.name.trim() || 'a nameless disciple';
  const slot = run.ended?.slot ?? run.calendar.slot;
  const title = epithet(run, content);
  return `Here lies ${name}, ${title ? `${title}, ` : ''}${ending(run, content)}. Day ${dayOf(slot)}, ${SLOT_WORD[timeSlotOf(slot)]}.`;
}
