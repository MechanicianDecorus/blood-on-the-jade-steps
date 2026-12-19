/**
 * @module engine/assets/sprites/props
 * Every prop sprite (docs/02 §3.1 step 6); the Asset Manifest maps prop keys
 * used by zone data onto these.
 */
import type { PixelArtDef } from '../../schema.ts';
import { ARENA_PROP_ART } from './arena.ts';
import { FURNITURE_ART } from './furniture.ts';
import { LIGHT_PROP_ART } from './lights.ts';
import { SECT_PROP_ART } from './sect.ts';
import { YARD_ART } from './yard.ts';

export const PROP_ART: readonly PixelArtDef[] = [...LIGHT_PROP_ART, ...FURNITURE_ART, ...YARD_ART, ...ARENA_PROP_ART, ...SECT_PROP_ART];
