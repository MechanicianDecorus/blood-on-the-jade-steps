/**
 * @module data/samples
 * Representative, type-checked content for every registry that later
 * milestones fill in. Mirrored verbatim in docs/07 §14 and integrity-tested in
 * tests/data/samples.test.ts. When a system lands (docs/08), its SAMPLE_*
 * entries move into that registry's own file and the sample shrinks.
 */
import type {
  AssessmentConfig,
  ClueDef,
  DaoEchoDef,
  DialogueTree,
  FactionDef,
  FateTagDef,
  ItemDef,
  OriginDef,
  QiyuDef,
  QuestDef,
  TraitDef,
} from '../core/schema/index.ts';

// ── Hidden flaws (scrutiny traps) ────────────────────────────────────────────
// Moved to src/data/flaws.ts at M5 with the market and sabotage flaw pools.

// ── Combat ───────────────────────────────────────────────────────────────────
// Moved to their own registries at M3: src/data/intents.ts, enemies.ts,
// encounters.ts, techniques.ts and manuals.ts (docs/05).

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
];

// ── Cultivation ──────────────────────────────────────────────────────────────
// Landed at M4 in their own registries: minigames.ts, recipes.ts, setbacks.ts
// (Qi Deviation and the limb rules), and the herbs, pills and manual copies in
// items.ts (docs/04).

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
      { item: 'item.herb_jade_lotus', qty: 1 },
      { item: 'item.manual_outer_sect_sword', qty: 1 },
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
    startingItems: [
      { item: 'item.manual_nameless_fragment', qty: 1 },
      { item: 'item.manual_outer_sect_sword', qty: 1 },
    ],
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
// Zones moved to src/data/zones/ at M2 and M5. The M0 sample NPC (Steward
// Pang), rival (Zhao Tiehan), chores and expedition grew into the full M5
// registries: data/npcs.ts, rivalNpcs.ts, rivals.ts, chores.ts, expeditions.ts.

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

// SAMPLE_KNOWLEDGE moved to src/data/knowledge.ts at M5 (scrutiny bonuses, docs/06 §4.2).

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
