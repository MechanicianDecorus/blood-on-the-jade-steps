/**
 * @module data/intents
 * Enemy intents: the telegraphs a player learns to read (docs/05 §5). Each
 * telegraphed class has one counter stance and one exposed stance (the matrix
 * in data/stances.ts); `strike` is the untelegraphed jab. Windup-1 chants
 * fire on the second turn after they are declared and can be interrupted.
 */
import type { IntentDef } from '../core/schema/index.ts';

export const INTENTS: readonly IntentDef[] = [
  // ── Sect signatures (docs/05 §5.1) ─────────────────────────────────────────
  {
    id: 'intent.fierce_sabre_cleave',
    name: 'Fierce Sabre Cleave',
    class: 'heavy',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 70, element: 'metal', scaling: 'attack' },
      { kind: 'posture_damage', amount: 30 },
    ],
    delayMult: 1.3,
    telegraph: 'raises the sabre high, weight on the back foot…',
    interruptible: false,
  },
  {
    id: 'intent.feint_leg_sweep',
    name: 'Feint & Leg Sweep',
    class: 'feint',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 40, element: 'none', scaling: 'attack' },
      { kind: 'posture_damage', amount: 40 },
      { kind: 'apply_status', status: 'slowed', turns: 1, chance: 0.6 },
    ],
    delayMult: 0.9,
    telegraph: 'shoulder dips, eyes on your knees…',
    interruptible: false,
  },
  {
    id: 'intent.yin_qi_palm',
    name: 'Yin Qi Palm',
    class: 'qi',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 55, element: 'water', scaling: 'qi_attack', pierceGuard: true },
      { kind: 'apply_status', status: 'chill', turns: 2, chance: 0.5 },
    ],
    delayMult: 1.0,
    telegraph: 'gathers a cold mist in an open palm…',
    interruptible: false,
  },
  {
    id: 'intent.talisman_chant',
    name: 'Talisman Chant',
    class: 'chant',
    windup: 1,
    target: 'all_enemies',
    effects: [
      { kind: 'damage', power: 85, element: 'fire', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'burn', turns: 2, chance: 0.8 },
    ],
    delayMult: 1.0,
    telegraph: 'begins chanting over a smouldering talisman (fires in 2 turns)…',
    interruptible: true,
  },
  {
    id: 'intent.quick_jab',
    name: 'Quick Jab',
    class: 'strike',
    windup: 0,
    target: 'single_enemy',
    effects: [{ kind: 'damage', power: 30, element: 'none', scaling: 'attack' }],
    delayMult: 0.8,
    telegraph: 'jabs.',
    interruptible: false,
  },

  // ── Moss-Backed Spirit Boar (wood beast) ───────────────────────────────────
  {
    id: 'intent.tusk_charge',
    name: 'Tusk Charge',
    class: 'heavy',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 75, element: 'wood', scaling: 'attack' },
      { kind: 'posture_damage', amount: 35 },
    ],
    delayMult: 1.3,
    telegraph: 'lowers its head, hooves tearing up the moss…',
    interruptible: false,
  },
  {
    id: 'intent.root_snare_stomp',
    name: 'Root-Snare Stomp',
    class: 'feint',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 35, element: 'wood', scaling: 'attack' },
      { kind: 'posture_damage', amount: 30 },
      { kind: 'apply_status', status: 'slowed', turns: 1, chance: 0.7 },
    ],
    delayMult: 0.9,
    telegraph: 'paws the ground, then glances away…',
    interruptible: false,
  },
  {
    id: 'intent.spore_bellow',
    name: 'Spore Bellow',
    class: 'qi',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 45, element: 'venom', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'poison', turns: 2, chance: 0.5 },
    ],
    delayMult: 1.0,
    telegraph: 'breathes out a thickening green haze…',
    interruptible: false,
  },
  {
    id: 'intent.tusk_gore',
    name: 'Tusk Gore',
    class: 'strike',
    windup: 0,
    target: 'single_enemy',
    effects: [{ kind: 'damage', power: 30, element: 'wood', scaling: 'attack' }],
    delayMult: 0.8,
    telegraph: 'snaps its tusks.',
    interruptible: false,
  },

  // ── Inner Court Enforcer (fire thug) ───────────────────────────────────────
  {
    id: 'intent.blazing_knuckle',
    name: 'Blazing Knuckle',
    class: 'heavy',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 70, element: 'fire', scaling: 'attack' },
      { kind: 'posture_damage', amount: 25 },
    ],
    delayMult: 1.25,
    telegraph: 'rolls his sleeves back; his knuckles glow like coals…',
    interruptible: false,
  },
  {
    id: 'intent.shoulder_barge',
    name: 'Shoulder Barge',
    class: 'feint',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 40, element: 'none', scaling: 'attack' },
      { kind: 'posture_damage', amount: 45 },
    ],
    delayMult: 0.9,
    telegraph: 'squares up to you, then his weight slides sideways…',
    interruptible: false,
  },
  {
    id: 'intent.ember_palm',
    name: 'Ember Palm',
    class: 'qi',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 50, element: 'fire', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'burn', turns: 1, chance: 0.6 },
    ],
    delayMult: 1.0,
    telegraph: 'cups a palm; heat-shimmer gathers in it…',
    interruptible: false,
  },

  // ── Back-Alley Needle Assassin (water, venom riders) ───────────────────────
  {
    id: 'intent.needle_volley',
    name: 'Needle Volley',
    class: 'feint',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 30, element: 'venom', scaling: 'attack' },
      { kind: 'apply_status', status: 'poison', turns: 2, chance: 0.8 },
    ],
    delayMult: 0.85,
    telegraph: 'shows a glint between two fingers, eyes on your footwork…',
    interruptible: false,
  },
  {
    id: 'intent.drowning_palm',
    name: 'Drowning Palm',
    class: 'qi',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 55, element: 'water', scaling: 'qi_attack', pierceGuard: true },
      { kind: 'apply_status', status: 'chill', turns: 1, chance: 0.5 },
    ],
    delayMult: 1.0,
    telegraph: 'opens one hand; the air around it goes damp and still…',
    interruptible: false,
  },
  {
    id: 'intent.throat_cut',
    name: 'Reverse-Grip Throat Cut',
    class: 'heavy',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 80, element: 'water', scaling: 'attack' },
      { kind: 'apply_status', status: 'bleed', turns: 2, chance: 0.6 },
    ],
    delayMult: 1.4,
    telegraph: 'reverses the blade along the forearm, coiling to lunge…',
    interruptible: false,
  },

  // ── Rogue Talisman Chanter (lightning) ─────────────────────────────────────
  {
    id: 'intent.thunder_seal_chant',
    name: 'Thunder Seal Chant',
    class: 'chant',
    windup: 1,
    target: 'all_enemies',
    effects: [
      { kind: 'damage', power: 70, element: 'lightning', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'shock', turns: 2, chance: 1 },
    ],
    delayMult: 1.0,
    telegraph: 'slaps a yellow seal to his palm; it begins to crackle (fires in 2 turns)…',
    interruptible: true,
  },
  {
    id: 'intent.paper_slip_flurry',
    name: 'Paper-Slip Flurry',
    class: 'feint',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 35, element: 'none', scaling: 'attack' },
      { kind: 'posture_damage', amount: 25 },
      { kind: 'apply_status', status: 'slowed', turns: 1, chance: 0.5 },
    ],
    delayMult: 0.9,
    telegraph: 'fans a hand of paper slips, watching your feet…',
    interruptible: false,
  },
  {
    id: 'intent.binding_glyph',
    name: 'Binding Glyph',
    class: 'qi',
    windup: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 45, element: 'lightning', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'sealed', turns: 1, chance: 0.6 },
    ],
    delayMult: 1.0,
    telegraph: 'traces a glyph in the air toward your heart…',
    interruptible: false,
  },
];
