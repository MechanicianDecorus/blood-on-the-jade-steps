/**
 * @module data/samples
 * Representative, type-checked content for every registry that later
 * milestones fill in. Mirrored verbatim in docs/07 §14 and integrity-tested in
 * tests/data/samples.test.ts. When a system lands (docs/08), its SAMPLE_*
 * entries move into that registry's own file and the sample shrinks.
 */
import type {
  AnyMinigameDef,
  AssessmentConfig,
  ChoreDef,
  ClueDef,
  DaoEchoDef,
  DialogueTree,
  EncounterDef,
  EnemyDef,
  ExpeditionDef,
  FactionDef,
  FateTagDef,
  HiddenFlaw,
  IntentDef,
  ItemDef,
  KnowledgeDef,
  ManualDef,
  MeridianRuleDef,
  NpcDef,
  OriginDef,
  QiyuDef,
  QuestDef,
  RecipeDef,
  RivalDef,
  SetbackDef,
  TechniqueDef,
  TraitDef,
  ZoneDef,
} from '../core/schema/index.ts';

// ── Hidden flaws (scrutiny traps) ────────────────────────────────────────────
export const FLAW_HEAVY_METAL: HiddenFlaw = {
  kind: 'heavy_metal',
  domain: 'alchemical',
  concealment: 45,
  severity: 2,
  consequences: [{ kind: 'setback', setback: 'pill_toxicity', amount: 25, cause: 'cinnabar-laced pill' }],
  tell: 'A faint mirror-sheen of cinnabar under the coating — mercury salts.',
  suspicion: 'The coating is a shade too glossy.',
};

export const FLAW_INVERTED_MERIDIAN: HiddenFlaw = {
  kind: 'inverted_meridian',
  domain: 'scriptural',
  concealment: 55,
  severity: 3,
  consequences: [
    { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'studied an inverted meridian line' },
    { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'liver', cause: 'reversed circulation' },
  ],
  tell: 'Verse seven routes Qi up the Liver channel — the authentic canon sends it down.',
  suspicion: 'The ink of the seventh verse is fresher than the rest.',
};

export const FLAW_POISON_NEEDLE: HiddenFlaw = {
  kind: 'poison_needle',
  domain: 'martial',
  concealment: 50,
  severity: 2,
  consequences: [
    { kind: 'setback', setback: 'injury', amount: 1, cause: 'needle hidden in the sparring hilt' },
    { kind: 'setback', setback: 'pill_toxicity', amount: 15, cause: 'needle venom' },
  ],
  tell: 'A hair-thin needle glints in the hilt wrapping, tip blackened.',
  suspicion: 'The hilt wrapping has been re-tied by someone else’s hand.',
};

// ── Combat: intents (telegraphs) ─────────────────────────────────────────────
export const SAMPLE_INTENTS: readonly IntentDef[] = [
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
    telegraph: 'a cold mist gathers in an open palm…',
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
];

