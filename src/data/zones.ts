/**
 * @module data/zones
 * The eight zones of the Outer Sect (docs/03 §7), one file each under
 * src/data/zones/. Each map is a pair of text grids (legend keys over height
 * digits) checked by core/world/zoneValidate.ts: legal rows, climbable steps,
 * everything reachable from the spawn, exits that lead somewhere and back.
 *
 * Order matters: the first zone is where a new run starts (createRun).
 */
import type { ZoneDef } from '../core/schema/index.ts';
import { BLACK_MARKET } from './zones/blackMarket.ts';
import { CONTRIBUTION_HALL } from './zones/contributionHall.ts';
import { OUTER_COURTYARD } from './zones/courtyard.ts';
import { BAMBOO_DORMITORIES } from './zones/dormitories.ts';
import { HERB_GARDEN } from './zones/herbGarden.ts';
import { MARTIAL_GROUNDS } from './zones/martialGrounds.ts';
import { MOUNTAIN_GATE } from './zones/mountainGate.ts';
import { SCRIPTURE_PAVILION } from './zones/scripturePavilion.ts';

export {
  BAMBOO_DORMITORIES,
  BLACK_MARKET,
  CONTRIBUTION_HALL,
  HERB_GARDEN,
  MARTIAL_GROUNDS,
  MOUNTAIN_GATE,
  OUTER_COURTYARD,
  SCRIPTURE_PAVILION,
};

export const ZONES: readonly ZoneDef[] = [
  BAMBOO_DORMITORIES,
  OUTER_COURTYARD,
  MARTIAL_GROUNDS,
  HERB_GARDEN,
  SCRIPTURE_PAVILION,
  CONTRIBUTION_HALL,
  BLACK_MARKET,
  MOUNTAIN_GATE,
];
