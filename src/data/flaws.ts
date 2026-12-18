/**
 * @module data/flaws
 * Hidden flaws (docs/06 §4.1): the truth a ware, a weapon or a copy hides until
 * scrutiny or an appraiser sees it. Market stock tables (data/merchants.ts)
 * and the sabotage methods (data/sabotage.ts) draw from these pools. The first
 * three are the M0 samples (heavy metal, inverted meridian, poison needle).
 */
import type { HiddenFlaw } from '../core/schema/index.ts';

export const FLAW_HEAVY_METAL: HiddenFlaw = {
  kind: 'heavy_metal',
  domain: 'alchemical',
  concealment: 45,
  severity: 2,
  consequences: [{ kind: 'setback', setback: 'pill_toxicity', amount: 25, cause: 'cinnabar-laced pill' }],
  tell: 'A faint mirror-sheen of cinnabar under the coating — mercury salts.',
  suspicion: 'The coating is a shade too glossy.',
};

export const FLAW_INVERTED_MERIDIAN: HiddenFlaw = {
  kind: 'inverted_meridian',
  domain: 'scriptural',
  concealment: 55,
  severity: 3,
  consequences: [
    { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'studied an inverted meridian line' },
    { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'liver', cause: 'reversed circulation' },
  ],
  tell: 'Verse seven routes Qi up the Liver channel — the authentic canon sends it down.',
  suspicion: 'The ink of the seventh verse is fresher than the rest.',
};

export const FLAW_POISON_NEEDLE: HiddenFlaw = {
  kind: 'poison_needle',
  domain: 'martial',
  concealment: 50,
  severity: 2,
  consequences: [
    { kind: 'setback', setback: 'injury', amount: 1, cause: 'needle hidden in the sparring hilt' },
    { kind: 'setback', setback: 'pill_toxicity', amount: 15, cause: 'needle venom' },
  ],
  tell: 'A hair-thin needle glints in the hilt wrapping, tip blackened.',
  suspicion: 'The hilt wrapping has been re-tied by someone else’s hand.',
};

export const FLAW_ROTTEN_BINDER: HiddenFlaw = {
  kind: 'rotten_binder',
  domain: 'alchemical',
  concealment: 40,
  severity: 1,
  consequences: [{ kind: 'setback', setback: 'pill_toxicity', amount: 15, cause: 'a binder gone to rot' }],
  tell: 'The binding paste has soured: a vinegar edge under the herb smell.',
  suspicion: 'It smells faintly wrong, like a kitchen at the end of summer.',
};

export const FLAW_ADULTERANT: HiddenFlaw = {
  kind: 'adulterant',
  domain: 'alchemical',
  concealment: 35,
  severity: 1,
  consequences: [{ kind: 'setback', setback: 'pill_toxicity', amount: 10, cause: 'chalk and dyed sawdust' }],
  tell: 'Chalk dust in the creases: half of this is filler, dyed to match.',
  suspicion: 'It is lighter than it should be.',
};

export const FLAW_FIRE_POISON: HiddenFlaw = {
  kind: 'fire_poison',
  domain: 'alchemical',
  concealment: 55,
  severity: 2,
  consequences: [
    { kind: 'setback', setback: 'pill_toxicity', amount: 20, cause: 'fire poison left in the pill' },
    { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'heart', cause: 'fire poison' },
  ],
  tell: 'A hairline of red where the furnace fire was never drawn out: fire poison.',
  suspicion: 'It is warm in the palm long after it should have cooled.',
};

export const FLAW_MISSING_VERSE: HiddenFlaw = {
  kind: 'missing_verse',
  domain: 'scriptural',
  concealment: 45,
  severity: 2,
  consequences: [{ kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'a verse the copyist skipped' }],
  tell: 'The count of breaths jumps from nine to eleven: a verse is missing.',
  suspicion: 'The rhythm of the text stumbles in the middle chapters.',
};

export const FLAW_TAMPERED_LINE: HiddenFlaw = {
  kind: 'tampered_line',
  domain: 'scriptural',
  concealment: 50,
  severity: 2,
  consequences: [{ kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'lung', cause: 'a line rewritten to harm' }],
  tell: 'One line has been scraped and rewritten: the breath now turns into the Lung channel, not out of it.',
  suspicion: 'One page is smoother than the others, as if scraped.',
};

export const FLAW_WEAKENED_BLADE: HiddenFlaw = {
  kind: 'weakened_blade',
  domain: 'martial',
  concealment: 40,
  severity: 1,
  consequences: [{ kind: 'setback', setback: 'injury', amount: 1, cause: 'the blade snapped at the tang' }],
  tell: 'A filed notch under the guard: it will snap at the first hard parry.',
  suspicion: 'It rings a half-tone flat when tapped.',
};

export const FLAW_FORGED_SEAL: HiddenFlaw = {
  kind: 'forged_seal',
  domain: 'talismanic',
  concealment: 45,
  severity: 1,
  consequences: [{ kind: 'setback', setback: 'injury', amount: 1, cause: 'a forged talisman burst in the hand' }],
  tell: 'The vermilion seal is painted, not pressed: the talisman will burst, not burn.',
  suspicion: 'The seal looks too fresh for paper this old.',
};

export const FLAW_CURSED_SEAL: HiddenFlaw = {
  kind: 'cursed_seal',
  domain: 'talismanic',
  concealment: 60,
  severity: 3,
  consequences: [{ kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'a curse folded into the seal' }],
  tell: 'Inside the fold, a second seal faces backwards: a curse on whoever burns it.',
  suspicion: 'The paper is cold, and stays cold.',
};

/** Pools the market tables draw from, by what the ware is. */
export const PILL_FLAWS: readonly HiddenFlaw[] = [FLAW_HEAVY_METAL, FLAW_ROTTEN_BINDER, FLAW_FIRE_POISON, FLAW_ADULTERANT];
export const HERB_FLAWS: readonly HiddenFlaw[] = [FLAW_ROTTEN_BINDER, FLAW_ADULTERANT];
export const MANUAL_FLAWS: readonly HiddenFlaw[] = [FLAW_INVERTED_MERIDIAN, FLAW_MISSING_VERSE, FLAW_TAMPERED_LINE];
export const WEAPON_FLAWS: readonly HiddenFlaw[] = [FLAW_WEAKENED_BLADE, FLAW_POISON_NEEDLE];
export const TALISMAN_FLAWS: readonly HiddenFlaw[] = [FLAW_FORGED_SEAL, FLAW_CURSED_SEAL];