// ── Combat: enemies & encounters ─────────────────────────────────────────────
export const SAMPLE_ENEMIES: readonly EnemyDef[] = [
  {
    id: 'enemy.bandit_cultivator',
    name: 'Foothill Bandit Cultivator',
    realmLayer: 3,
    element: 'metal',
    stats: { maxHp: 150, maxQi: 60, maxPosture: 70, attack: 22, defense: 10, qiAttack: 14, qiDefense: 8, speed: 16 },
    intents: ['intent.fierce_sabre_cleave', 'intent.feint_leg_sweep', 'intent.quick_jab'],
    ai: {
      kind: 'rules',
      rules: [
        // Punishes turtling: two turns in Guard invites the feint.
        { when: { kind: 'target_stance', stance: 'guard', heldTurns: 2 }, intent: 'intent.feint_leg_sweep', weight: 6 },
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
    stats: { maxHp: 210, maxQi: 70, maxPosture: 110, attack: 26, defense: 16, qiAttack: 12, qiDefense: 10, speed: 14 },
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
];

export const SAMPLE_ENCOUNTERS: readonly EncounterDef[] = [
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
];

// ── Combat: manuals & techniques ─────────────────────────────────────────────
export const SAMPLE_TECHNIQUES: readonly TechniqueDef[] = [
  {
    id: 'tech.rising_cut',
    name: 'Rising Cut',
    manual: 'manual.outer_sect_sword',
    role: 'active',
    stances: ['sword', 'evade'],
    element: 'none',
    qiCost: 0,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 40, element: 'none', scaling: 'attack' },
      { kind: 'posture_damage', amount: 15 },
    ],
    delayMult: 1.0,
    tags: [],
    description: 'The first form every Outer disciple learns. Honest and reliable.',
  },
  {
    id: 'tech.iron_brace_riposte',
    name: 'Iron Brace Riposte',
    manual: 'manual.outer_sect_sword',
    role: 'counter_art',
    stances: ['guard'],
    element: 'none',
    qiCost: 6,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 45, element: 'none', scaling: 'attack' },
      { kind: 'posture_damage', amount: 30 },
    ],
    delayMult: 1.0,
    tags: [],
    // Upgrades Iron Deflect vs Qi strikes from 'mitigate' to 'counter'.
    answers: ['qi'],
    description: 'Catch the blow on the forte, turn the wrist, cut back along the same line — even a palm strike.',
  },
  {
    id: 'tech.steady_heart',
    name: 'Steady Heart',
    manual: 'manual.outer_sect_sword',
    role: 'passive',
    stances: ['sword', 'guard', 'evade', 'disrupt'],
    element: 'none',
    qiCost: 0,
    target: 'self',
    effects: [],
    delayMult: 1.0,
    tags: ['buff'],
    modifiers: [{ target: { kind: 'derived', stat: 'defense' }, op: 'mul', value: 1.05 }],
    description: '+5% defense while slotted.',
  },
  {
    id: 'tech.cloud_drift_step',
    name: 'Cloud Drift Step',
    manual: 'manual.azure_cloud_breathing',
    role: 'active',
    stances: ['evade'],
    element: 'water',
    qiCost: 10,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 30, element: 'water', scaling: 'qi_attack' },
      { kind: 'hasten', ticks: 120 },
    ],
    delayMult: 0.8,
    tags: [],
    corruption: {
      backlashChance: 0.25,
      effects: [
        { kind: 'self_damage', ratioMaxHp: 0.08 },
        { kind: 'delay', ticks: 150 },
      ],
    },
    description: 'Strike while drifting aside; the next turn comes sooner.',
  },
  {
    id: 'tech.azure_cloud_counter',
    name: 'Azure Cloud Counter',
    manual: 'manual.azure_cloud_breathing',
    role: 'counter_art',
    stances: ['evade'],
    element: 'water',
    qiCost: 8,
    target: 'single_enemy',
    effects: [
      { kind: 'damage', power: 35, element: 'water', scaling: 'qi_attack' },
      { kind: 'apply_status', status: 'chill', turns: 2, chance: 0.7 },
    ],
    delayMult: 1.0,
    tags: [],
    // Upgrades Cloud Footwork vs heavy from 'mitigate' to 'counter'.
    answers: ['heavy'],
    description: 'Let the heavy blow pass through mist, answer from behind it.',
  },
];

export const SAMPLE_MANUALS: readonly ManualDef[] = [
  {
    id: 'manual.outer_sect_sword',
    name: 'Outer Sect Basic Sword Forms',
    tier: 'mortal',
    element: 'none',
    source: 'sect_hall',
    unlocks: [
      { technique: 'tech.rising_cut', mastery: 0 },
      { technique: 'tech.steady_heart', mastery: 20 },
      { technique: 'tech.iron_brace_riposte', mastery: 40 },
    ],
    puzzle: { size: 4, givens: 8, glyphs: 'bagua', masteryPerSolve: 20 },
    lore: 'Issued to every Outer disciple on arrival. Dog-eared, annotated by a hundred hands.',
  },
  {
    id: 'manual.azure_cloud_breathing',
    name: 'Azure Cloud Breathing Canon',
    tier: 'low_spirit',
    element: 'water',
    source: 'black_market',
    unlocks: [
      { technique: 'tech.cloud_drift_step', mastery: 0 },
      { technique: 'tech.azure_cloud_counter', mastery: 50 },
    ],
    puzzle: { size: 5, givens: 10, glyphs: 'wuxing', masteryPerSolve: 15 },
    lore: 'Gu Shen sells copies by lantern-light. Whether a copy is honest is another matter.',
  },
];

