/**
 * @module data/samples
 * Representative, type-checked content for every registry that later
 * milestones fill in. Mirrored verbatim in docs/07 §14 and integrity-tested in
 * tests/data/samples.test.ts. When a system lands (docs/08), its SAMPLE_*
 * entries move into that registry's own file and the sample shrinks.
 */
import type { ItemDef } from '../core/schema/index.ts';

// ── Hidden flaws (scrutiny traps) ────────────────────────────────────────────
// Moved to src/data/flaws.ts at M5 with the market and sabotage flaw pools.

// ── Combat ───────────────────────────────────────────────────────────────────
// Moved to their own registries at M3: src/data/intents.ts, enemies.ts,
// encounters.ts, techniques.ts and manuals.ts (docs/05).

// ── Items ────────────────────────────────────────────────────────────────────
export const SAMPLE_ITEMS: readonly ItemDef[] = [
  {
    id: 'item.wpn_outer_sect_sword',
    kind: 'weapon',
    name: 'Outer Sect Iron Sword',
    tier: 'mortal',
    value: 12,
    stackable: false,
    description: 'Standard issue. Balanced, forgettable.',
    tags: ['sect_issue'],
    weaponKind: 'sword',
    power: 12,
    postureDamage: 10,
    element: 'none',
    delayMult: 1.0,
    stanceBonus: { sword: 1.05 },
    modifiers: [],
  },
  {
    id: 'item.talisman_flame',
    kind: 'talisman',
    name: 'Flame Talisman',
    tier: 'mortal',
    value: 15,
    stackable: true,
    description: 'Burn to loose a fire burst at one foe.',
    tags: ['talisman'],
    technique: 'tech.talisman_fireburst',
  },
];

// ── Cultivation ──────────────────────────────────────────────────────────────
// Landed at M4 in their own registries: minigames.ts, recipes.ts, setbacks.ts
// (Qi Deviation and the limb rules), and the herbs, pills and manual copies in
// items.ts (docs/04).

// ── Character creation ───────────────────────────────────────────────────────
// Landed at M6 in their own registries: origins.ts, traits.ts, fateTags.ts.

// ── World ────────────────────────────────────────────────────────────────────
// Zones moved to src/data/zones/ at M2 and M5. The M0 sample NPC (Steward
// Pang), rival (Zhao Tiehan), chores and expedition grew into the full M5
// registries: data/npcs.ts, rivalNpcs.ts, rivals.ts, chores.ts, expeditions.ts.

// ── Fortuitous Encounter: The Drowned Moon ───────────────────────────────────
// Landed at M7 in data/qiyu.ts (the Qiyu and its five clues) and
// data/inheritance.ts (the canon, the scabbard and the forbidden art).

// ── Narrative ────────────────────────────────────────────────────────────────
// Landed at M6: the dialogue trees (dialoguesHall.ts, dialoguesGutter.ts,
// dialoguesRivals.ts), the quests (questsRival.ts, questsOrigin.ts), factions.ts,
// echoes.ts and the Assessment's numbers (assessment.ts). SAMPLE_KNOWLEDGE moved
// to knowledge.ts at M5.
