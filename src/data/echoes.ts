/**
 * @module data/echoes
 * Dao Echoes (docs/06 §8.4): what the Wheel remembers between lives. Unlock
 * echoes open creation options for every later life; memory echoes are carried
 * (with burden) into one. The rules that EARN them run at the end of a run
 * (core/samsara, M7); the definitions are needed now, because origins, traits
 * and fate tags already name them. The Drowned Moon's two echoes stay pending
 * until the Qiyu lands (M7).
 */
import type { DaoEchoDef } from '../core/schema/index.ts';

export const ECHOES: readonly DaoEchoDef[] = [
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
    id: 'echo.cinnabar_memory',
    name: 'Memory of Cinnabar',
    kind: 'memory',
    trigger: 'Detect, or be poisoned by, a heavy-metal pill.',
    grants: [{ kind: 'knowledge', knowledge: 'know.cinnabar_sheen' }],
    burden: 1,
  },
  {
    id: 'echo.heaven_struck',
    name: 'Heaven-Struck',
    kind: 'unlock',
    trigger: 'Be struck down by a Heavenly Tribulation, or survive one at Layer IX.',
    grants: [
      { kind: 'origin', origin: 'origin.thunderstruck_woodcutter' },
      { kind: 'root', root: 'root.variant_lightning' },
    ],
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
    kind: 'memory',
    trigger: 'End a run Ruthless.',
    grants: [{ kind: 'knowledge', knowledge: 'know.ledger_columns' }],
    burden: 2,
  },
  {
    id: 'echo.rats_friend',
    name: 'A Rat Remembers',
    kind: 'memory',
    trigger: 'End a run as the Ninth Rat’s Friend.',
    grants: [{ kind: 'knowledge', knowledge: 'know.gutter_cant' }],
    burden: 1,
  },
];
