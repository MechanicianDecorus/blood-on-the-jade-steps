/**
 * @module engine/assets/sprites
 * Every text-authored (TAPA) sprite, characters and props alike (docs/02 §8.2).
 * The Asset Manifest wraps these as `{ kind: 'pixel' }` sources, and
 * `tools/render-sprite.ts` renders contact sheets from this list.
 */
import type { PixelArtDef } from '../schema.ts';
import { ENEMY_ART } from './enemies.ts';
import { NPC_ART } from './npcs.ts';
import { OUTER_DISCIPLE } from './outerDisciple.ts';
import { PROP_ART } from './props/index.ts';
import { ZHAO_TIEHAN } from './zhaoTiehan.ts';

export const CHARACTER_ART: readonly PixelArtDef[] = [OUTER_DISCIPLE, ZHAO_TIEHAN, ...NPC_ART, ...ENEMY_ART];

export const SPRITE_ART: readonly PixelArtDef[] = [...CHARACTER_ART, ...PROP_ART];
