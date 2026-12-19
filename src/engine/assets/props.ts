/**
 * @module engine/assets/props
 * Prop keys used by zone and arena data → presentation (docs/02 §3.1 step 6).
 * A sprite prop with `billboard: true` stands facing the camera; with
 * `billboard: false` it lies flat on its tile as a ground decal (mats,
 * bedrolls). `mesh` props (simple primitives) stay possible; none ship today.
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
  // The judges on the Jade Summit's dais (docs/03 §5.4).
  { id: 'npc_examiner_yan', sprite: 'sprite.examiner_yan', billboard: true, castsShadow: true },
  { id: 'npc_elder_wen', sprite: 'sprite.elder_wen', billboard: true, castsShadow: true },
  { id: 'npc_instructor_kuang', sprite: 'sprite.instructor_kuang', billboard: true, castsShadow: true },
  { id: 'npc_steward_pang', sprite: 'sprite.steward_pang', billboard: true, castsShadow: true },
  // Arena set pieces (docs/02 §4).
  sprite('weapon_rack'),
  sprite('sect_banner'),
  sprite('training_post'),
  sprite('crate'),
  sprite('red_lantern', { light: { color: '#ff8a48', intensity: 2, distance: 5, flicker: 0.6 }, castsShadow: false }),
  sprite('mossy_root'),
  // The sect's working places (M5, docs/03 §7).
  sprite('drum'),
  sprite('appraisal_table'),
  sprite('cauldron', { light: EMBER_GLOW }),
  sprite('herb_bed', { billboard: false, castsShadow: false }),
  sprite('garden_stall'),
  sprite('compost_heap'),
  sprite('copy_desk'),
  sprite('ledger_desk'),
  sprite('stone_marker'),
  sprite('lantern_stall', { light: PAPER_GLOW }),
  sprite('gate_archway'),
];

export const PROPS: Readonly<Record<string, PropDef>> = Object.fromEntries(LIST.map((p) => [p.id, p]));
