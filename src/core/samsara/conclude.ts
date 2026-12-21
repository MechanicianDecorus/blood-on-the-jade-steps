/**
 * @module core/samsara/conclude
 * `concludeRun` (docs/06 §8.5): the ONLY function that takes both a run and a
 * meta profile (tests/core/samsara/bridge.test.ts). `reduce` never sees meta;
 * `createRun` reads meta once and copies what a life may carry. When a life
 * ends, the Wheel:
 *
 *   1. reads the run's end record (an unfinished run is refused);
 *   2. evaluates the echo triggers (core/samsara/triggers.ts);
 *   3. merges into a copy of meta, without duplicates: echoes; the unlocks of
 *      unlock echoes (origins, roots, traits, heirlooms); the knowledge of memory
 *      echoes (the pool they carry); memorable clues → `cluesRemembered`; solved
 *      lattice cells → `scriptureFragments`; karma +1 per virtuous or ruthless tag;
 *   4. pushes a RunSummary with its epitaph (most recent first, at most
 *      META_HISTORY_CAP).
 *
 * Idempotent by `runId`: concluding a life the history already holds returns
 * the profile unchanged. The caller persists the new meta and deletes the run
 * save (ui/store.ts). Samsara grants options and knowledge, never stats.
 */
import { META_HISTORY_CAP } from '../constants.ts';
import type { ContentDB, EchoId, ReincarnationMetaState, RunSaveState, RunSummary } from '../schema/index.ts';
import { cloneJson } from '../util/json.ts';
import { epitaph } from './epitaph.ts';
import { earnedEchoes } from './triggers.ts';

export type Conclusion =
  | {
      readonly ok: true;
      readonly meta: ReincarnationMetaState;
      readonly summary: RunSummary;
      /** Every echo the life earned. */
      readonly earned: readonly EchoId[];
      /** The earned echoes the profile did not hold before. */
      readonly fresh: readonly EchoId[];
      /** True when this life was concluded already (nothing changed). */
      readonly repeat: boolean;
    }
  | { readonly ok: false; readonly reason: string };

const add = <T>(list: T[], value: T): void => {
  if (!list.includes(value)) list.push(value);
};

export function summarize(run: RunSaveState, content: ContentDB, earned: readonly EchoId[]): RunSummary {
  return {
    runId: run.runId,
    seed: run.seed,
    origin: run.character.origin,
    root: run.character.root.def,
    end: run.ended?.kind ?? 'abandoned',
    endedAtSlot: run.ended?.slot ?? run.calendar.slot,
    assessmentRank: run.ended?.assessment?.playerRank ?? null,
    echoesEarned: [...earned],
    fateTags: [...run.character.fateTags],
    epitaph: epitaph(run, content),
  };
}

export function concludeRun(run: RunSaveState, meta: ReincarnationMetaState, content: ContentDB): Conclusion {
  if (!run.ended) return { ok: false, reason: 'the life has not ended' };
  const seen = meta.history.find((h) => h.runId === run.runId);
  if (seen) return { ok: true, meta, summary: seen, earned: seen.echoesEarned, fresh: [], repeat: true };

  const next = cloneJson(meta);
  const earned = earnedEchoes(run, content);
  const fresh = earned.filter((id) => !meta.echoes.includes(id));
  next.totalRuns += 1;

  for (const id of earned) {
    add(next.echoes, id);
    const def = content.echoes.get(id);
    for (const g of def.grants) {
      if (g.kind === 'origin') add(next.unlockedOrigins, g.origin);
      else if (g.kind === 'root') add(next.unlockedRoots, g.root);
      else if (g.kind === 'trait') add(next.unlockedTraits, g.trait);
      else if (g.kind === 'heirloom') add(next.heirlooms, g.item);
      else if (g.kind === 'knowledge') add(next.knowledge, g.knowledge);
    }
  }

  for (const id of run.world.clues) if (content.clues.find(id)?.memorable) add(next.cluesRemembered, id);

  for (const [manual, progress] of Object.entries(run.character.manuals)) {
    if (!progress || progress.solvedCells.length === 0) continue;
    const known = next.scriptureFragments[manual as keyof typeof next.scriptureFragments] ?? [];
    next.scriptureFragments[manual as keyof typeof next.scriptureFragments] = [...new Set([...known, ...progress.solvedCells])].sort((a, b) => a - b);
  }

  for (const id of run.character.fateTags) {
    const polarity = content.fateTags.find(id)?.polarity;
    if (polarity === 'virtuous') next.karma.virtuous += 1;
    else if (polarity === 'ruthless') next.karma.ruthless += 1;
  }

  const summary = summarize(run, content, earned);
  next.history = [summary, ...next.history].slice(0, META_HISTORY_CAP);
  return { ok: true, meta: next, summary, earned, fresh, repeat: false };
}
