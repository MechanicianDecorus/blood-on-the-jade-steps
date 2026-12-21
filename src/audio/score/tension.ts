/**
 * @module audio/score/tension
 * The tension director (docs/02 §10.3, docs/08 M8). `TensionState` 0–3 is
 * read only from what the disciple can see (the perceived run, docs/01 §4.1):
 *
 *   days left     fewer than 5 days to the Assessment              +1
 *   the board     the public rank (apparent merit) below the 3rd seat +1
 *   setbacks      any active setback (Qi Deviation, Heart Demon,
 *                 Toxicity ≥ 60, an injury, a fractured meridian)   +1
 *   severe        Qi Deviation ≥ 3, Heart Demon ≥ 3 or a crippling
 *                 injury                                            +1
 *
 * capped at 2 outside battle; a battle is 3. The title, creation and the
 * Wheel rest at 0, and the Inheritance Trial at 1. `arrange` turns a tension
 * (and, in battle, the arena's `ArenaDef.music`) into an arrangement:
 *
 *   0  guzheng solo, sparse, 60 bpm, long reverb
 *   1  the dizi answers, 72 bpm
 *   2  drums on beats 1 and 3, a drone, 84 bpm, yu phrasing in every slot
 *   3  a guzheng tremolo ostinato (轮指) over a drum pattern, 108 bpm;
 *      spar = light drums in the slot's mode, danger = + drone,
 *      boss = + drone and a bell on every downbeat,
 *      inheritance = + slow bells and the reversed guzheng
 */
import { ASSESSMENT_DAY, CAMPAIGN_DAYS, INJURY_MAX, INNER_SECT_SEATS } from '../../core/constants.ts';
import type { PerceivedRun } from '../../core/scrutiny/perceive.ts';
import type { TimeSlot } from '../../core/schema/index.ts';
import { SLOT_MODES, type PentatonicMode } from './pentatonic.ts';

export const TENSION_STATES = [0, 1, 2, 3] as const;
export type TensionState = (typeof TENSION_STATES)[number];

/** `ArenaDef.music` (engine/assets/schema.ts), restated: audio does not import the engine. */
export const ARENA_MUSIC = ['spar', 'danger', 'boss', 'inheritance'] as const;
export type ArenaMusic = (typeof ARENA_MUSIC)[number];

/** Where the score is playing. */
export type ScoreScene = 'title' | 'creation' | 'explore' | 'battle' | 'trial' | 'wheel';

export interface TensionInput {
  readonly scene: ScoreScene;
  /** Days until the Assessment (Day 30). */
  readonly daysLeft: number;
  /** The disciple's place on the public merit board (1 = first), or null with no run. */
  readonly rank: number | null;
  readonly seats: number;
  /** Active setbacks the disciple knows of. */
  readonly setbacks: number;
  readonly severe: boolean;
  /** In battle: the arena's music. */
  readonly music: ArenaMusic | null;
}

/** Days left below which the Assessment presses (docs/02 §10.3). */
export const DAYS_PRESSING = 5;
/** Toxicity from which it counts as a setback (and is heard, docs/02 §10.4). */
export const TOXICITY_AUDIBLE = 60;

/** The tension inputs from the perceived run (null: no run, as on the title). */
export function tensionInput(view: PerceivedRun | null, scene: ScoreScene, music: ArenaMusic | null): TensionInput {
  if (!view) return { scene, daysLeft: CAMPAIGN_DAYS, rank: null, seats: INNER_SECT_SEATS, setbacks: 0, severe: false, music };
  const a = view.character.afflictions;
  const fractured = Object.values(view.character.meridians).some((c) => c === 'fractured');
  const setbacks = [a.qiDeviation >= 1, a.heartDemon >= 1, a.toxicity >= TOXICITY_AUDIBLE, a.injury >= 1, fractured].filter(Boolean).length;
  const ahead = view.rivals.filter((r) => !r.expelled && r.merit > view.merit.net).length;
  return {
    scene,
    daysLeft: Math.max(0, ASSESSMENT_DAY - view.calendar.day),
    rank: 1 + ahead,
    seats: INNER_SECT_SEATS,
    setbacks,
    severe: a.qiDeviation >= 3 || a.heartDemon >= 3 || a.injury >= INJURY_MAX,
    music,
  };
}

