/**
 * @module ui/bridge/world
 * The living sect as the diorama shows it (docs/02 §7, docs/03 §6), derived
 * from the PERCEIVED run only: the folk standing in this zone (with their
 * sprites from content) and the subjects that shimmer because the disciple's
 * own told verdict on them is `suspicious` (a look at a site or a person, or a
 * sensed trace). Memoised per perceived view, so the scene sees stable arrays.
 */
import type { PerceivedRun } from '../../core/scrutiny/perceive.ts';
import type { FolkSpec } from '../../engine/diorama/Folk.tsx';
import { gameContent } from '../store.ts';

const folkCache = new WeakMap<PerceivedRun, readonly FolkSpec[]>();
const shimmerCache = new WeakMap<PerceivedRun, readonly string[]>();
const NONE: readonly never[] = [];

export function folkSpecs(view: PerceivedRun | null): readonly FolkSpec[] {
  if (!view) return NONE;
  let out = folkCache.get(view);
  if (!out) {
    out = view.world.present.map((p) => ({
      id: p.npc,
      name: p.name,
      sprite: gameContent.npcs.get(p.npc).sprite,
      tile: p.at,
      doing: p.doing,
      eavesdrop: p.eavesdrop,
    }));
    folkCache.set(view, out);
  }
  return out;
}

/** Ids whose perceived verdict is `suspicious` and nothing firmer (docs/02 §7). */
export function shimmerSubjects(view: PerceivedRun | null): readonly string[] {
  if (!view) return NONE;
  let out = shimmerCache.get(view);
  if (!out) {
    const ids = new Set<string>();
    for (const [subject, look] of Object.entries(view.world.looks)) if (look.verdict === 'suspicious') ids.add(subject);
    for (const t of view.world.evidence) if (t.status === 'suspicion') ids.add(t.site);
    // A site already proven (evidence found there) no longer merely shimmers.
    for (const t of view.world.evidence) if (t.status === 'evidence' && view.world.looks[t.site]?.verdict !== 'suspicious') ids.delete(t.site);
    out = [...ids].sort();
    shimmerCache.set(view, out);
  }
  return out;
}
