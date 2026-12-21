/**
 * @module audio/score/motifCells
 * The motif registry (docs/02 §10.3, docs/08 M8): eight two-bar cells for each
 * slot mode and the battle ostinato, in the notation of `score/motifs.ts`
 * (degree:beats; `b` a press bend, `t` a tremolo, `-` a rest; 0 = G3, 5 = G4,
 * 10 = G5 are the tonic, 3, 8 and 13 the fifth).
 *
 *   zhi   徵  Dawn       bright, rising, open fourths
 *   gong  宫  Morning    stately, even steps
 *   shang 商  Afternoon  warm, lilting dotted rhythms
 *   yu    羽  Night      slow, falling, pressed notes
 *
 * `next` lists each cell's weighted Markov transitions; every cell can step
 * straight into a cadence cell, so any phrase can resolve when it must
 * (tests/audio/score.test.ts holds the table to that).
 */
import type { PentatonicMode } from './pentatonic.ts';
import { buildCells, type CellSource, type MotifCell } from './motifs.ts';

const ZHI: readonly CellSource[] = [
  { id: 'zhi.rise', role: 'open', notes: '3:1 5:1 6:2 5:1 6:1 8:2', next: [['zhi.descend', 4], ['zhi.sky', 2], ['zhi.press_home', 2], ['zhi.summit', 1]] },
  { id: 'zhi.call', role: 'open', notes: '-:1 5:1 6:1 7:1 8b:2 7:1 6:1', next: [['zhi.climb', 3], ['zhi.settle', 3], ['zhi.descend', 1]] },
  { id: 'zhi.descend', role: 'move', notes: '8:1.5 7:0.5 6:1 5:1 6:2 4:2', next: [['zhi.climb', 2], ['zhi.settle', 3], ['zhi.press_home', 1]] },
  { id: 'zhi.climb', role: 'move', notes: '6:1 7:1 8:1 9:1 8t:2 6:2', next: [['zhi.settle', 3], ['zhi.press_home', 2], ['zhi.sky', 1]] },
  { id: 'zhi.sky', role: 'move', notes: '9:1 8:1 6:1 5:1 4:2 5:2', next: [['zhi.settle', 2], ['zhi.rise', 1], ['zhi.summit', 1], ['zhi.press_home', 2]] },
  { id: 'zhi.settle', role: 'cadence', notes: '6:1 5:1 4:1 3:1 4:2 5:2', next: [['zhi.rise', 2], ['zhi.summit', 1], ['zhi.press_home', 1]] },
  { id: 'zhi.press_home', role: 'cadence', notes: '7:1 6:1 5:1 6b:1 8:4', next: [['zhi.descend', 2], ['zhi.summit', 2], ['zhi.settle', 1]] },
  { id: 'zhi.summit', role: 'cadence', notes: '8:1 9:1 10:2 9:1 8:1 10:2', next: [['zhi.sky', 2], ['zhi.press_home', 2], ['zhi.settle', 1]] },
];

const GONG: readonly CellSource[] = [
  { id: 'gong.procession', role: 'open', notes: '5:2 6:1 7:1 8:2 7:2', next: [['gong.turn', 3], ['gong.press', 2], ['gong.rest', 2], ['gong.answer', 1]] },
  { id: 'gong.step', role: 'open', notes: '3:1 5:1 5:1 6:1 7:2 6:2', next: [['gong.low', 2], ['gong.rest', 3], ['gong.turn', 1]] },
  { id: 'gong.turn', role: 'move', notes: '8:1 7:1 6:1 7:1 5:2 6:2', next: [['gong.low', 2], ['gong.rest', 3], ['gong.crown', 1]] },
  { id: 'gong.press', role: 'move', notes: '7:2 8b:2 9:1 8:1 7:2', next: [['gong.turn', 2], ['gong.answer', 3], ['gong.rest', 1]] },
  { id: 'gong.low', role: 'move', notes: '6:1.5 5:0.5 3:1 4:1 5:2 3:2', next: [['gong.procession', 1], ['gong.rest', 2], ['gong.crown', 2]] },
  { id: 'gong.rest', role: 'cadence', notes: '7:1 6:1 5:2 6:1 4:1 5:2', next: [['gong.procession', 2], ['gong.answer', 1], ['gong.crown', 1]] },
  { id: 'gong.answer', role: 'cadence', notes: '9:1 8:1 7:1 6:1 7:2 8:2', next: [['gong.turn', 2], ['gong.rest', 2], ['gong.press', 1]] },
  { id: 'gong.crown', role: 'cadence', notes: '6:1 7:1 8:2 9:1 8:1 10:2', next: [['gong.press', 1], ['gong.answer', 2], ['gong.rest', 2]] },
];

