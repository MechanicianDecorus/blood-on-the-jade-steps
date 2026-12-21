/**
 * @module data/echoes
 * Dao Echoes (docs/06 §8.4): what the Wheel remembers between lives. The twelve
 * of the MVP, in the catalogue's order. Unlock echoes (burden 0) open creation
 * options for every later life: origins, roots, traits and heirlooms. Memory
 * echoes carry knowledge into one life, with burden (starting Heart Demon
 * += max(0, Σburden − 1)). No echo ever grants a stat (docs/06 §8.3).
 *
 * The rules that EARN them are pure predicates over the final run, in
 * core/samsara/triggers.ts (plus each Fate tag's `echoOnRunEnd` and each Qiyu's
 * `echoOnDiscover` / `echoOnSuccess`); `trigger` here is the hint the Wheel shows.
 */
import type { DaoEchoDef } from '../core/schema/index.ts';

export const ECHOES: readonly DaoEchoDef[] = [
  // ── unlock ──────────────────────────────────────────────────────────────────
  {
    id: 'echo.toxic_communion',
    name: 'Toxic Communion',
    kind: 'unlock',
    trigger: 'End a run with toxicity ≥ 90, or die of pill toxicity.',
    grants: [
      { kind: 'root', root: 'root.variant_venom' },
      { kind: 'origin', origin: 'origin.pill_poisoned_orphan' },
    ],
    burden: 0,
  },
  {
    id: 'echo.drowned_moon_glimpse',
    name: 'Glimpse of the Drowned Moon',
    kind: 'unlock',
    trigger: 'Find the Moon-Drinking Pool.',
    grants: [{ kind: 'root', root: 'root.variant_ice' }],
    burden: 0,
  },
  {
    id: 'echo.heaven_struck',
    name: 'Heaven-Struck',
    kind: 'unlock',
    trigger: 'Attempt a breakthrough during a thunderstorm.',
    grants: [{ kind: 'origin', origin: 'origin.thunderstruck_woodcutter' }],
    burden: 0,
  },
  {
    id: 'echo.ledger_sight',
    name: 'Ledger Sight',
    kind: 'unlock',
    trigger: 'End a run as a Whistleblower.',
    grants: [{ kind: 'trait', trait: 'trait.ledger_eye' }],
    burden: 0,
  },
  {
    id: 'echo.cold_eyes',
    name: 'Cold Eyes',
    kind: 'unlock',
    trigger: 'End a run Ruthless.',
    grants: [{ kind: 'trait', trait: 'trait.cold_eyes' }],
    burden: 0,
  },
  {
    id: 'echo.rats_friend',
    name: 'A Rat Remembers',
    kind: 'unlock',
    trigger: 'Befriend Ren Jiu, the Ninth Rat.',
    grants: [{ kind: 'heirloom', item: 'item.heirloom_lucky_copper' }],
    burden: 0,
  },
  {
    id: 'echo.ring_champion',
    name: 'Ring Champion',
    kind: 'unlock',
    trigger: 'Win ten formal spars in one run.',
    grants: [{ kind: 'heirloom', item: 'item.heirloom_practice_blade' }],
    burden: 0,
  },
  // ── memory ──────────────────────────────────────────────────────────────────
  {
    id: 'echo.cinnabar_memory',
    name: 'Memory of Cinnabar',
    kind: 'memory',
    trigger: 'Detect, or be poisoned by, a heavy-metal pill.',
    grants: [{ kind: 'knowledge', knowledge: 'know.cinnabar_sheen' }],
    burden: 1,
  },
  {
    id: 'echo.azure_errata',
    name: 'Azure Errata',
    kind: 'memory',
    trigger: 'Study a doctored copy of the Azure Cloud canon.',
    grants: [{ kind: 'knowledge', knowledge: 'know.azure_cloud_inversion' }],
    burden: 1,
  },
  {
    id: 'echo.moon_inheritor',
    name: 'Moon Inheritor',
    kind: 'memory',
    trigger: 'Succeed at the Inheritance of the Drowned Moon.',
    grants: [{ kind: 'clues', qiyu: 'qiyu.drowned_moon' }],
    burden: 2,
  },
  {
    id: 'echo.ambush_scars',
    name: 'Ambush Scars',
    kind: 'memory',
    trigger: 'Die in an ambush.',
    grants: [{ kind: 'knowledge', knowledge: 'know.ambush_scars' }],
    burden: 1,
  },
  {
    id: 'echo.steps_remembered',
    name: 'The Steps Remembered',
    kind: 'memory',
    trigger: 'Reach the ninety-ninth step.',
    grants: [{ kind: 'knowledge', knowledge: 'know.steps_remembered' }],
    burden: 1,
  },
];