// ── Items ────────────────────────────────────────────────────────────────────
export const SAMPLE_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.wpn_outer_sect_sword',
    kind: 'weapon',
    name: 'Outer Sect Iron Sword',
    tier: 'mortal',
    value: 12,
    stackable: false,
    description: 'Standard issue. Balanced, forgettable.',
    tags: ['sect_issue'],
    weaponKind: 'sword',
    power: 12,
    postureDamage: 10,
    element: 'none',
    delayMult: 1.0,
    stanceBonus: { sword: 1.05 },
    modifiers: [],
  },
  {
    id: 'item.pill_qi_gathering',
    kind: 'pill',
    name: 'Qi Gathering Pill',
    tier: 'mortal',
    value: 12,
    stackable: true,
    description: '+40% cultivation from your next cultivation session.',
    tags: ['cultivation'],
    effects: [{ kind: 'set_flag', flag: 'flag.qi_pill_active' }],
    toxicity: 10,
    purityCost: 1,
  },
  {
    id: 'item.herb_dewdrop_grass',
    kind: 'herb',
    name: 'Dewdrop Grass',
    tier: 'mortal',
    value: 3,
    stackable: true,
    description: 'Water-aspected. Base herb for Qi Gathering Pills.',
    tags: ['herb'],
    element: 'water',
    potency: 10,
  },
  {
    id: 'item.talisman_flame',
    kind: 'talisman',
    name: 'Flame Talisman',
    tier: 'mortal',
    value: 15,
    stackable: true,
    description: 'Burn to loose a fire burst at one foe.',
    tags: ['talisman'],
    technique: 'tech.talisman_fireburst',
  },
  {
    id: 'item.relic_moon_drinking_scabbard',
    kind: 'relic',
    name: 'Moon-Drinking Scabbard',
    tier: 'mid_spirit',
    value: 0,
    stackable: false,
    description: 'Bound. Each successful counter restores 8 Qi.',
    tags: ['inheritance', 'bound'],
    modifiers: [{ target: { kind: 'counter_power', stance: 'evade' }, op: 'mul', value: 1.15 }],
    bound: true,
  },
  {
    id: 'item.manual_azure_cloud',
    kind: 'manual',
    name: 'Azure Cloud Breathing Canon (copy)',
    tier: 'low_spirit',
    value: 60,
    stackable: false,
    description: 'A hand-copied canon. Study it at the Scripture Pavilion or your dormitory.',
    tags: ['manual'],
    manual: 'manual.azure_cloud_breathing',
  },
];

// ── Cultivation ──────────────────────────────────────────────────────────────
export const SAMPLE_MINIGAMES: readonly AnyMinigameDef[] = [
  {
    id: 'qi_gathering',
    name: 'Qi Gathering — Respiration',
    hanzi: '吐纳',
    family: 'timing',
    activity: 'cultivate',
    grades: { C: 0.5, B: 0.7, A: 0.85, S: 0.95 },
    tiers: [
      {
        tier: 1,
        params: {
          durationTicks: 2400,
          pulsePeriodTicks: [180, 220],
          pulseJitter: 0.05,
          harmonyBand: 14,
          greedThreshold: 0.8,
          backlashLimit: 100,
        },
      },
      {
        tier: 3,
        params: {
          durationTicks: 2700,
          pulsePeriodTicks: [140, 200],
          pulseJitter: 0.12,
          harmonyBand: 10,
          greedThreshold: 0.75,
          backlashLimit: 90,
        },
      },
      {
        tier: 5,
        params: {
          durationTicks: 3000,
          pulsePeriodTicks: [100, 180],
          pulseJitter: 0.2,
          harmonyBand: 7,
          greedThreshold: 0.7,
          backlashLimit: 80,
        },
      },
    ],
    autoResolve: { requiresBest: 'B', yields: 'C' },
    description: 'Match your breath to the spirit vein’s pulse. Greedy Deep Draws double the gain and feed backlash.',
  },
];

export const SAMPLE_RECIPES: readonly RecipeDef[] = [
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
];

