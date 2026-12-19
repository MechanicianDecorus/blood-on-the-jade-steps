/**
 * @module ui/creation/creationStore
 * The creation screens' draft (docs/06 §2, docs/08 M6): seven steps, Origin →
 * Spirit Root → Attributes → Traits → Echoes & Heirloom → Name & Seed →
 * Confirm, over one `CreationChoices` draft and the meta profile it is checked
 * against (the default empty meta until the Wheel turns in M7). Presentation
 * state only; the run is created through `gameStore.newRun` on Confirm.
 */
import { create } from 'zustand';
import { createMeta } from '../../core/meta/profile.ts';
import { REPLAY_PROFILE } from '../../core/run/replay.ts';
import type { CreationChoices, Element, ReincarnationMetaState, TraitId } from '../../core/schema/index.ts';

export const CREATION_STEPS = ['origin', 'root', 'attributes', 'traits', 'echoes', 'name', 'confirm'] as const;
export type CreationStep = (typeof CREATION_STEPS)[number];

export const STEP_LABEL: Readonly<Record<CreationStep, string>> = {
  origin: 'Origin',
  root: 'Spirit Root',
  attributes: 'Attributes',
  traits: 'Traits',
  echoes: 'Echoes & Heirloom',
  name: 'Name & Seed',
  confirm: 'Confirm',
};

export function blankDraft(seed: string): CreationChoices {
  return {
    name: '',
    origin: 'origin.fallen_apothecary',
    root: 'root.dual',
    rootElements: [],
    attributeSpend: {},
    traits: [],
    carriedEchoes: [],
    heirloom: null,
    seed,
  };
}

export interface CreationState {
  readonly step: CreationStep;
  readonly draft: CreationChoices;
  readonly meta: ReincarnationMetaState;
  begin(seed: string, meta?: ReincarnationMetaState): void;
  go(step: CreationStep): void;
  patch(change: Partial<CreationChoices>): void;
  toggleElement(e: Element, picks: number): void;
  toggleTrait(id: TraitId): void;
}

export const useCreationStore = create<CreationState>()((set) => ({
  step: 'origin',
  draft: blankDraft('jade-0001'),
  meta: createMeta(REPLAY_PROFILE),
  begin: (seed, meta = createMeta(REPLAY_PROFILE)) => set({ step: 'origin', draft: blankDraft(seed), meta }),
  go: (step) => set({ step }),
  patch: (change) => set((s) => ({ draft: { ...s.draft, ...change } })),
  toggleElement: (e, picks) =>
    set((s) => {
      const have = s.draft.rootElements;
      if (have.includes(e)) return { draft: { ...s.draft, rootElements: have.filter((x) => x !== e) } };
      // At the limit, the oldest pick gives way.
      const next = [...have, e];
      return { draft: { ...s.draft, rootElements: next.slice(Math.max(0, next.length - picks)) } };
    }),
  toggleTrait: (id) =>
    set((s) => {
      const have = s.draft.traits;
      return { draft: { ...s.draft, traits: have.includes(id) ? have.filter((t) => t !== id) : [...have, id] } };
    }),
}));
