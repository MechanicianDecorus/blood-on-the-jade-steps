/**
 * Samsara fixtures (docs/06 §8, docs/08 M7): a life that earns every echo at
 * once, and a veteran profile built by concluding such lives through the one
 * real bridge, `concludeRun`.
 */
import { createMeta } from '../../src/core/meta/profile';
import { concludeRun } from '../../src/core/samsara/conclude';
import type { ReincarnationMetaState, RunSaveState } from '../../src/core/schema';
import { content, frozenRun } from './run';

/** A life that earns every echo at once. */
export function everything(seed: string): RunSaveState {
  return frozenRun(
    (d) => {
      d.character.afflictions.toxicity = 95;
      d.character.fateTags.push('fate.rats_friend', 'fate.ruthless', 'fate.whistleblower');
      d.world.qiyu['qiyu.drowned_moon'] = 'succeeded';
      d.stats.sparsWon = 10;
      d.deeds.push('storm_breakthrough', 'cinnabar', 'azure_errata', 'ambush_death');
      d.ended = {
        kind: 'killed',
        slot: 100,
        cause: 'test',
        assessment: { entries: [{ candidate: 'player', merit: 0, steps: 99, duelWins: 0, layer: 5, endorsements: 0, foundationAdjust: 0, eligible: true, disqualified: false, score: 0 }], promoted: [], playerRank: 1 },
      };
    },
    { seed },
  );
}

export function veteranMeta(lives = 3): ReincarnationMetaState {
  let meta = createMeta('profile.veteran');
  for (let i = 0; i < lives; i++) {
    const c = concludeRun(everything(`vet-${i}`), meta, content);
    if (!c.ok) throw new Error(c.reason);
    meta = c.meta;
  }
  return meta;
}