export const SAMPLE_SETBACKS: readonly SetbackDef[] = [
  {
    id: 'qi_deviation',
    name: 'Qi Deviation',
    hanzi: '走火入魔',
    description: 'Qi running against its channels. Each stage worse; the fourth cripples.',
    max: 4,
    fatalAt: 4,
    stages: [
      {
        atLeast: 1,
        label: 'Restless Qi',
        modifiers: [{ target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.9 }],
        combat: [{ kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.04 }],
      },
      {
        atLeast: 2,
        label: 'Inverted Flow',
        modifiers: [
          { target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.8 },
          { target: { kind: 'minigame', minigame: 'qi_gathering', param: 'timing_window' }, op: 'mul', value: 0.85 },
        ],
        combat: [
          { kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.08 },
          { kind: 'technique_power_mult', mult: 0.9 },
        ],
      },
      {
        atLeast: 3,
        label: 'Burning Meridians',
        modifiers: [{ target: { kind: 'cultivation_gain' }, op: 'mul', value: 0.7 }],
        combat: [
          { kind: 'shift_backlash', into: 'sword', ratioMaxHp: 0.15 },
          { kind: 'technique_power_mult', mult: 0.85 },
        ],
      },
    ],
    cures: [
      { kind: 'rest', amount: 1 },
      { kind: 'item', item: 'item.pill_heart_protecting', amount: 1 },
      {
        kind: 'treatment',
        npc: 'npc.physician_su',
        amount: 1,
        cost: [{ kind: 'spirit_stones', delta: -20 }],
      },
      {
        kind: 'treatment',
        npc: 'npc.elder_wen',
        amount: 2,
        cost: [
          { kind: 'favor', npc: 'npc.elder_wen', delta: -2 },
          { kind: 'standing', faction: 'scripture_pavilion', delta: -10 },
        ],
      },
    ],
  },
];

export const SAMPLE_MERIDIAN_RULES: readonly MeridianRuleDef[] = [
  { group: 'leg', fracturedAtLeast: 2, combat: [{ kind: 'downgrade_counter', stance: 'evade' }] },
  {
    group: 'arm',
    fracturedAtLeast: 2,
    combat: [
      { kind: 'downgrade_counter', stance: 'guard' },
      { kind: 'technique_power_mult', mult: 0.9 },
    ],
  },
];

// ── Character creation ───────────────────────────────────────────────────────
export const SAMPLE_ORIGINS: readonly OriginDef[] = [
  {
    id: 'origin.fallen_apothecary',
    name: 'Fallen Apothecary Apprentice',
    epithet: 'Ash-Stained Hands',
    description:
      'Your master sold a tainted longevity pill to a magistrate and hanged for it. You know poisons by smell — and the Pill Pavilion knows your face.',
    attributeBonus: { spirit: 2, comprehension: 1 },
    skillBonus: { alchemy: 25, social_perception: 5 },
    startingSpiritStones: 25,
    startingItems: [
      { item: 'item.wpn_rusted_dagger', qty: 1 },
      { item: 'item.herb_dewdrop_grass', qty: 3 },
    ],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.cinnabar_sheen'],
    startingFlags: ['flag.origin_apothecary'],
    standing: { pill_pavilion: -20, gutter_lantern: 10 },
    attitudes: [{ npc: 'npc.pill_master_ouyang', attitude: -25, reason: 'Your master’s disgrace stained her pavilion.' }],
    exclusiveQuests: ['quest.masters_last_recipe'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.desperate_beggar',
    name: 'Desperate Beggar with a Stolen Scroll Fragment',
    epithet: 'Gutter-Born',
    description:
      'You stole a scroll fragment from a dying cultivator in a ditch and talked your way through the Mountain Gate. Nobody vouches for you. Somebody wants that scroll back.',
    attributeBonus: { willpower: 2, agility: 1 },
    skillBonus: { subterfuge: 20, social_perception: 10 },
    startingSpiritStones: 5,
    startingItems: [{ item: 'item.manual_nameless_fragment', qty: 1 }],
    startingManuals: ['manual.outer_sect_sword', 'manual.nameless_fragment'],
    startingKnowledge: [],
    startingFlags: ['flag.origin_beggar'],
    standing: { stewardry: -15, gutter_lantern: 20 },
    attitudes: [{ npc: 'npc.ren_jiu', attitude: 20, reason: 'You shared a bridge in the rain, once.' }],
    exclusiveQuests: ['quest.whose_scroll'],
    unlock: { kind: 'base' },
  },
];

export const SAMPLE_TRAITS: readonly TraitDef[] = [
  {
    id: 'trait.keen_nose',
    name: 'Keen Nose',
    description: '+15 to alchemical scrutiny.',
    cost: 2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'alchemical' }, op: 'add', value: 15 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.iron_stomach',
    name: 'Iron Stomach',
    description: 'Pill toxicity accrues 30% slower.',
    cost: 2,
    modifiers: [{ target: { kind: 'setback_gain', setback: 'pill_toxicity' }, op: 'mul', value: 0.7 }],
    exclusiveWith: [],
    unlock: { kind: 'base' },
  },
  {
    id: 'trait.gullible',
    name: 'Gullible',
    description: '−15 to social scrutiny. Refunds 2 points.',
    cost: -2,
    modifiers: [{ target: { kind: 'scrutiny', domain: 'social' }, op: 'add', value: -15 }],
    exclusiveWith: ['trait.ledger_eye'],
    unlock: { kind: 'base' },
  },
];

