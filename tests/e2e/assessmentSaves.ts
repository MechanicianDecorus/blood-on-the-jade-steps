/**
 * Day 30 saves for the browser checks (docs/08 M6 gate). They come from the
 * cautious bot's golden replay (tests/fixtures/replays), stepped command by
 * command through the pure reducer and cut at the moments the Assessment
 * screen shows:
 *   eve        Day 29 night, the last idle moment: one rest opens the Dawn audit
 *   morning    the climb done, the final hold played, before the bracket
 *   bracket    the final fought, before the verdict
 * Each is the save text the browser keeps under STORAGE_KEYS.run, so a page
 * can load it the way a returning player would.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STORAGE_KEYS } from '../../src/core/constants.ts';
import { serializeRun } from '../../src/core/persistence/serialize.ts';
import { reduce } from '../../src/core/run/reduce.ts';
import { replay, type GoldenReplay } from '../../src/core/run/replay.ts';
import type { RunSaveState } from '../../src/core/schema/index.ts';
import { buildContentDB } from '../../src/data/index.ts';

export const RUN_KEY = STORAGE_KEYS.run;

export interface AssessmentSaves {
  readonly eve: string;
  readonly morning: string;
  readonly bracket: string;
}

const idle = (r: RunSaveState): boolean => !r.pending && !r.battle && !r.dialogue;

export function assessmentSaves(file = 'cautious-jade-0001.json'): AssessmentSaves {
  const content = buildContentDB();
  const golden = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'replays', file), 'utf8')) as GoldenReplay;
  const start = replay({ ...golden, commands: [] }, content);
  if (!start.ok) throw new Error(start.errors.join('; '));
  let run = start.run;
  let eve: RunSaveState | null = null;
  let morning: RunSaveState | null = null;
  let bracket: RunSaveState | null = null;
  for (const cmd of golden.commands) {
    run = reduce(run, cmd, content).run;
    const a = run.assessment;
    if (!a && run.calendar.slot === 115 && idle(run)) eve = run;
    const me = a?.candidates.find((c) => c.candidate === 'player');
    if (!morning && a?.phase === 'morning' && me?.steps !== null && idle(run)) morning = run;
    if (a?.phase === 'afternoon' && a.round === 2 && a.duel === null && a.bracket.every((m) => m.winner !== null) && idle(run)) bracket = run;
  }
  if (!eve || !morning || !bracket) throw new Error(`${file} never reached every Day 30 moment`);
  return { eve: serializeRun(eve), morning: serializeRun(morning), bracket: serializeRun(bracket) };
}
