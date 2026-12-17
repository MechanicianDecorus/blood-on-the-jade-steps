/**
 * @module audio/score/pentatonic
 * Pure music theory for the procedural score (docs/02 §10.3): the five Chinese
 * pentatonic modes and equal-tempered frequencies. No Web Audio here, so it is
 * unit-tested headlessly; src/audio/engine turns NoteEvents into sound.
 */

/** Semitone offsets of the gong-mode pentatonic: 宫 商 角 徵 羽. */
const GONG_STEPS = [0, 2, 4, 7, 9] as const;

export const PENTATONIC_MODES = ['gong', 'shang', 'jue', 'zhi', 'yu'] as const;
export type PentatonicMode = (typeof PENTATONIC_MODES)[number];

/** Rotations of the gong scale: each mode starts on a different degree. */
export function modeSteps(mode: PentatonicMode): number[] {
  const rotation = PENTATONIC_MODES.indexOf(mode);
  const steps: number[] = [];
  for (let i = 0; i < 5; i++) {
    const idx = (rotation + i) % 5;
    const base = GONG_STEPS[idx] as number;
    const first = GONG_STEPS[rotation] as number;
    steps.push((base - first + 12) % 12);
  }
  return steps;
}

/** Equal temperament, A4 = 440 Hz. */
export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** MIDI notes of `mode` rooted at `rootMidi` across `octaves` octaves (ascending). */
export function scaleMidi(rootMidi: number, mode: PentatonicMode, octaves: number): number[] {
  const steps = modeSteps(mode);
  const notes: number[] = [];
  for (let o = 0; o < octaves; o++) for (const s of steps) notes.push(rootMidi + o * 12 + s);
  notes.push(rootMidi + octaves * 12);
  return notes;
}

/**
 * Time-slot → mode mapping (docs/02 §10.3): bright Zhi at dawn, stately Gong in
 * the morning, warm Shang in the afternoon, melancholy Yu at night.
 */
export const SLOT_MODES = {
  dawn: 'zhi',
  morning: 'gong',
  afternoon: 'shang',
  night: 'yu',
} as const satisfies Record<'dawn' | 'morning' | 'afternoon' | 'night', PentatonicMode>;