export const SAMPLE_FATE_TAGS: readonly FateTagDef[] = [
  {
    id: 'fate.whistleblower',
    name: 'Whistleblower',
    description: 'You exposed sect corruption. The Stewardry remembers; so do the honest.',
    polarity: 'virtuous',
    modifiers: [{ target: { kind: 'standing_gain', faction: 'stewardry' }, op: 'mul', value: 0.5 }],
    echoOnRunEnd: 'echo.ledger_sight',
  },
];

// ── World ────────────────────────────────────────────────────────────────────
const DORM_LEGEND = {
  '#': { terrain: 'wall', walkable: false },
  '.': { terrain: 'wood_deck', walkable: true, roof: 'dorm_hall' },
  ',': { terrain: 'packed_earth', walkable: true },
  b: { terrain: 'bamboo', walkable: false },
  '=': { terrain: 'stairs', walkable: true },
  '~': { terrain: 'shallow_water', walkable: false },
} as const;

export const SAMPLE_ZONES: readonly ZoneDef[] = [
  {
    id: 'zone.bamboo_dormitories',
    name: 'Bamboo Dormitories (excerpt)',
    hanzi: '竹舍',
    summary: 'Rows of bamboo cells on a low terrace. Your mat, your locked chest, thin walls.',
    map: {
      width: 16,
      height: 10,
      legend: DORM_LEGEND,
      terrain: [
        'bbbbbbbbbbbbbbbb',
        'b##############b',
        'b#............#b',
        'b#............#b',
        'b######==######b',
        'b,,,,,,,,,,,,,,b',
        'b,,,,~~~,,,,,,,b',
        'b,,,,~~~,,,,,,,,',
        'b,,,,,,,,,,,,,,,',
        'bbbbbbbbbbbbbbbb',
      ],
      heights: [
        '4444444444444444',
        '4333333333333334',
        '4222222222222224',
        '4222222222222224',
        '4222222112222224',
        '4111111111111114',
        '4111100011111114',
        '4111100011111111',
        '4111111111111111',
        '4444444444444444',
      ],
    },
    props: [
      { prop: 'meditation_mat', at: { x: 4, y: 3 } },
      { prop: 'paper_lantern', at: { x: 7, y: 5 } },
      { prop: 'stone_basin', at: { x: 6, y: 7 } },
    ],
    interactables: [
      {
        id: 'obj.dorm_meditation_mat',
        name: 'Your Meditation Mat',
        kind: 'activity',
        at: { x: 4, y: 3 },
        prop: 'meditation_mat',
        activity: 'cultivate',
        minigame: 'qi_gathering',
      },
      {
        id: 'obj.dorm_thin_wall',
        name: 'Thin Bamboo Wall',
        kind: 'examine',
        at: { x: 12, y: 2 },
        examineText: 'Voices carry through the slats at night.',
        check: {
          domain: 'social',
          concealment: 35,
          reveal: 'Zhao Tiehan, whispering: "the needle goes in the hilt wrap, not the guard."',
          suspicion: 'Two voices, low and urgent. You catch "hilt" and "tomorrow".',
          deceived: 'Just someone snoring.',
          onReveal: [{ kind: 'quest_stage', quest: 'quest.spiked_blade', stage: 'overheard' }],
          onSuspicion: [],
        },
        available: { kind: 'time_slot', slots: ['night'] },
      },
    ],
    exits: [{ tiles: [{ x: 15, y: 7 }, { x: 15, y: 8 }], to: 'zone.outer_courtyard', arrive: { x: 1, y: 10 }, facing: 'e' }],
    arena: 'arena.back_alley',
    spawn: { x: 13, y: 7 },
    ambience: 'dormitory',
  },
];

