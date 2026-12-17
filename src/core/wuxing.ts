/**
 * @module core/wuxing
 * Wu Xing (五行) cycles and the elemental damage multiplier (docs/05 §3.4).
 * Variant elements behave as their parent element in both cycles.
 */
import {
  VARIANT_ELEMENTS,
  type AnyElement,
  type Element,
  type ElementTag,
  type VariantElement,
} from './schema/primitives.ts';

/** Generating (相生) cycle: wood → fire → earth → metal → water → wood. */
export const GENERATES: Readonly<Record<Element, Element>> = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
};

/** Overcoming (相克) cycle: wood ⊣ earth ⊣ water ⊣ fire ⊣ metal ⊣ wood. */
export const OVERCOMES: Readonly<Record<Element, Element>> = {
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
  metal: 'wood',
};

/** Lightning ← Wood (Zhen ☳ thunder), Ice ← Water, Venom ← Earth (swamp miasma). */
export const VARIANT_PARENT: Readonly<Record<VariantElement, Element>> = {
  lightning: 'wood',
  ice: 'water',
  venom: 'earth',
};

export const ELEMENT_ADVANTAGE = 1.25;
export const ELEMENT_DISADVANTAGE = 0.8;

export function isVariant(e: ElementTag): e is VariantElement {
  return (VARIANT_ELEMENTS as readonly string[]).includes(e);
}

export function baseElement(e: AnyElement): Element {
  return isVariant(e) ? VARIANT_PARENT[e] : e;
}

export function generates(a: ElementTag, b: ElementTag): boolean {
  if (a === 'none' || b === 'none') return false;
  return GENERATES[baseElement(a)] === baseElement(b);
}

export function overcomes(a: ElementTag, b: ElementTag): boolean {
  if (a === 'none' || b === 'none') return false;
  return OVERCOMES[baseElement(a)] === baseElement(b);
}

/**
 * Damage multiplier for an attack of `attacker` element against a defender of
 * `defender` element: 1.25 if attacker overcomes defender, 0.8 if defender
 * overcomes attacker, else 1.0. 'none' is always neutral.
 */
export function elementalMultiplier(attacker: ElementTag, defender: ElementTag): number {
  if (overcomes(attacker, defender)) return ELEMENT_ADVANTAGE;
  if (overcomes(defender, attacker)) return ELEMENT_DISADVANTAGE;
  return 1;
}
