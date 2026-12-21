/**
 * @module audio/score/compose
 * The score sequencer (docs/02 §10.3, docs/08 M8): one arrangement and a
 * presentation PRNG in, one phrase of timed `ScoreEvent`s out. Pure, so the
 * director only renders and schedules what this returns.
 *
 *   guzheng   the melody: a Markov chain of the mode's cells (`motifs.ts`),
 *             thinned at tension 0; pressed notes bend up onto their pitch
 *   tremolo   the battle ostinato's 轮指 notes (and tremolo steps in a cell)
 *   dizi      on odd phrases (from tension 1): held answers an octave up,
 *             entering a beat after each bar's strongest note, ending on the
 *             phrase's cadence note
 *   drum      beats 1 and 3 (tension 2), a battle pattern (tension 3)
 *   drone     the low tonic under the whole phrase
 *   bell      every downbeat (boss), every other bar (slow: the inheritance)
 *   reverse_guzheng  a reversed pluck swelling into the next downbeat
 *
 * A phrase is whole bars long, its rest bars included. `scoreRng(seed, slot)`
 * seeds phrasing per run and slot (docs/02 §10.3); it never touches `run.rng`.
 */
import { fnv1a32 } from '../../core/rng/hash.ts';
import { presentationRng, SCORE_ROOT_MIDI } from './cues.ts';
import { cellsFor, OSTINATO_CELLS } from './motifCells.ts';
import { BAR_BEATS, CELL_BEATS, chainCells, lastDegree, motifScale, type MotifCell } from './motifs.ts';
import type { Arrangement, DrumPattern } from './tension.ts';

export type ScoreVoice = 'guzheng' | 'tremolo' | 'dizi' | 'drum' | 'drone' | 'bell' | 'reverse_guzheng';

export interface ScoreEvent {
  readonly voice: ScoreVoice;
  /** The sounding pitch (a pressed note's target). */
  readonly midi: number;
  /** Seconds from the phrase start. */
  readonly at: number;
  /** Seconds the note is held (sustained voices) or its nominal length. */
  readonly length: number;
  readonly gain: number;
  /** Press bend: plucked this many semitones below `midi`, then pressed up. */
  readonly bend?: number;
  readonly pan?: number;
  /** Accent (drums): the downbeat of a bar. */
  readonly accent?: boolean;
}

export interface ScorePhrase {
  readonly events: readonly ScoreEvent[];
  /** Length in seconds, whole bars including the rest after it. */
  readonly seconds: number;
  readonly cells: readonly string[];
  readonly arrangement: Arrangement;
}

/** The presentation PRNG for a run seed and slot (docs/02 §10.3). */
export function scoreRng(seed: string, slot: number): () => number {
  return presentationRng(fnv1a32(`${seed}:${slot}`));
}

/** Drum hits per bar (beats from the bar's start) and the accent on the first. */
export const DRUM_PATTERNS: Readonly<Record<Exclude<DrumPattern, 'none'>, readonly number[]>> = {
  one_three: [0, 2],
  battle: [0, 1.5, 2, 3, 3.5],
  battle_light: [0, 2, 3.5],
};

const GAIN = { guzheng: 0.34, cadence: 0.42, tremolo: 0.3, dizi: 0.2, drum: 0.3, drone: 0.15, bell: 0.28, reversed: 0.22 } as const;
const PAN = { guzheng: -0.18, dizi: 0.28 } as const;
/** Odds that a non-final note sounds at tension 0 (sparse). */
const SPARSE_KEEP = 0.55;
/** Seconds of a reversed pluck (its peak lands on the downbeat). */
export const REVERSED_SECONDS = 1.6;

const between = (range: readonly [number, number], rand: () => number) => range[0] + Math.floor(rand() * (range[1] - range[0] + 1));

function melody(cells: readonly MotifCell[], arr: Arrangement, beat: number, rand: () => number): ScoreEvent[] {
  const scale = motifScale(arr.mode);
  const out: ScoreEvent[] = [];
  let at = 0;
  const steps = cells.flatMap((c) => c.steps);
  const lastSounding = steps.reduce((idx, s, i) => (s.degree !== null ? i : idx), -1);
  steps.forEach((s, i) => {
    const t = at;
    at += s.beats;
    if (s.degree === null) return;
    const final = i === lastSounding;
    if (arr.melody === 'sparse' && !final && rand() > SPARSE_KEEP) return;
    const midi = scale[s.degree] ?? SCORE_ROOT_MIDI;
    const tremolo = s.art === 'tremolo';
    out.push({
      voice: tremolo ? 'tremolo' : 'guzheng',
      midi,
      at: t * beat,
      length: s.beats * beat,
      gain: final ? GAIN.cadence : tremolo ? GAIN.tremolo : GAIN.guzheng,
      ...(s.art === 'press' ? { bend: 2 } : {}),
      pan: PAN.guzheng + (rand() - 0.5) * 0.2,
    });
  });
  return out;
}

