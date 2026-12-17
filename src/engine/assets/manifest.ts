/**
 * @module engine/assets/manifest
 * The one Asset Manifest (docs/02 §8, schema in docs/07 §13). Sim data names
 * presentation only by opaque keys (SpriteId, ArenaId, prop strings); this
 * module resolves them. Swapping procedural art for a hand-drawn sheet is an
 * edit here: change a `{ kind: 'pixel' }` source to `{ kind: 'sheet', … }`.
 * `tests/engine/manifest.test.ts` proves every key in content resolves.
 */
import type { SpriteId } from '../../core/schema/primitives.ts';
import { ARENAS } from './arenas.ts';
import { LIGHTING, WEATHER_VISUALS } from './lighting.ts';
import { PROPS } from './props.ts';
import type { AssetManifest, PixelArtDef, PropDef, SpriteSource } from './schema.ts';
import { SPRITE_ART } from './sprites/index.ts';

const SPRITES: Readonly<Record<SpriteId, SpriteSource>> = Object.fromEntries(
  SPRITE_ART.map((art) => [art.id, { kind: 'pixel', art } satisfies SpriteSource]),
);

export const MANIFEST: AssetManifest = {
  sprites: SPRITES,
  props: PROPS,
  arenas: ARENAS,
  lighting: LIGHTING,
  weather: WEATHER_VISUALS,
};

/** The player's own sprite. */
export const PLAYER_SPRITE: SpriteId = 'sprite.outer_disciple';

/** The pixel art behind a sprite id, or undefined for a sheet or an unknown id. */
export function pixelArt(id: SpriteId): PixelArtDef | undefined {
  const src = MANIFEST.sprites[id];
  return src?.kind === 'pixel' ? src.art : undefined;
}

/** A prop by key, or undefined: unknown props are skipped by the renderer, never fatal. */
export function propDef(key: string): PropDef | undefined {
  return MANIFEST.props[key];
}