const SHANG: readonly CellSource[] = [
  { id: 'shang.lilt', role: 'open', notes: '5:1.5 6:0.5 7:1 6:1 5:2 3:2', next: [['shang.sway', 3], ['shang.amber', 2], ['shang.hearth', 1], ['shang.call', 1]] },
  { id: 'shang.call', role: 'open', notes: '-:1 6:1 7:1 8:1 7b:2 6:2', next: [['shang.wave', 2], ['shang.high', 2], ['shang.amber', 2]] },
  { id: 'shang.high', role: 'move', notes: '8:1.5 9:0.5 8:1 7:1 6:2 7:2', next: [['shang.wave', 2], ['shang.eaves', 2], ['shang.amber', 1]] },
  { id: 'shang.sway', role: 'move', notes: '4:1 5:1 6:1 5:1 4:2 3:2', next: [['shang.amber', 3], ['shang.hearth', 2], ['shang.lilt', 1]] },
  { id: 'shang.wave', role: 'move', notes: '7:1 8:1 9:2 8:1 7:1 6:2', next: [['shang.amber', 3], ['shang.high', 1], ['shang.eaves', 1]] },
  { id: 'shang.amber', role: 'cadence', notes: '6:1 7:1 6:1 4:1 5:4', next: [['shang.high', 2], ['shang.hearth', 1], ['shang.eaves', 1]] },
  { id: 'shang.eaves', role: 'cadence', notes: '9:1.5 8:0.5 7:1 6:1 7:1 8:3', next: [['shang.wave', 2], ['shang.amber', 2], ['shang.hearth', 1]] },
  { id: 'shang.hearth', role: 'cadence', notes: '4:1 3:1 4:1 2:1 3:4', next: [['shang.lilt', 2], ['shang.sway', 1], ['shang.amber', 2]] },
];

const YU: readonly CellSource[] = [
  { id: 'yu.lament', role: 'open', notes: '5:2 7:1 6:1 5:2 3:2', next: [['yu.well', 3], ['yu.fall', 2], ['yu.sigh', 1], ['yu.ground', 1]] },
  { id: 'yu.night', role: 'open', notes: '-:2 3:1 5:1 6b:2 5:2', next: [['yu.sigh', 3], ['yu.moon', 2], ['yu.drift', 1]] },
  { id: 'yu.sigh', role: 'move', notes: '6:1 7:1 8b:2 7:1 6:1 5:2', next: [['yu.drift', 2], ['yu.moon', 2], ['yu.fall', 1]] },
  { id: 'yu.well', role: 'move', notes: '3:1 4:1 5:1 4:1 2:2 3:2', next: [['yu.moon', 2], ['yu.ground', 2], ['yu.night', 1]] },
  { id: 'yu.drift', role: 'move', notes: '8:2 7:1 5:1 6:2 4:2', next: [['yu.well', 2], ['yu.fall', 2], ['yu.moon', 1]] },
  { id: 'yu.moon', role: 'cadence', notes: '6:1 5:1 4:1 2:1 3:2 5:2', next: [['yu.sigh', 2], ['yu.fall', 1], ['yu.ground', 1]] },
  { id: 'yu.fall', role: 'cadence', notes: '7:1 6:1 5:1 4:1 5b:1 3:3', next: [['yu.lament', 1], ['yu.well', 2], ['yu.moon', 2]] },
  { id: 'yu.ground', role: 'cadence', notes: '4:2 2:1 1:1 2:1 3:1 0:2', next: [['yu.night', 1], ['yu.well', 2], ['yu.fall', 1]] },
];

/** Battle (tension 3): low tremolo ostinati on the tonic, fifth and octave (轮指). */
const OSTINATO: readonly CellSource[] = [
  { id: 'ostinato.drive', role: 'open', notes: '0t:1 3:0.5 5:0.5 3t:1 5:0.5 3:0.5 0t:2 3:1 5:1', next: [['ostinato.lift', 2], ['ostinato.hammer', 2], ['ostinato.recoil', 1]] },
  { id: 'ostinato.stalk', role: 'open', notes: '5t:1 3:0.5 5:0.5 6t:1 5:1 3t:2 0:1 3:1', next: [['ostinato.lift', 2], ['ostinato.recoil', 2], ['ostinato.drive', 1]] },
  { id: 'ostinato.lift', role: 'move', notes: '3t:2 5:0.5 3:0.5 2:1 3t:2 5:1 6:1', next: [['ostinato.hammer', 2], ['ostinato.recoil', 2]] },
  { id: 'ostinato.hammer', role: 'cadence', notes: '0:0.5 3:0.5 5:0.5 3:0.5 0:0.5 3:0.5 5t:1 0:0.5 3:0.5 5:0.5 8:0.5 5t:2', next: [['ostinato.drive', 2], ['ostinato.lift', 1], ['ostinato.recoil', 1]] },
  { id: 'ostinato.recoil', role: 'cadence', notes: '5:0.5 6:0.5 5:0.5 3:0.5 5t:2 3:0.5 2:0.5 0:1 3t:2', next: [['ostinato.stalk', 2], ['ostinato.hammer', 1], ['ostinato.lift', 1]] },
];

export const MOTIF_CELLS: Readonly<Record<'zhi' | 'gong' | 'shang' | 'yu', readonly MotifCell[]>> = {
  zhi: buildCells(ZHI),
  gong: buildCells(GONG),
  shang: buildCells(SHANG),
  yu: buildCells(YU),
};

export const OSTINATO_CELLS: readonly MotifCell[] = buildCells(OSTINATO);

/** The cells for a mode (the slot modes have their own; `jue` borrows gong's). */
export function cellsFor(mode: PentatonicMode): readonly MotifCell[] {
  return mode === 'jue' ? MOTIF_CELLS.gong : MOTIF_CELLS[mode];
}
