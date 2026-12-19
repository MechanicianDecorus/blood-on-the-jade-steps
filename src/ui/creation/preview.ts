/**
 * @module ui/creation/preview
 * What the creation screens show beside the draft (docs/06 §2): the problems
 * `validateCreation` finds, filed under the step that can fix them, and a live
 * preview of the disciple the draft would make: derived stats, starting
 * standings, stones, items and knowledge. The preview completes an unfinished
 * draft (missing element picks, an empty name) so the numbers move while the
 * player is still choosing; it is created with `createRun` and read through
 * the Perception Firewall like any run.
 */
import { validateCreation } from '../../core/character/creation.ts';
import { createRun } from '../../core/run/createRun.ts';
import type { PerceivedFaction } from '../../core/scrutiny/perceive.ts';
import type { DerivedStats } from '../../core/character/derive.ts';
import { ELEMENTS, type ContentDB, type CreationChoices, type ReincarnationMetaState } from '../../core/schema/index.ts';
import { selectPerceived } from '../bridge/selectors.ts';
import type { CreationStep } from './creationStore.ts';

/** Fills what the player has not chosen yet, so the preview has a body to measure. */
export function completeDraft(d: CreationChoices, content: ContentDB): CreationChoices {
  const picks = content.roots.find(d.root)?.elementPicks ?? 0;
  const elements = [...d.rootElements, ...ELEMENTS.filter((e) => !d.rootElements.includes(e))].slice(0, picks);
  return { ...d, rootElements: elements, name: d.name.trim() || 'Nameless', seed: d.seed || 'jade-0001' };
}

/** Which step can fix a validation problem (by the wording validateCreation uses). */
export function stepOf(problem: string): CreationStep {
  if (/^(name|seed)\b/.test(problem)) return 'name';
  if (/origin/.test(problem) && !/^(root|trait)/.test(problem)) return 'origin';
  if (/^(root|unknown spirit root)/.test(problem)) return 'root';
  if (/^(trait|unknown trait|traits)\b|excludes/.test(problem)) return 'traits';
  if (/echo|heirloom/.test(problem)) return 'echoes';
  return 'attributes';
}

export interface CreationPreview {
  readonly problems: readonly string[];
  readonly stats: DerivedStats | null;
  readonly factions: readonly PerceivedFaction[];
  readonly spiritStones: number;
  readonly items: readonly string[];
  readonly knowledge: readonly string[];
}

function knowledgeName(content: ContentDB, id: string): string {
  const k = content.knowledge.all.find((x) => x.id === id);
  return k ? k.name : id;
}

const cache = new WeakMap<CreationChoices, CreationPreview>();

export function previewOf(draft: CreationChoices, meta: ReincarnationMetaState, content: ContentDB): CreationPreview {
  const hit = cache.get(draft);
  if (hit) return hit;
  const problems = validateCreation(draft, meta, content);
  const made = createRun(completeDraft(draft, content), meta, content);
  const view = made.ok ? selectPerceived(made.run) : null;
  const out: CreationPreview = {
    problems,
    stats: view?.character.stats ?? null,
    factions: view?.factions ?? [],
    spiritStones: view?.inventory.spiritStones ?? 0,
    items: view ? view.inventory.items.map((i) => `${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}`) : [],
    knowledge: view ? view.world.knowledge.map((k) => knowledgeName(content, k)) : [],
  };
  cache.set(draft, out);
  return out;
}
