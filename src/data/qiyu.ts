/**
 * @module data/qiyu
 * The Fortuitous Encounter (奇遇) and its clues (docs/04 §8): the Inheritance of
 * the Drowned Moon at the ninth landing of the Jade Steps. Five clues from five
 * systems (docs/04 §8.1), each wired where it is found:
 *
 *   sweepers_lament      Old Sweeper Bai at Dawn (attitude ≥ 10, or help him sweep once)  dialoguesGutter.ts
 *   pavilion_marginalia  the rotted manual in the Scripture Pavilion, scriptural 45        zones/scripturePavilion.ts
 *   stele_rubbing        the Misty Foothills shrine, scripture_insight 40                  expeditions.ts
 *   silver_scale         Lame Feng for 30 Spirit Stones, or a Drowned Valley ruin          dialoguesGutter.ts, expeditions.ts
 *   yue_ballad           Auntie Rong humming at Night in the Black Market, social 50       npcs.ts
 *
 * The trigger and the trial are pure (core/qiyu/trigger.ts, core/qiyu/trial.ts);
 * the rewards live in data/inheritance.ts.
 */
import type { ClueDef, QiyuDef } from '../core/schema/index.ts';

export const CLUES: readonly ClueDef[] = [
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
    text: 'A “river scale” cold as frost that smells of the pool beneath the old steps. Hold it and your hand stops shaking.',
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

export const QIYU: readonly QiyuDef[] = [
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
    locationClues: ['clue.sweepers_lament', 'clue.pavilion_marginalia'],
    guaranteeWindow: true,
    clues: [
      'clue.sweepers_lament',
      'clue.pavilion_marginalia',
      'clue.stele_rubbing',
      'clue.silver_scale',
      'clue.yue_ballad',
    ],
    trial: {
      strokes: 7,
      showTicksPerStroke: 40,
      inputWindowTicks: 18,
      tolerance: 1,
      moonlightTicks: 2400,
      doubleFrom: 5,
      cloudTicks: 480,
    },
    rewards: [
      {
        kind: 'manual',
        manual: 'manual.drowned_moon_canon',
        // Still Water Heart steadies the foundation once, on learning (docs/04 §8.3).
        effects: [{ kind: 'cure', setback: 'impure_foundation', amount: 20 }],
      },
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
