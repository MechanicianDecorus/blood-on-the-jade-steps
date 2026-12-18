/**
 * @module data/enemies
 * The six M3 enemy profiles (docs/05 §5, §9), one per Wu Xing family plus a
 * variant, exercising every AI kind: `rules` (the Bandit punishes habits,
 * the Assassin punishes held stances, the Chanter keeps a rhythm),
 * `sequence` (Zhao's teaching pattern) and `weighted` (beast and thug).
 * Rival profiles scale with the rival's current layer (core/combat/setup.ts).
 */
import type { EnemyDef } from '../core/schema/index.ts';
import { FLAW_HEAVY_METAL } from './samples.ts';

export const ENEMIES: readonly EnemyDef[] = [
  {
    id: 'enemy.bandit_cultivator',
    name: 'Foothill Bandit Cultivator',
    realmLayer: 3,
    element: 'metal',
    stats: { maxHp: 200, maxQi: 60, maxPosture: 70, attack: 28, defense: 14, qiAttack: 14, qiDefense: 8, speed: 18 },
    intents: ['intent.fierce_sabre_cleave', 'intent.feint_leg_sweep', 'intent.quick_jab', 'intent.yin_qi_palm'],
    ai: {
      kind: 'rules',
      rules: [
        // Punishes turtling: two turns in Guard invites the feint.
        { when: { kind: 'target_stance', stance: 'guard', heldTurns: 2 }, intent: 'intent.feint_leg_sweep', weight: 6 },
        // A half-remembered sect palm for anyone dancing in Cloud Footwork.
        { when: { kind: 'target_stance', stance: 'evade', heldTurns: 1 }, intent: 'intent.yin_qi_palm', weight: 4 },
        { when: { kind: 'target_stance', stance: 'sword', heldTurns: 1 }, intent: 'intent.fierce_sabre_cleave', weight: 4 },
        { when: { kind: 'self_hp_below', ratio: 0.3 }, intent: 'intent.fierce_sabre_cleave', weight: 5 },
      ],
      fallback: [
        { intent: 'intent.fierce_sabre_cleave', weight: 3 },
        { intent: 'intent.feint_leg_sweep', weight: 3 },
        { intent: 'intent.quick_jab', weight: 2 },
      ],
    },
    loot: [
      { item: 'item.herb_dewdrop_grass', chance: 0.5, qty: [1, 2] },
      { item: 'item.pill_qi_gathering', chance: 0.25, qty: [1, 1], flaws: [FLAW_HEAVY_METAL] },
      { item: 'item.pill_blood_clotting', chance: 0.2, qty: [1, 1] },
    ],
    meritReward: 25,
    human: true,
    sprite: 'sprite.bandit_cultivator',
    description: 'A washed-out disciple who found robbery paid better than chores.',
  },
  {
    id: 'enemy.rival_zhao_tiehan',
    name: 'Zhao Tiehan, the Iron Ox',
    realmLayer: 4,
    element: 'earth',
    stats: { maxHp: 440, maxQi: 70, maxPosture: 160, attack: 34, defense: 20, qiAttack: 12, qiDefense: 10, speed: 24 },
    intents: ['intent.fierce_sabre_cleave', 'intent.feint_leg_sweep', 'intent.quick_jab'],
    ai: {
      kind: 'sequence',
      sequence: ['intent.quick_jab', 'intent.fierce_sabre_cleave', 'intent.feint_leg_sweep', 'intent.fierce_sabre_cleave'],
    },
    loot: [],
    meritReward: 40,
    human: true,
    sprite: 'sprite.zhao_tiehan',
    description: 'Shoulders like a temple door. Believes subtlety is something that happens to other people.',
  },
  {
    id: 'enemy.moss_back_boar',
    name: 'Moss-Backed Spirit Boar',
    realmLayer: 3,
    element: 'wood',
    stats: { maxHp: 210, maxQi: 40, maxPosture: 80, attack: 26, defense: 12, qiAttack: 12, qiDefense: 8, speed: 15 },
    intents: ['intent.tusk_charge', 'intent.root_snare_stomp', 'intent.spore_bellow', 'intent.tusk_gore'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.tusk_charge', weight: 4 },
        { intent: 'intent.root_snare_stomp', weight: 3 },
        { intent: 'intent.spore_bellow', weight: 2 },
        { intent: 'intent.tusk_gore', weight: 2 },
      ],
    },
    loot: [
      { item: 'item.herb_dewdrop_grass', chance: 0.8, qty: [1, 3] },
      { item: 'item.pill_qi_restoration', chance: 0.15, qty: [1, 1] },
    ],
    meritReward: 15,
    human: false,
    sprite: 'sprite.moss_back_boar',
    description: 'A boar that slept a century under a spirit-moss bank and woke up hungry for Qi.',
  },
  {
    id: 'enemy.inner_court_enforcer',
    name: 'Inner Court Enforcer',
    realmLayer: 4,
    element: 'fire',
    stats: { maxHp: 250, maxQi: 60, maxPosture: 90, attack: 30, defense: 16, qiAttack: 16, qiDefense: 10, speed: 18 },
    intents: ['intent.blazing_knuckle', 'intent.shoulder_barge', 'intent.ember_palm', 'intent.quick_jab'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.blazing_knuckle', weight: 4 },
        { intent: 'intent.shoulder_barge', weight: 3 },
        { intent: 'intent.ember_palm', weight: 2 },
        { intent: 'intent.quick_jab', weight: 2 },
      ],
    },
    loot: [
      { item: 'item.pill_iron_skin', chance: 0.3, qty: [1, 1] },
      { item: 'item.wpn_iron_sabre', chance: 0.1, qty: [1, 1] },
    ],
    meritReward: 20,
    human: true,
    sprite: 'sprite.inner_court_enforcer',
    description: 'An Inner disciple’s errand-fist. Collects “protection fees” in the alleys below the Pill Pavilion.',
  },
  {
    id: 'enemy.alley_needle_assassin',
    name: 'Back-Alley Needle Assassin',
    realmLayer: 4,
    element: 'water',
    stats: { maxHp: 210, maxQi: 70, maxPosture: 60, attack: 28, defense: 12, qiAttack: 20, qiDefense: 12, speed: 22 },
    intents: ['intent.needle_volley', 'intent.drowning_palm', 'intent.throat_cut', 'intent.quick_jab'],
    ai: {
      kind: 'rules',
      rules: [
        // Reads stances like a duellist: feints for the turtle, Qi for the dancer.
        { when: { kind: 'target_stance', stance: 'guard', heldTurns: 1 }, intent: 'intent.needle_volley', weight: 5 },
        { when: { kind: 'target_stance', stance: 'evade', heldTurns: 1 }, intent: 'intent.drowning_palm', weight: 5 },
        { when: { kind: 'target_qi_below', ratio: 0.25 }, intent: 'intent.drowning_palm', weight: 3 },
        { when: { kind: 'self_hp_below', ratio: 0.4 }, intent: 'intent.throat_cut', weight: 4 },
      ],
      fallback: [
        { intent: 'intent.needle_volley', weight: 3 },
        { intent: 'intent.throat_cut', weight: 2 },
        { intent: 'intent.drowning_palm', weight: 2 },
        { intent: 'intent.quick_jab', weight: 2 },
      ],
    },
    loot: [
      { item: 'item.wpn_jade_needle_dagger', chance: 0.12, qty: [1, 1] },
      { item: 'item.pill_blood_clotting', chance: 0.35, qty: [1, 1] },
    ],
    meritReward: 30,
    human: true,
    sprite: 'sprite.alley_needle_assassin',
    description: 'Paid in silver, never seen twice. The needles are cheap; the poison is not.',
  },
  {
    id: 'enemy.rogue_talisman_chanter',
    name: 'Rogue Talisman Chanter',
    realmLayer: 4,
    element: 'lightning',
    stats: { maxHp: 220, maxQi: 90, maxPosture: 60, attack: 14, defense: 12, qiAttack: 28, qiDefense: 14, speed: 17 },
    intents: ['intent.thunder_seal_chant', 'intent.talisman_chant', 'intent.paper_slip_flurry', 'intent.binding_glyph'],
    ai: {
      kind: 'rules',
      rules: [
        // Every third turn the big seal; an open Disruption stance invites the fire chant.
        { when: { kind: 'turn_multiple', every: 3, offset: 1 }, intent: 'intent.thunder_seal_chant', weight: 8 },
        { when: { kind: 'target_stance', stance: 'disrupt', heldTurns: 1 }, intent: 'intent.talisman_chant', weight: 5 },
      ],
      fallback: [
        { intent: 'intent.paper_slip_flurry', weight: 3 },
        { intent: 'intent.binding_glyph', weight: 3 },
        { intent: 'intent.talisman_chant', weight: 1 },
      ],
    },
    loot: [
      { item: 'item.talisman_flame', chance: 0.5, qty: [1, 2] },
      { item: 'item.talisman_thunder', chance: 0.3, qty: [1, 1] },
    ],
    meritReward: 30,
    human: true,
    sprite: 'sprite.rogue_talisman_chanter',
    description: 'Expelled for selling sect seals; kept the brush, the ink and the grudge.',
  },
  {
    // M4: the Heart-Demon Tribulation (docs/04 §6.5). No sprite: it wears the disciple's own.
    id: 'enemy.heart_demon_reflection',
    name: 'Your Reflection',
    // It wears your face: the outer disciple's own battle sprite.
    sprite: 'sprite.outer_disciple',
    realmLayer: 6,
    element: 'none',
    stats: { maxHp: 320, maxQi: 80, maxPosture: 100, attack: 26, defense: 16, qiAttack: 24, qiDefense: 14, speed: 22 },
    intents: ['intent.fierce_sabre_cleave', 'intent.feint_leg_sweep', 'intent.yin_qi_palm', 'intent.quick_jab'],
    ai: {
      kind: 'rules',
      rules: [
        // It knows your habits because they are its habits.
        { when: { kind: 'target_stance', stance: 'guard', heldTurns: 1 }, intent: 'intent.feint_leg_sweep', weight: 6 },
        { when: { kind: 'target_stance', stance: 'evade', heldTurns: 1 }, intent: 'intent.yin_qi_palm', weight: 6 },
        { when: { kind: 'target_stance', stance: 'disrupt', heldTurns: 1 }, intent: 'intent.fierce_sabre_cleave', weight: 6 },
      ],
      fallback: [
        { intent: 'intent.quick_jab', weight: 2 },
        { intent: 'intent.fierce_sabre_cleave', weight: 2 },
        { intent: 'intent.feint_leg_sweep', weight: 2 },
      ],
    },
    loot: [],
    meritReward: 0,
    human: true,
    description: 'Every grudge and doubt you carried up the Jade Steps, wearing your face.',
  },
];
