/**
 * @module engine/assets/props
 * Prop keys used by zone and arena data → presentation (docs/02 §3.1 step 6).
 * A sprite prop with `billboard: true` stands facing the camera; with
 * `billboard: false` it lies flat on its tile as a ground decal (mats,
 * bedrolls). Mesh props are simple primitives used by the battle arenas.
 * Lights follow docs/02 §3.4: base × lanternMult × (1 − flicker·0.35·noise).
 */
import type { PointLightDef, PropDef } from './schema.ts';

const PAPER_GLOW: PointLightDef = { color: '#ffb35c', intensity: 2.2, distance: 5, flicker: 0.5 };
const STONE_GLOW: PointLightDef = { color: '#ffc46e', intensity: 1.8, distance: 4.5, flicker: 0.3 };
const POST_GLOW: PointLightDef = { color: '#ffbe6a', intensity: 2.6, distance: 6, flicker: 0.4 };
const EMBER_GLOW: PointLightDef = { color: '#ff8a4a', intensity: 0.9, distance: 2.5, flicker: 0.7 };

function sprite(id: string, opts: Partial<Omit<PropDef, 'id' | 'sprite'>> = {}): PropDef {
  return { id, sprite: `sprite.prop_${id}`, billboard: true, castsShadow: true, ...opts };
}

const LIST: readonly PropDef[] = [
  sprite('paper_lantern', { light: PAPER_GLOW, castsShadow: false }),
  sprite('lantern_post', { light: POST_GLOW }),
  sprite('stone_lantern', { light: STONE_GLOW }),
  sprite('incense_burner', { light: EMBER_GLOW }),
  sprite('meditation_mat', { billboard: false, castsShadow: false }),
  sprite('bedroll', { billboard: false, castsShadow: false }),
  sprite('wooden_chest'),
  sprite('scroll_shelf'),
  sprite('herb_cabinet'),
  sprite('stone_bench'),
  sprite('well'),
  sprite('notice_board'),
  sprite('stone_basin'),
  sprite('broom'),
  sprite('leaf_pile', { castsShadow: false }),
  sprite('firewood_stack'),
  sprite('bamboo_clump'),
  // Background figures: characters standing in as set dressing.
  { id: 'npc_sweeper_bai', sprite: 'sprite.sweeper_bai', billboard: true, castsShadow: true },
  { id: 'npc_disciple_reading', sprite: 'sprite.disciple_reading', billboard: true, castsShadow: true },
  { id: 'npc_disciple_meditating', sprite: 'sprite.disciple_meditating', billboard: true, castsShadow: true },
  // Arena set pieces (docs/02 §4), simple meshes until the battle scene lands.
  { id: 'weapon_rack', mesh: { shape: 'box', size: [1.4, 1.2, 0.3], color: '#6e4a2c' }, billboard: false, castsShadow: true },
  { id: 'sect_banner', mesh: { shape: 'plane', size: [0.8, 2.2, 0], color: '#3f7a64' }, billboard: false, castsShadow: true },
  { id: 'crate', mesh: { shape: 'box', size: [0.9, 0.8, 0.9], color: '#7a5634' }, billboard: false, castsShadow: true },
  {
    id: 'red_lantern',
    mesh: { shape: 'cylinder', size: [0.35, 0.5, 0.35], color: '#b23a2e' },
    light: { color: '#ff7a52', intensity: 2, distance: 5, flicker: 0.6 },
    billboard: false,
    castsShadow: false,
  },
  { id: 'mossy_root', mesh: { shape: 'cylinder', size: [0.5, 0.4, 1.6], color: '#4b5e3a' }, billboard: false, castsShadow: true },
];

export const PROPS: Readonly<Record<string, PropDef>> = Object.fromEntries(LIST.map((p) => [p.id, p]));