export const SAMPLE_NPCS: readonly NpcDef[] = [
  {
    id: 'npc.steward_pang',
    name: 'Steward Pang Fu',
    hanzi: '庞福',
    title: 'Outer Steward of the Contribution Hall',
    faction: 'stewardry',
    sprite: 'sprite.steward_pang',
    schedule: {
      base: {
        dawn: 'absent',
        morning: { zone: 'zone.contribution_hall', at: { x: 9, y: 4 }, doing: 'tallying merit' },
        afternoon: { zone: 'zone.contribution_hall', at: { x: 9, y: 4 }, doing: 'assigning chores' },
        night: {
          zone: 'zone.black_market',
          at: { x: 18, y: 6 },
          doing: 'drinking alone',
          eavesdrop: {
            check: { label: 'Listen in', skill: 'subterfuge', attribute: 'agility', difficulty: 45, revealOdds: true },
            lines: ['"…the Lan girl pays in silver. Silver doesn’t show up in a ledger, does it?"'],
            effects: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'rumor' }],
          },
        },
      },
      overrides: [
        { when: { kind: 'day_between', min: 29, max: 30 }, slot: 'night', entry: 'absent' },
      ],
    },
    dialogue: 'dlg.steward_pang',
    personality: { greed: 80, honor: 25, ambition: 55, paranoia: 60 },
  },
];

export const SAMPLE_RIVALS: readonly RivalDef[] = [
  {
    id: 'npc.zhao_tiehan',
    archetype: 'Brute',
    root: { grade: 'dual', state: { def: 'root.dual', elements: ['earth', 'metal'] } },
    startLayer: 2,
    startMerit: 40,
    growth: { cultivationPerSlot: [22, 34], meritPerChore: [15, 25], meritPerSpar: [30, 50] },
    combatant: 'enemy.rival_zhao_tiehan',
    weights: {
      cultivate: 30,
      chore: 15,
      alchemy: 0,
      spar: 25,
      expedition: 10,
      bribe: 0,
      sabotage: 10,
      scheme: 0,
      rest: 10,
    },
    sabotage: { aggression: 60, methods: ['spike_blade', 'hire_ambush'], targeting: 'nearest_above' },
    arc: 'quest.spiked_blade',
  },
];

export const SAMPLE_CHORES: readonly ChoreDef[] = [
  {
    id: 'chore.copy_ledgers',
    name: 'Copy the Merit Ledgers',
    zone: 'zone.contribution_hall',
    merit: [20, 30],
    skill: 'social_perception',
    skillXp: 6,
    rumorChance: 0.25,
    available: { kind: 'time_slot', slots: ['morning', 'afternoon'] },
  },
];

export const SAMPLE_EXPEDITIONS: readonly ExpeditionDef[] = [
  {
    id: 'exp.misty_foothills',
    name: 'Misty Foothills',
    minLayer: 1,
    danger: 1,
    nodes: [3, 4],
    table: [
      { kind: 'herbs', weight: 4, effects: [{ kind: 'give_item', item: 'item.herb_dewdrop_grass', qty: 2, source: 'loot' }] },
      { kind: 'beast', weight: 3, encounter: 'enc.foothill_ambush', effects: [] },
      {
        kind: 'shrine',
        weight: 1,
        check: { label: 'Read the weathered stele', skill: 'scripture_insight', difficulty: 40, revealOdds: true },
        effects: [{ kind: 'clue', clue: 'clue.stele_rubbing' }],
        failEffects: [],
      },
    ],
  },
];

// ── Fortuitous Encounter: The Drowned Moon ───────────────────────────────────
export const SAMPLE_CLUES: readonly ClueDef[] = [
  {
    id: 'clue.sweepers_lament',
    title: 'The Sweeper’s Lament',
    text: '"Three hundred years I’ve swept these steps. The ninth landing weeps on nights the moon is fat and the sky is clean."',
    qiyu: 'qiyu.drowned_moon',
    memorable: true,
  },
  {
    id: 'clue.pavilion_marginalia',
    title: 'Water-Stained Marginalia',
    text: 'In a rotted sword manual: "Seek not the sword. Seek where the moon drinks."',
    qiyu: 'qiyu.drowned_moon',
    memorable: true,
  },
  {
    id: 'clue.stele_rubbing',
    title: 'Stele Rubbing',
    text: 'A constellation, a pool, and the numeral fifteen carved beneath a broken stair.',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'moonlight', amount: 600 },
    memorable: true,
  },
  {
    id: 'clue.silver_scale',
    title: 'Moon-Silvered Scale',
    text: 'Auntie Rong’s “river scale” is cold as frost and smells of the pool beneath the old steps.',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'tolerance', amount: 1 },
    memorable: true,
  },
  {
    id: 'clue.yue_ballad',
    title: 'Ballad of Yue Chenzhou',
    text: '"Mirror the moon, mirror the blade; strike as the water strikes back."',
    qiyu: 'qiyu.drowned_moon',
    trialBonus: { kind: 'preview', amount: 1 },
    memorable: true,
  },
];

