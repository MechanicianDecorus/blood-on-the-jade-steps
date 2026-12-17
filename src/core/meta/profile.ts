/**
 * @module core/meta/profile
 * A fresh Samsara profile (docs/06 §8). The meta root holds horizontal unlocks
 * and knowledge only; base content is always available, so every list starts
 * empty. `concludeRun` (M7) is the only writer after creation.
 */
import { META_SCHEMA_VERSION } from '../constants.ts';
import type { ReincarnationMetaState } from '../schema/index.ts';

export function createMeta(profileId: string): ReincarnationMetaState {
  return {
    schemaVersion: META_SCHEMA_VERSION,
    profileId,
    totalRuns: 0,
    echoes: [],
    unlockedOrigins: [],
    unlockedRoots: [],
    unlockedTraits: [],
    heirlooms: [],
    knowledge: [],
    scriptureFragments: {},
    cluesRemembered: [],
    karma: { virtuous: 0, ruthless: 0 },
    history: [],
  };
}
