/**
 * @module data/recipes
 * Pill recipes for the Cauldron (docs/04 §4.3, docs/05 §7.3). Each phase sets
 * a heat band (0..1000) and maybe a herb to drop; `herbs[i]` is the herb the
 * phase with `dropHerb: i` wants. Recipe tier = minigame tier. Bands stay well
 * under the tier's blowout heat; a phase that changes band leaves PHASE_GRACE
 * (core/minigames/pillRefining.ts) for the fire to follow.
 */
import type { RecipeDef } from '../core/schema/index.ts';

export const RECIPES: readonly RecipeDef[] = [
  {
    id: 'recipe.qi_gathering_pill',
    name: 'Qi Gathering Pill',
    output: 'item.pill_qi_gathering',
    outputQty: [1, 3],
    herbs: [
      { herb: 'item.herb_dewdrop_grass', qty: 2 },
      { herb: 'item.herb_jade_lotus', qty: 1 },
    ],
    tier: 1,
    phases: [
      { durationTicks: 600, band: [300, 450], dropHerb: 0 },
      { durationTicks: 480, band: [500, 650], dropHerb: 1 },
      { durationTicks: 420, band: [380, 520], dropHerb: null },
    ],
    alchemyRequired: 15,
  },
  {
    id: 'recipe.blood_clotting_pill',
    name: 'Blood-Clotting Pill',
    output: 'item.pill_blood_clotting',
    outputQty: [2, 3],
    herbs: [
      { herb: 'item.herb_yellow_earth_ginseng', qty: 1 },
      { herb: 'item.herb_dewdrop_grass', qty: 1 },
    ],
    tier: 1,
    phases: [
      { durationTicks: 540, band: [350, 500], dropHerb: 0 },
      { durationTicks: 540, band: [250, 400], dropHerb: 1 },
    ],
    alchemyRequired: 10,
  },
  {
    id: 'recipe.detoxifying_pill',
    name: 'Detoxifying Pill',
    output: 'item.pill_detoxifying',
    outputQty: [1, 2],
    herbs: [
      { herb: 'item.herb_frost_moss', qty: 2 },
      { herb: 'item.herb_jade_lotus', qty: 1 },
    ],
    tier: 2,
    phases: [
      { durationTicks: 480, band: [200, 330], dropHerb: 0 },
      { durationTicks: 540, band: [420, 560], dropHerb: 1 },
      { durationTicks: 420, band: [280, 420], dropHerb: null },
    ],
    alchemyRequired: 25,
  },
  {
    id: 'recipe.bone_knitting_pill',
    name: 'Bone-Knitting Pill',
    output: 'item.pill_bone_knitting',
    outputQty: [1, 2],
    herbs: [
      { herb: 'item.herb_iron_bark', qty: 1 },
      { herb: 'item.herb_yellow_earth_ginseng', qty: 2 },
    ],
    tier: 2,
    phases: [
      { durationTicks: 540, band: [450, 600], dropHerb: 0 },
      { durationTicks: 480, band: [550, 700], dropHerb: 1 },
      { durationTicks: 360, band: [400, 550], dropHerb: null },
    ],
    alchemyRequired: 25,
  },
  {
    id: 'recipe.heart_protecting_pill',
    name: 'Heart-Protecting Pill',
    output: 'item.pill_heart_protecting',
    outputQty: [1, 2],
    herbs: [
      { herb: 'item.herb_jade_lotus', qty: 2 },
      { herb: 'item.herb_cinnabar_root', qty: 1 },
    ],
    tier: 3,
    phases: [
      { durationTicks: 480, band: [300, 420], dropHerb: 0 },
      { durationTicks: 420, band: [560, 680], dropHerb: 1 },
      { durationTicks: 480, band: [360, 480], dropHerb: null },
    ],
    alchemyRequired: 40,
  },
  {
    id: 'recipe.meridian_mending_pill',
    name: 'Meridian-Mending Pill',
    output: 'item.pill_meridian_mending',
    outputQty: [1, 1],
    herbs: [
      { herb: 'item.herb_jade_lotus', qty: 1 },
      { herb: 'item.herb_iron_bark', qty: 1 },
      { herb: 'item.herb_frost_moss', qty: 1 },
    ],
    tier: 3,
    phases: [
      { durationTicks: 420, band: [380, 500], dropHerb: 0 },
      { durationTicks: 420, band: [580, 700], dropHerb: 1 },
      { durationTicks: 420, band: [260, 380], dropHerb: 2 },
    ],
    alchemyRequired: 45,
  },
];
