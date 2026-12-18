/**
 * @module data/rivalCombat
 * Battle profiles of the five rivals who arrived with M5 (docs/05 §9, docs/06
 * §6.1) and their formal spars in the stone ring. Zhao Tiehan's profile and
 * spar (M3) stay in data/enemies.ts and data/encounters.ts. Each rival fights
 * the way they cheat: Lan with cold Qi, Mo with fire, Gu with paper and glyphs,
 * Hua with feints and needles, Ren with whatever works.
 */
import type { EncounterDef, EnemyDef, EnemyId, EncounterId } from '../core/schema/index.ts';

export const RIVAL_ENEMIES: readonly EnemyDef[] = [
  {
    id: 'enemy.rival_lan_qiuye',
    name: 'Lan Qiuye, the Autumn Leaf',
    realmLayer: 4,
    element: 'water',
    stats: { maxHp: 360, maxQi: 110, maxPosture: 130, attack: 24, defense: 16, qiAttack: 32, qiDefense: 20, speed: 30 },
    intents: ['intent.drowning_palm', 'intent.yin_qi_palm', 'intent.quick_jab'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.drowning_palm', weight: 4 },
        { intent: 'intent.yin_qi_palm', weight: 3 },
        { intent: 'intent.quick_jab', weight: 2 },
      ],
    },
    loot: [],
    meritReward: 45,
    human: true,
    sprite: 'sprite.lan_qiuye',
    description: 'Main-branch Lan: taught by tutors, fed on spirit rice, and never once told no.',
  },
  {
    id: 'enemy.rival_mo_xianling',
    name: 'Mo Xianling, the Herb-Seller',
    realmLayer: 3,
    element: 'fire',
    stats: { maxHp: 330, maxQi: 90, maxPosture: 120, attack: 26, defense: 14, qiAttack: 26, qiDefense: 14, speed: 27 },
    intents: ['intent.ember_palm', 'intent.blazing_knuckle', 'intent.quick_jab'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.ember_palm', weight: 4 },
        { intent: 'intent.blazing_knuckle', weight: 3 },
        { intent: 'intent.quick_jab', weight: 2 },
      ],
    },
    loot: [],
    meritReward: 35,
    human: true,
    sprite: 'sprite.mo_xianling',
    description: 'Burn scars to the elbow from a cauldron she will not talk about. Hits like a furnace door.',
  },
  {
    id: 'enemy.rival_gu_shen',
    name: 'Gu Shen, the Copyist',
    realmLayer: 4,
    element: 'metal',
    stats: { maxHp: 320, maxQi: 120, maxPosture: 115, attack: 20, defense: 15, qiAttack: 30, qiDefense: 22, speed: 26 },
    intents: ['intent.paper_slip_flurry', 'intent.binding_glyph', 'intent.quick_jab'],
    ai: {
      kind: 'sequence',
      sequence: ['intent.binding_glyph', 'intent.paper_slip_flurry', 'intent.quick_jab', 'intent.paper_slip_flurry'],
    },
    loot: [],
    meritReward: 40,
    human: true,
    sprite: 'sprite.gu_shen',
    description: 'Ink to the wrist, a glyph for every opening. He has read your manual; he may have written it.',
  },
  {
    id: 'enemy.rival_hua_yue',
    name: 'Hua Yue, the Moonlit Flower',
    realmLayer: 3,
    element: 'wood',
    stats: { maxHp: 310, maxQi: 95, maxPosture: 110, attack: 25, defense: 12, qiAttack: 24, qiDefense: 16, speed: 33 },
    intents: ['intent.feint_leg_sweep', 'intent.needle_volley', 'intent.yin_qi_palm'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.feint_leg_sweep', weight: 4 },
        { intent: 'intent.needle_volley', weight: 3 },
        { intent: 'intent.yin_qi_palm', weight: 2 },
      ],
    },
    loot: [],
    meritReward: 35,
    human: true,
    sprite: 'sprite.hua_yue',
    description: 'Smiles at you across the ring, and the smile is a feint too.',
  },
  {
    id: 'enemy.rival_ren_jiu',
    name: 'Ren Jiu, the Ninth Rat',
    realmLayer: 2,
    element: 'earth',
    stats: { maxHp: 280, maxQi: 60, maxPosture: 120, attack: 24, defense: 13, qiAttack: 12, qiDefense: 10, speed: 29 },
    intents: ['intent.quick_jab', 'intent.shoulder_barge', 'intent.throat_cut'],
    ai: {
      kind: 'weighted',
      pool: [
        { intent: 'intent.quick_jab', weight: 4 },
        { intent: 'intent.shoulder_barge', weight: 3 },
        { intent: 'intent.throat_cut', weight: 1 },
      ],
    },
    loot: [],
    meritReward: 25,
    human: true,
    sprite: 'sprite.ren_jiu',
    description: 'Fights like someone who has never once been allowed to lose. Holds back the killing cut, mostly.',
  },
];

const spar = (id: EncounterId, enemy: EnemyId, win: number): EncounterDef => ({
  id,
  arena: 'arena.stone_ring',
  context: 'spar',
  enemies: [{ enemy, slot: 0 }],
  allies: [],
  lethal: false,
  fleeable: false,
  rewards: [
    { kind: 'merit', delta: win, reason: 'formal spar victory' },
    { kind: 'standing', faction: 'martial_hall', delta: 5 },
  ],
  defeatEffects: [
    { kind: 'merit', delta: -10, reason: 'formal spar defeat' },
    { kind: 'setback', setback: 'injury', amount: 1, cause: 'beaten in the ring' },
  ],
});

export const RIVAL_SPARS: readonly EncounterDef[] = [
  spar('enc.spar_lan', 'enemy.rival_lan_qiuye', 45),
  spar('enc.spar_mo', 'enemy.rival_mo_xianling', 35),
  spar('enc.spar_gu', 'enemy.rival_gu_shen', 40),
  spar('enc.spar_hua', 'enemy.rival_hua_yue', 35),
  spar('enc.spar_ren', 'enemy.rival_ren_jiu', 30),
];
