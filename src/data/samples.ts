/**
 * @module data/samples
 * Representative, type-checked content for every registry that later
 * milestones fill in. Mirrored verbatim in docs/07 §14 and integrity-tested in
 * tests/data/samples.test.ts. When a system lands (docs/08), its SAMPLE_*
 * entries move into that registry's own file and the sample shrinks.
 */
import type { ClueDef, ItemDef, QiyuDef } from '../core/schema/index.ts';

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
// Landed at M6 in their own registries: origins.ts, traits.ts, fateTags.ts.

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
// Landed at M6: the dialogue trees (dialoguesHall.ts, dialoguesGutter.ts,
// dialoguesRivals.ts), the quests (questsRival.ts, questsOrigin.ts), factions.ts,
// echoes.ts and the Assessment's numbers (assessment.ts). SAMPLE_KNOWLEDGE moved
// to knowledge.ts at M5.
