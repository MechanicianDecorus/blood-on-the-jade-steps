/**
 * @module ui/devRun
 * The M1 dev quick-start disciple (no creation screens until M6): the default
 * choices every e2e spec and the "Begin a run" button use.
 */
import type { CreationChoices } from '../core/schema/index.ts';

export function devCreation(seed: string): CreationChoices {
  return {
    name: 'Lin Yue',
    origin: 'origin.fallen_apothecary',
    root: 'root.dual',
    rootElements: ['water', 'wood'],
    attributeSpend: { constitution: 2, agility: 2, spirit: 2, comprehension: 2, willpower: 2 },
    traits: [],
    carriedEchoes: [],
    heirloom: null,
    seed,
  };
}