export function tensionOf(i: TensionInput): TensionState {
  switch (i.scene) {
    case 'battle':
      return 3;
    case 'trial':
      return 1;
    case 'title':
    case 'creation':
    case 'wheel':
      return 0;
    case 'explore': {
      const pressure =
        (i.daysLeft < DAYS_PRESSING ? 1 : 0) + (i.rank !== null && i.rank > i.seats ? 1 : 0) + (i.setbacks > 0 ? 1 : 0) + (i.severe ? 1 : 0);
      return Math.min(2, pressure) as TensionState;
    }
  }
}

export type MelodyStyle = 'sparse' | 'full' | 'ostinato';
export type DrumPattern = 'none' | 'one_three' | 'battle' | 'battle_light';

export interface Arrangement {
  readonly tension: TensionState;
  readonly music: ArenaMusic | null;
  readonly scene: ScoreScene;
  readonly bpm: number;
  readonly mode: PentatonicMode;
  readonly melody: MelodyStyle;
  /** The dizi answers every other phrase. */
  readonly dizi: boolean;
  readonly drums: DrumPattern;
  readonly drone: boolean;
  readonly bells: 'none' | 'downbeats' | 'slow';
  /** Reversed guzheng swells into the downbeats (the inheritance). */
  readonly reversed: boolean;
  /** Reverb send for the score's voices. */
  readonly reverb: number;
  /** Bars of silence after a phrase: [min, max]. */
  readonly restBars: readonly [number, number];
  /** Cells per phrase: [min, max]. */
  readonly cells: readonly [number, number];
}

type Base = Omit<Arrangement, 'tension' | 'music' | 'scene' | 'mode'>;

/** The arrangement per tension (docs/02 §10.3 table). */
export const TENSION_ARRANGEMENTS: Readonly<Record<TensionState, Base>> = {
  0: { bpm: 60, melody: 'sparse', dizi: false, drums: 'none', drone: false, bells: 'none', reversed: false, reverb: 0.62, restBars: [2, 4], cells: [2, 2] },
  1: { bpm: 72, melody: 'full', dizi: true, drums: 'none', drone: false, bells: 'none', reversed: false, reverb: 0.45, restBars: [1, 2], cells: [2, 3] },
  2: { bpm: 84, melody: 'full', dizi: true, drums: 'one_three', drone: true, bells: 'none', reversed: false, reverb: 0.4, restBars: [0, 1], cells: [2, 3] },
  3: { bpm: 108, melody: 'ostinato', dizi: false, drums: 'battle', drone: false, bells: 'none', reversed: false, reverb: 0.28, restBars: [0, 0], cells: [2, 2] },
};

/** What the arena's music changes on top of tension 3 (docs/02 §10.3 "Arena music"). */
const ARENA_OVERLAY: Readonly<Record<ArenaMusic, Partial<Base> & { readonly slotMode?: boolean }>> = {
  spar: { drums: 'battle_light', slotMode: true },
  danger: { drone: true },
  boss: { drone: true, bells: 'downbeats' },
  inheritance: { bells: 'slow', reversed: true },
};

export function arrange(tension: TensionState, slot: TimeSlot, music: ArenaMusic | null, scene: ScoreScene): Arrangement {
  const base = TENSION_ARRANGEMENTS[tension];
  // Tension 2 and every battle but a friendly spar phrase in yu, whatever the slot.
  let mode: PentatonicMode = tension >= 2 ? 'yu' : SLOT_MODES[slot];
  let out: Base = base;
  if (tension === 3 && music) {
    const { slotMode, ...overlay } = ARENA_OVERLAY[music];
    out = { ...base, ...overlay };
    if (slotMode) mode = SLOT_MODES[slot];
  } else if (music === 'inheritance') {
    // The Inheritance Trial: the pool's colour, slow and still.
    out = { ...base, bpm: 60, bells: 'slow', reversed: true, drums: 'none', drone: false, reverb: 0.65 };
  }
  if (scene === 'wheel') {
    // The Wheel turns at night: yu, slow bells, no hurry.
    mode = 'yu';
    out = { ...out, bells: 'slow' };
  }
  return { ...out, tension, music, scene, mode };
}
