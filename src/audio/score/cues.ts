/**
 * @module audio/score/cues
 * What the soundscape plays for each DomainEvent (docs/02 §10.2–10.3), as
 * pure data: a list of `Cue`s (patch, MIDI note, delay, level). The director
 * renders and schedules them; tests read them directly. Phrases use the time
 * slot's pentatonic mode and a presentation PRNG (never the sim's `run.rng`).
 * A battle's own blows are scored in `battle.ts`; here only its start and end.
 */
import type { DomainEvent, TimeSlot } from '../../core/schema/index.ts';
import { SLOT_MODES, scaleMidi } from './pentatonic.ts';

export type Patch = 'guzheng' | 'bowl';

export interface Cue {
  readonly patch: Patch;
  readonly midi: number;
  /** Seconds after the event. */
  readonly delay: number;
  readonly gain: number;
  /** Guzheng press bend in semitones. */
  readonly bend?: number;
  /** Guzheng brightness 0–1 (a muted, dark pluck for refusals). */
  readonly brightness?: number;
  readonly pan?: number;
}

/** Root of every mode's scale: G3. The modes rotate the degrees above it. */
export const SCORE_ROOT_MIDI = 55;

/** Slot gong pitch, dawn highest (docs/02 §10.2). */
export const SLOT_GONG_MIDI: Readonly<Record<TimeSlot, number>> = { dawn: 72, morning: 67, afternoon: 64, night: 60 };

/** The breakthrough's bell cluster: four bowls a pentatonic chord apart, struck in a quick roll. */
export const BREAKTHROUGH_BELLS: readonly { readonly midi: number; readonly delay: number; readonly gain: number }[] = [
  { midi: 72, delay: 0, gain: 0.5 },
  { midi: 79, delay: 0.07, gain: 0.38 },
  { midi: 76, delay: 0.15, gain: 0.32 },
  { midi: 84, delay: 0.24, gain: 0.28 },
];

/** The slot's scale over two octaves above the root. */
export function slotScale(slot: TimeSlot): number[] {
  return scaleMidi(SCORE_ROOT_MIDI, SLOT_MODES[slot], 2);
}

/** Uniform [0, 1) presentation PRNG (mulberry32). */
export function presentationRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(xs: readonly T[], rand: () => number): T => xs[Math.floor(rand() * xs.length) % xs.length] as T;

/**
 * A short guzheng phrase: a stepwise walk through the scale that ends on the
 * tonic or the fifth (docs/02 §10.3), one note every `beat` seconds.
 */
export function phrase(slot: TimeSlot, length: number, rand: () => number, start = 0, beat = 0.42): Cue[] {
  const scale = slotScale(slot);
  const cadence = [5, 8, 10]; // tonic an octave up, the fifth, the tonic two octaves up
  let at = 3 + Math.floor(rand() * 6);
  const cues: Cue[] = [];
  for (let i = 0; i < length; i++) {
    const last = i === length - 1;
    if (last) at = pick(cadence, rand);
    const midi = scale[Math.max(0, Math.min(scale.length - 1, at))] ?? SCORE_ROOT_MIDI;
    const lilt = i % 2 === 1 ? beat * 0.25 : 0;
    cues.push({ patch: 'guzheng', midi, delay: start + i * beat + lilt, gain: last ? 0.42 : 0.34, bend: last && rand() < 0.5 ? 2 : 0, pan: (rand() - 0.5) * 0.6 });
    at += rand() < 0.65 ? 1 : -1;
    if (rand() < 0.25) at += rand() < 0.5 ? 2 : -2;
  }
  return cues;
}