/** The dizi's answer: per bar, the strongest note an octave up, a beat later; the last on the cadence. */
function diziAnswer(cells: readonly MotifCell[], arr: Arrangement, beat: number): ScoreEvent[] {
  const scale = motifScale(arr.mode);
  const up = (d: number) => (scale[d + 5] !== undefined ? d + 5 : d);
  const out: ScoreEvent[] = [];
  const bars = cells.length * 2;
  const steps = cells.flatMap((c) => c.steps);
  for (let bar = 0; bar < bars; bar++) {
    const lo = bar * BAR_BEATS;
    let at = 0;
    let best: { degree: number; beats: number } | null = null;
    for (const s of steps) {
      if (at >= lo && at < lo + BAR_BEATS && s.degree !== null && (!best || s.beats > best.beats)) best = { degree: s.degree, beats: s.beats };
      at += s.beats;
    }
    const last = bar === bars - 1;
    const degree = last ? lastDegree(cells[cells.length - 1] as MotifCell) : best?.degree;
    if (degree === null || degree === undefined) continue;
    const midi = scale[up(degree)] ?? SCORE_ROOT_MIDI + 12;
    out.push({ voice: 'dizi', midi, at: (lo + 1) * beat, length: (last ? 3 : 2.5) * beat, gain: GAIN.dizi, pan: PAN.dizi });
  }
  return out;
}

function drums(pattern: DrumPattern, bars: number, beat: number, intensity: number): ScoreEvent[] {
  if (pattern === 'none') return [];
  const hits = DRUM_PATTERNS[pattern];
  const level = 0.7 + 0.6 * Math.min(1, Math.max(0, intensity));
  const out: ScoreEvent[] = [];
  for (let bar = 0; bar < bars; bar++) {
    for (const b of hits) {
      const accent = b === 0;
      out.push({ voice: 'drum', midi: SCORE_ROOT_MIDI - 24, at: (bar * BAR_BEATS + b) * beat, length: beat, gain: GAIN.drum * level * (accent ? 1.15 : 0.8), accent });
    }
    // Desperate fights add a ghost note before the fourth beat.
    if (pattern !== 'one_three' && intensity >= 0.6) {
      out.push({ voice: 'drum', midi: SCORE_ROOT_MIDI - 22, at: (bar * BAR_BEATS + 2.75) * beat, length: beat / 2, gain: GAIN.drum * 0.45 });
    }
  }
  return out;
}

/**
 * One phrase. `index` counts phrases since the arrangement began (the dizi
 * answers odd ones); `intensity` (0–1, battle only) lifts the drums.
 */
export function composePhrase(arr: Arrangement, index: number, rand: () => number, intensity = 0.5): ScorePhrase {
  const beat = 60 / arr.bpm;
  const bar = BAR_BEATS * beat;
  const count = between(arr.cells, rand);
  const pool = arr.melody === 'ostinato' ? OSTINATO_CELLS : cellsFor(arr.mode);
  const cells = chainCells(pool, count, rand);
  const playBars = (cells.length * CELL_BEATS) / BAR_BEATS;
  const bars = playBars + between(arr.restBars, rand);
  const events: ScoreEvent[] = [...melody(cells, arr, beat, rand)];
  if (arr.dizi && index % 2 === 1) events.push(...diziAnswer(cells, arr, beat));
  events.push(...drums(arr.drums, playBars, beat, intensity));
  if (arr.drone) events.push({ voice: 'drone', midi: SCORE_ROOT_MIDI - 12, at: 0, length: playBars * bar, gain: GAIN.drone });
  if (arr.bells === 'downbeats') for (let b = 0; b < playBars; b++) events.push({ voice: 'bell', midi: SCORE_ROOT_MIDI, at: b * bar, length: bar, gain: GAIN.bell * (b === 0 ? 1 : 0.7) });
  if (arr.bells === 'slow') for (let b = 0; b < playBars; b += 2) events.push({ voice: 'bell', midi: SCORE_ROOT_MIDI + 12, at: b * bar, length: 2 * bar, gain: GAIN.bell });
  if (arr.reversed) {
    const fifth = motifScale(arr.mode)[8] ?? SCORE_ROOT_MIDI + 19;
    for (let b = 1; b < playBars; b += 2) events.push({ voice: 'reverse_guzheng', midi: fifth, at: (b + 1) * bar - REVERSED_SECONDS, length: REVERSED_SECONDS, gain: GAIN.reversed, pan: 0.15 });
  }
  events.sort((a, b) => a.at - b.at);
  return { events, seconds: bars * bar, cells: cells.map((c) => c.id), arrangement: arr };
}
