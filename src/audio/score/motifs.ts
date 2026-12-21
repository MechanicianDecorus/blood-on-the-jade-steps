/**
 * @module audio/score/motifs
 * The motif grammar of the procedural score (docs/02 §10.3, docs/08 M8).
 * Melodies are built from two-bar motif cells (`score/motifCells.ts`) written
 * in a compact text notation over the degrees of the slot's pentatonic mode:
 *
 *   `5:1`    degree 5 (the tonic an octave up) for one beat
 *   `6b:2`   degree 6 for two beats, reached by a press bend (按音): plucked a
 *            whole tone below and pressed up onto the note
 *   `3t:2`   degree 3 for two beats as a tremolo (轮指)
 *   `-:1`    a beat of rest
 *
 * Degrees index the mode's scale from G3 (0) over three octaves, so 0, 5, 10
 * and 15 are the tonic and 3, 8 and 13 the fifth in every mode the slots use
 * (zhi, gong, shang and yu all have a perfect fifth on their fourth degree).
 * Cells chain by weighted Markov transitions; a phrase opens on an `open` cell
 * and resolves on a `cadence` cell, which ends on the tonic or the fifth.
 * Pure: no Web Audio, no clock; `rand` is a presentation PRNG.
 */
import { SCORE_ROOT_MIDI } from './cues.ts';
import { scaleMidi, type PentatonicMode } from './pentatonic.ts';

export type Articulation = 'pluck' | 'press' | 'tremolo';

export interface MotifStep {
  /** Scale degree (0 = G3, the tonic), or null for a rest. */
  readonly degree: number | null;
  readonly beats: number;
  readonly art: Articulation;
}

export type CellRole = 'open' | 'move' | 'cadence';

export interface MotifCell {
  readonly id: string;
  readonly role: CellRole;
  readonly steps: readonly MotifStep[];
  /** Weighted Markov transitions: `[cell id, weight]`. */
  readonly next: readonly (readonly [string, number])[];
}

/** Authoring form of a cell (`motifCells.ts`). */
export interface CellSource {
  readonly id: string;
  readonly role: CellRole;
  readonly notes: string;
  readonly next: readonly (readonly [string, number])[];
}

export const BAR_BEATS = 4;
/** Every cell is two bars of 4/4. */
export const CELL_BEATS = 2 * BAR_BEATS;
/** Octaves of scale a cell may use above G3. */
export const MOTIF_OCTAVES = 3;
/** Degrees that resolve: the tonic and the fifth in each octave. */
export const CADENCE_DEGREES: readonly number[] = [0, 3, 5, 8, 10, 13, 15];

const TOKEN = /^(-|\d+)([bt]?):(\d+(?:\.\d+)?)$/;

/** Parses the cell notation; throws on a malformed token (content bugs fail at load). */
export function parseCell(text: string): MotifStep[] {
  return text
    .trim()
    .split(/\s+/)
    .map((token) => {
      const m = TOKEN.exec(token);
      if (!m) throw new Error(`motif: bad token "${token}" in "${text}"`);
      const beats = Number(m[3]);
      if (!(beats > 0)) throw new Error(`motif: zero-length token "${token}"`);
      const degree = m[1] === '-' ? null : Number(m[1]);
      const art: Articulation = m[2] === 'b' ? 'press' : m[2] === 't' ? 'tremolo' : 'pluck';
      return { degree, beats, art };
    });
}

export function buildCells(sources: readonly CellSource[]): MotifCell[] {
  return sources.map((s) => ({ id: s.id, role: s.role, steps: parseCell(s.notes), next: s.next }));
}

/** The mode's notes from G3 over three octaves (index = degree). */
export function motifScale(mode: PentatonicMode): number[] {
  return scaleMidi(SCORE_ROOT_MIDI, mode, MOTIF_OCTAVES);
}

/** MIDI notes a phrase may resolve on in this mode (tonic and fifth, every octave). */
export function cadenceNotes(mode: PentatonicMode): number[] {
  const scale = motifScale(mode);
  return CADENCE_DEGREES.flatMap((d) => (scale[d] === undefined ? [] : [scale[d] as number]));
}

/** The last sounding degree of a cell. */
export function lastDegree(cell: MotifCell): number | null {
  for (let i = cell.steps.length - 1; i >= 0; i--) {
    const d = cell.steps[i]?.degree;
    if (d !== null && d !== undefined) return d;
  }
  return null;
}

export function isCadenceCell(cell: MotifCell): boolean {
  const d = lastDegree(cell);
  return d !== null && CADENCE_DEGREES.includes(d);
}

function weighted<T>(options: readonly (readonly [T, number])[], rand: () => number): T | undefined {
  const total = options.reduce((s, [, w]) => s + w, 0);
  if (!(total > 0)) return undefined;
  let r = rand() * total;
  for (const [value, w] of options) {
    r -= w;
    if (r < 0) return value;
  }
  return options.at(-1)?.[0];
}

/**
 * A Markov walk of `count` cells: an opener (or `start`), then authored
 * transitions; the last step takes only transitions into a cadence cell, so
 * every phrase resolves. Cells with no cadence successor fall back to any
 * cadence cell (the content test forbids that case).
 */
export function chainCells(cells: readonly MotifCell[], count: number, rand: () => number, start?: MotifCell): MotifCell[] {
  const byId = new Map(cells.map((c) => [c.id, c]));
  const openers = cells.filter((c) => c.role === 'open');
  const cadences = cells.filter((c) => c.role === 'cadence');
  const first = start ?? openers[Math.floor(rand() * openers.length) % Math.max(1, openers.length)] ?? cells[0];
  if (!first) return [];
  const chain: MotifCell[] = [first];
  while (chain.length < count) {
    const from = chain[chain.length - 1] as MotifCell;
    const last = chain.length === count - 1;
    const options = from.next.flatMap(([id, w]) => {
      const c = byId.get(id);
      return c && (!last || c.role === 'cadence') ? [[c, w] as const] : [];
    });
    const next = weighted(options, rand) ?? cadences[Math.floor(rand() * cadences.length) % Math.max(1, cadences.length)];
    if (!next) break;
    chain.push(next);
  }
  return chain;
}