/** The cues for one event, in the slot that is current after it. */
export function cuesFor(event: DomainEvent, slot: TimeSlot, rand: () => number): Cue[] {
  switch (event.type) {
    case 'slot_advanced':
      return [{ patch: 'bowl', midi: SLOT_GONG_MIDI[event.timeSlot], delay: 0, gain: 0.5 }, ...phrase(event.timeSlot, 3, rand, 1.4)];
    case 'zone_entered':
      return phrase(slot, 2, rand, 0.1, 0.3);
    case 'examined': {
      const scale = slotScale(slot);
      // A slot-costing spot answers with a pressed, bending fifth: a small "this matters".
      if (event.consumesSlot) return [{ patch: 'guzheng', midi: scale[8] ?? 74, delay: 0, gain: 0.4, bend: 2 }];
      return [{ patch: 'guzheng', midi: pick(scale.slice(5, 10), rand), delay: 0, gain: 0.3 }];
    }
    case 'denied':
      return [{ patch: 'guzheng', midi: SCORE_ROOT_MIDI - 12, delay: 0, gain: 0.3, brightness: 0.1 }];
    case 'breakthrough':
      // The Breakthrough Flourish (docs/08 M8): a cluster of temple bells, then a rising phrase.
      return [...BREAKTHROUGH_BELLS.map((b) => ({ patch: 'bowl' as const, ...b })), ...phrase(slot, 5, rand, 0.9, 0.22)];
    case 'run_ended':
      return [{ patch: 'bowl', midi: SLOT_GONG_MIDI.night - 12, delay: 0, gain: 0.6 }];
    case 'battle_started':
      // A low gong, then a falling pressed note: the stage clears for a duel.
      return [
        { patch: 'bowl', midi: SCORE_ROOT_MIDI - 7, delay: 0, gain: 0.55 },
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI, delay: 0.5, gain: 0.4, bend: -2, brightness: 0.5 },
      ];
    case 'battle_ended': {
      if (event.outcome === 'victory') return [{ patch: 'bowl', midi: SLOT_GONG_MIDI.dawn - 12, delay: 0, gain: 0.5 }, ...phrase(slot, 4, rand, 0.5, 0.2)];
      if (event.outcome === 'defeat') return [{ patch: 'bowl', midi: SCORE_ROOT_MIDI - 12, delay: 0, gain: 0.6 }];
      // Fled: two dark plucks stepping down.
      return [
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI + 5, delay: 0, gain: 0.32, brightness: 0.3 },
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI, delay: 0.28, gain: 0.3, brightness: 0.2 },
      ];
    }
    // ── The living sect (M5) ──
    case 'traded':
      // Coins on the counter: two bright plucks, higher for a sale.
      return [
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI + (event.side === 'sell' ? 24 : 19), delay: 0, gain: 0.28 },
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI + (event.side === 'sell' ? 28 : 24), delay: 0.09, gain: 0.24 },
      ];
    case 'scrutiny': {
      const scale = slotScale(slot);
      // The told verdict only: a clean fifth, an uneasy bend, or a low pressed warning.
      if (event.perceived === 'flawed') return [{ patch: 'guzheng', midi: SCORE_ROOT_MIDI - 5, delay: 0, gain: 0.42, bend: -1, brightness: 0.35 }];
      if (event.perceived === 'suspicious') return [{ patch: 'guzheng', midi: scale[6] ?? 67, delay: 0, gain: 0.36, bend: 1 }];
      return [{ patch: 'guzheng', midi: scale[7] ?? 72, delay: 0, gain: 0.26, brightness: 0.6 }];
    }
    case 'eavesdropped':
      if (event.noticed) return [{ patch: 'guzheng', midi: SCORE_ROOT_MIDI - 12, delay: 0, gain: 0.34, brightness: 0.15 }];
      return phrase(slot, event.heard ? 2 : 1, rand, 0, 0.5).map((c) => ({ ...c, gain: c.gain * 0.55, brightness: 0.4 }));
    case 'trace_found':
      // Evidence: a bowl and a falling pressed note.
      return [
        { patch: 'bowl', midi: SLOT_GONG_MIDI.afternoon, delay: 0, gain: 0.4 },
        { patch: 'guzheng', midi: SCORE_ROOT_MIDI + 12, delay: 0.35, gain: 0.36, bend: -2 },
      ];
    case 'accused':
      return event.upheld
        ? [{ patch: 'bowl', midi: SLOT_GONG_MIDI.morning, delay: 0, gain: 0.55 }, ...phrase(slot, 3, rand, 0.5, 0.25)]
        : [{ patch: 'bowl', midi: SCORE_ROOT_MIDI - 10, delay: 0, gain: 0.55 }];
    case 'rival_exposed':
      return [{ patch: 'bowl', midi: event.expelled ? SCORE_ROOT_MIDI - 7 : SCORE_ROOT_MIDI, delay: 0, gain: 0.45 }];
    case 'rumor':
      return [{ patch: 'guzheng', midi: SCORE_ROOT_MIDI - 2, delay: 0, gain: 0.26, brightness: 0.2, bend: -1 }];
    case 'clue_found':
      return phrase(slot, 3, rand, 0, 0.18);
    default:
      return [];
  }
}