export const SAMPLE_QIYU: readonly QiyuDef[] = [
  {
    id: 'qiyu.drowned_moon',
    name: 'Inheritance of the Drowned Moon',
    hanzi: '沉月传承',
    zone: 'zone.mountain_gate',
    spot: [
      { x: 24, y: 3 },
      { x: 25, y: 3 },
    ],
    interactable: 'obj.moon_drinking_pool',
    window: { days: [14, 16], slots: ['night'], weathers: ['clear', 'mist'] },
    guaranteeWindow: true,
    clues: [
      'clue.sweepers_lament',
      'clue.pavilion_marginalia',
      'clue.stele_rubbing',
      'clue.silver_scale',
      'clue.yue_ballad',
    ],
    trial: { strokes: 7, showTicksPerStroke: 40, inputWindowTicks: 18, tolerance: 1, moonlightTicks: 2400 },
    rewards: [
      { kind: 'manual', manual: 'manual.drowned_moon_canon' },
      { kind: 'relic', item: 'item.relic_moon_drinking_scabbard' },
      { kind: 'forbidden_art', technique: 'tech.reflected_moon_counter' },
    ],
    onFail: [
      { kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'sword-intent backlash' },
      { kind: 'setback', setback: 'heart_demon', amount: 1, cause: 'the drowned saint’s despair' },
      { kind: 'setback', setback: 'meridian_damage', amount: 1, meridian: 'pericardium', cause: 'sword-intent backlash' },
    ],
    echoOnDiscover: 'echo.drowned_moon_glimpse',
    echoOnSuccess: 'echo.moon_inheritor',
  },
];

// ── Narrative ────────────────────────────────────────────────────────────────
export const SAMPLE_DIALOGUES: readonly DialogueTree[] = [
  {
    id: 'dlg.steward_pang',
    npc: 'npc.steward_pang',
    entries: [
      { when: { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'evidence' }, node: 'confront' },
      { when: { kind: 'all', of: [] }, node: 'greet' },
    ],
    nodes: {
      greet: {
        id: 'greet',
        speaker: 'npc.steward_pang',
        text: 'Merit is earned, disciple. Or… arranged. Which are you here for?',
        scrutiny: {
          domain: 'social',
          concealment: 40,
          reveal: 'His thumb brushes the ledger’s spine — he keeps a second book.',
          suspicion: 'He is too relaxed for a man who counts other people’s futures.',
          deceived: 'A tired functionary, nothing more.',
          onReveal: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'suspected' }],
          onSuspicion: [],
        },
        choices: [
          { id: 'chores', text: 'Assign me a chore.', effects: [], next: null },
          {
            id: 'arrange',
            text: '[50 Spirit Stones] I would like my merit… arranged.',
            enableIf: { kind: 'spirit_stones_at_least', amount: 50 },
            effects: [
              { kind: 'spirit_stones', delta: -50 },
              { kind: 'merit', delta: 80, reason: 'ledger adjustment', falsified: true },
              { kind: 'fate_tag', tag: 'fate.ledger_buyer' },
            ],
            next: 'arranged',
          },
        ],
      },
      arranged: {
        id: 'arranged',
        speaker: 'npc.steward_pang',
        text: 'Ink is such a forgiving substance. Mind the audit on the thirtieth.',
        choices: [],
      },
      confront: {
        id: 'confront',
        speaker: 'player',
        text: 'I have your second ledger, Steward.',
        choices: [
          {
            id: 'expose',
            text: 'Take it to the Assessment Examiner.',
            check: { label: 'Make the charge stick', skill: 'social_perception', attribute: 'willpower', difficulty: 55, revealOdds: true },
            effects: [
              { kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'exposed' },
              { kind: 'expose_rival', rival: 'npc.lan_qiuye' },
              { kind: 'fate_tag', tag: 'fate.whistleblower' },
            ],
            next: null,
            fail: { effects: [{ kind: 'standing', faction: 'stewardry', delta: -30 }], next: null },
          },
          {
            id: 'extort',
            text: 'Perhaps we can both keep a secret. For a price.',
            effects: [
              { kind: 'favor', npc: 'npc.steward_pang', delta: 3 },
              { kind: 'fate_tag', tag: 'fate.ruthless' },
            ],
            next: null,
          },
        ],
      },
    },
  },
];

