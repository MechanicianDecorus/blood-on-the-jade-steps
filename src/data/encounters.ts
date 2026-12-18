/**
 * @module data/encounters
 * The eight M3 encounters (docs/05 §9) and the M4 Heart-Demon Tribulation
 * (docs/04 §6.5) across the three arenas: spars and
 * duels in the stone ring, beasts and bandits in the forest clearing,
 * shakedowns in the back alley. Lethal fights end the run on defeat; the
 * rest apply `defeatEffects`. `enc.duel_zhao` is the Assessment-tier duel
 * the balance harness runs with Zhao at Layer 5. M4 adds the Heart-Demon
 * Tribulation, which replaces a breakthrough at five stacks.
 */
import type { EncounterDef } from '../core/schema/index.ts';

export const ENCOUNTERS: readonly EncounterDef[] = [
  {
    id: 'enc.spar_zhao',
    arena: 'arena.stone_ring',
    context: 'spar',
    enemies: [{ enemy: 'enemy.rival_zhao_tiehan', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [
      { kind: 'merit', delta: 40, reason: 'formal spar victory' },
      { kind: 'standing', faction: 'martial_hall', delta: 5 },
    ],
    defeatEffects: [
      { kind: 'merit', delta: -10, reason: 'formal spar defeat' },
      { kind: 'setback', setback: 'injury', amount: 1, cause: 'beaten in the ring' },
    ],
  },
  {
    id: 'enc.duel_zhao',
    arena: 'arena.stone_ring',
    context: 'duel',
    enemies: [{ enemy: 'enemy.rival_zhao_tiehan', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [
      { kind: 'merit', delta: 60, reason: 'won a sanctioned duel' },
      { kind: 'standing', faction: 'martial_hall', delta: 10 },
    ],
    defeatEffects: [
      { kind: 'merit', delta: -20, reason: 'lost a sanctioned duel' },
      { kind: 'setback', setback: 'injury', amount: 1, cause: 'broken in a duel' },
    ],
  },
  {
    id: 'enc.foothill_ambush',
    arena: 'arena.forest_clearing',
    context: 'ambush',
    enemies: [{ enemy: 'enemy.bandit_cultivator', slot: 0 }],
    allies: [],
    lethal: true,
    fleeable: true,
    rewards: [{ kind: 'merit', delta: 25, reason: 'bandit bounty' }],
    defeatEffects: [],
  },
  {
    id: 'enc.boar_thicket',
    arena: 'arena.forest_clearing',
    context: 'beast',
    enemies: [{ enemy: 'enemy.moss_back_boar', slot: 0 }],
    allies: [],
    lethal: true,
    fleeable: true,
    rewards: [{ kind: 'merit', delta: 15, reason: 'culled a spirit beast' }],
    defeatEffects: [],
  },
  {
    id: 'enc.rogue_chanter',
    arena: 'arena.forest_clearing',
    context: 'duel',
    enemies: [{ enemy: 'enemy.rogue_talisman_chanter', slot: 0 }],
    allies: [],
    lethal: true,
    fleeable: true,
    rewards: [{ kind: 'merit', delta: 30, reason: 'brought down a rogue cultivator' }],
    defeatEffects: [],
  },
  {
    id: 'enc.alley_enforcer',
    arena: 'arena.back_alley',
    context: 'ambush',
    enemies: [{ enemy: 'enemy.inner_court_enforcer', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: true,
    rewards: [
      { kind: 'merit', delta: 20, reason: 'stood up to an enforcer' },
      { kind: 'standing', faction: 'gutter_lantern', delta: 5 },
    ],
    defeatEffects: [
      { kind: 'spirit_stones', delta: -10 },
      { kind: 'setback', setback: 'injury', amount: 1, cause: 'beaten in an alley' },
    ],
  },
  {
    id: 'enc.alley_needle',
    arena: 'arena.back_alley',
    context: 'ambush',
    enemies: [{ enemy: 'enemy.alley_needle_assassin', slot: 0 }],
    allies: [],
    lethal: true,
    fleeable: true,
    rewards: [{ kind: 'merit', delta: 30, reason: 'survived a hired blade' }],
    defeatEffects: [],
  },
  {
    id: 'enc.alley_shakedown',
    arena: 'arena.back_alley',
    context: 'ambush',
    enemies: [
      { enemy: 'enemy.inner_court_enforcer', slot: 0 },
      { enemy: 'enemy.alley_needle_assassin', slot: 3 },
    ],
    allies: [],
    lethal: true,
    fleeable: true,
    rewards: [
      { kind: 'merit', delta: 50, reason: 'broke an alley shakedown' },
      { kind: 'standing', faction: 'gutter_lantern', delta: 10 },
    ],
    defeatEffects: [],
  },
  {
    // M4: at five Heart Demon stacks the next breakthrough is this duel (docs/04 §6.5).
    id: 'enc.heart_demon_tribulation',
    arena: 'arena.stone_ring',
    context: 'duel',
    enemies: [{ enemy: 'enemy.heart_demon_reflection', slot: 0 }],
    allies: [],
    lethal: false,
    fleeable: false,
    rewards: [
      { kind: 'cure', setback: 'heart_demon', amount: 2 },
      { kind: 'breakthrough' },
    ],
    defeatEffects: [{ kind: 'end_run', reason: 'crippled', cause: 'devoured by the heart demon' }],
  },
];