export const SAMPLE_QUESTS: readonly QuestDef[] = [
  {
    id: 'quest.ledger_of_lies',
    name: 'Ledger of Lies',
    giver: null,
    origin: null,
    summary: 'Someone is buying merit from the Contribution Hall. Expose it, exploit it, or join it.',
    deadline: 29,
    stages: [
      { id: 'rumor', journal: 'Pang mentioned “silver that doesn’t show in a ledger.”', onEnter: [], next: [] },
      { id: 'suspected', journal: 'Steward Pang keeps a second ledger.', onEnter: [], next: [] },
      {
        id: 'evidence',
        journal: 'You hold the second ledger. Lan Qiuye’s name is on every page.',
        onEnter: [{ kind: 'give_item', item: 'item.key_second_ledger', qty: 1, source: 'stolen' }],
        next: [],
      },
      {
        id: 'exposed',
        journal: 'The Examiner has the ledger. Lan Qiuye’s falsified merit is void.',
        onEnter: [{ kind: 'standing', faction: 'scripture_pavilion', delta: 10 }],
        next: [],
        terminal: 'success',
      },
    ],
  },
];

export const SAMPLE_FACTIONS: readonly FactionDef[] = [
  {
    id: 'stewardry',
    name: 'The Stewardry',
    hanzi: '管事院',
    leader: 'npc.steward_pang',
    seat: 'zone.contribution_hall',
    description: 'Ledgers, chores, rations and favours. Nothing moves in the Outer Sect without a Steward’s chop.',
    ranks: [
      { atLeast: -50, title: 'Troublemaker', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 0.9 }] },
      { atLeast: 0, title: 'Disciple', perks: [] },
      { atLeast: 30, title: 'Reliable Hand', perks: [{ target: { kind: 'price', market: 'hall' }, op: 'mul', value: 0.9 }] },
      { atLeast: 60, title: 'Steward’s Favourite', perks: [{ target: { kind: 'merit_gain' }, op: 'mul', value: 1.1 }] },
    ],
  },
];

export const SAMPLE_KNOWLEDGE: readonly KnowledgeDef[] = [
  {
    id: 'know.cinnabar_sheen',
    name: 'Cinnabar Sheen',
    kind: 'poison_tell',
    text: 'Mercury salts leave a mirror-gloss under pill coatings.',
    scrutinyBonus: { domain: 'alchemical', flaws: ['heavy_metal'], bonus: 20 },
  },
  {
    id: 'know.azure_cloud_inversion',
    name: 'Azure Cloud Errata',
    kind: 'scripture_pattern',
    text: 'Authentic Azure Cloud verses always send Qi down the Liver channel.',
    scrutinyBonus: { domain: 'scriptural', flaws: ['inverted_meridian'], bonus: 25 },
    manual: 'manual.azure_cloud_breathing',
    prefilledCells: 6,
  },
];

export const SAMPLE_ECHOES: readonly DaoEchoDef[] = [
  {
    id: 'echo.toxic_communion',
    name: 'Toxic Communion',
    kind: 'unlock',
    trigger: 'End a run with toxicity ≥ 90, or die of pill toxicity.',
    grants: [
      { kind: 'root', root: 'root.variant_venom' },
      { kind: 'origin', origin: 'origin.pill_poisoned_orphan' },
    ],
    burden: 0,
  },
  {
    id: 'echo.cinnabar_memory',
    name: 'Memory of Cinnabar',
    kind: 'memory',
    trigger: 'Detect, or be poisoned by, a heavy-metal pill.',
    grants: [{ kind: 'knowledge', knowledge: 'know.cinnabar_sheen' }],
    burden: 1,
  },
];

export const SAMPLE_ASSESSMENT: AssessmentConfig = {
  seats: 3,
  minLayer: 4,
  steps: 99,
  weights: { merit: 1, step: 3, duelWin: 150, layer: 40, endorsement: 100 },
  auditBaseChance: 0.35,
  foundation: { penaltyBelow: 50, penalty: -100, bonusAtLeast: 90, bonus: 50 },
};
