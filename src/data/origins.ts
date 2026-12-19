/**
 * @module data/origins
 * The six origins (docs/06 §2.4): four open from the first life, two unlocked
 * by Dao Echoes. Each grants bonuses after the point-buy, starting goods and
 * knowledge, opening standings and grudges, and (for the four base origins)
 * its own quest, which opens on the first morning (`exclusiveQuests`). Every
 * origin also carries the sect's standard-issue sword manual.
 */
import type { OriginDef } from '../core/schema/index.ts';

const SWORD_MANUAL = { item: 'item.manual_outer_sect_sword', qty: 1 } as const;

export const ORIGINS: readonly OriginDef[] = [
  {
    id: 'origin.fallen_apothecary',
    name: 'Fallen Apothecary Apprentice',
    epithet: 'Ash-Stained Hands',
    description:
      'Your master sold a tainted longevity pill to a magistrate and hanged for it. You know poisons by smell — and the Pill Pavilion knows your face.',
    attributeBonus: { spirit: 2, comprehension: 1 },
    skillBonus: { alchemy: 25, social_perception: 5 },
    startingSpiritStones: 25,
    startingItems: [
      { item: 'item.wpn_rusted_dagger', qty: 1 },
      { item: 'item.herb_dewdrop_grass', qty: 3 },
      { item: 'item.herb_jade_lotus', qty: 1 },
      SWORD_MANUAL,
    ],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.cinnabar_sheen'],
    startingFlags: ['flag.origin_apothecary'],
    standing: { pill_pavilion: -20, gutter_lantern: 10 },
    attitudes: [{ npc: 'npc.pill_master_ouyang', attitude: -25, reason: 'Your master’s disgrace stained her pavilion.' }],
    exclusiveQuests: ['quest.masters_last_recipe'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.disgraced_duelist',
    name: 'Disgraced Mortal Duelist',
    epithet: 'The Thrown Blade',
    description:
      'You were paid to lose a duel in the river towns and lost it too well: the other man died. You came up the mountain to be someone else. Zhao Tiehan was his cousin.',
    attributeBonus: { constitution: 2, agility: 1 },
    skillBonus: { martial_insight: 25 },
    startingSpiritStones: 15,
    startingItems: [{ item: 'item.wpn_outer_sect_sword', qty: 1 }, SWORD_MANUAL],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.duelist_eye'],
    startingFlags: ['flag.origin_duelist'],
    standing: { martial_hall: 10 },
    attitudes: [{ npc: 'npc.zhao_tiehan', attitude: -20, reason: 'The man you killed in the river towns was his cousin.' }],
    exclusiveQuests: ['quest.the_thrown_duel'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.desperate_beggar',
    name: 'Desperate Beggar with a Stolen Scroll Fragment',
    epithet: 'Gutter-Born',
    description:
      'You stole a scroll fragment from a dying cultivator in a ditch and talked your way through the Mountain Gate. Nobody vouches for you. Somebody wants that scroll back.',
    attributeBonus: { willpower: 2, agility: 1 },
    skillBonus: { subterfuge: 20, social_perception: 10 },
    startingSpiritStones: 5,
    startingItems: [{ item: 'item.manual_nameless_fragment', qty: 1 }, SWORD_MANUAL],
    startingManuals: ['manual.outer_sect_sword', 'manual.nameless_fragment'],
    startingKnowledge: [],
    startingFlags: ['flag.origin_beggar'],
    standing: { stewardry: -15, gutter_lantern: 20 },
    attitudes: [{ npc: 'npc.ren_jiu', attitude: 20, reason: 'You shared a bridge in the rain, once.' }],
    exclusiveQuests: ['quest.whose_scroll'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.exiled_heir',
    name: 'Exiled Branch-Clan Heir',
    epithet: 'Lan of the Lesser Hall',
    description:
      'The lesser branch of the Lan clan backed the wrong uncle. You kept the name, a jade pendant and forty stones. Your cousin Qiuye kept everything else, and came up the mountain first.',
    attributeBonus: { comprehension: 2, willpower: 1 },
    skillBonus: { scripture_insight: 20, social_perception: 10 },
    startingSpiritStones: 40,
    startingItems: [{ item: 'item.relic_branch_jade_pendant', qty: 1 }, SWORD_MANUAL],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.clan_seal_cuts'],
    startingFlags: ['flag.origin_heir'],
    standing: { stewardry: 10, scripture_pavilion: 10 },
    attitudes: [{ npc: 'npc.lan_qiuye', attitude: -30, reason: 'You are her cast-out cousin, and a reminder.' }],
    exclusiveQuests: ['quest.blood_of_the_branch'],
    unlock: { kind: 'base' },
  },
  {
    id: 'origin.thunderstruck_woodcutter',
    name: 'Thunderstruck Woodcutter',
    epithet: 'Heaven’s Wrong Address',
    description:
      'Lightning took the tree, the ox and most of your hearing, and left something humming in your bones. The sect tested you twice to be sure it was not a joke.',
    attributeBonus: { constitution: 1, spirit: 2 },
    skillBonus: { martial_insight: 10 },
    startingSpiritStones: 10,
    startingItems: [{ item: 'item.wpn_wood_axe', qty: 1 }, SWORD_MANUAL],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: [],
    startingFlags: ['flag.origin_woodcutter'],
    standing: {},
    attitudes: [],
    exclusiveQuests: [],
    unlock: { kind: 'echo', echo: 'echo.heaven_struck' },
  },
  {
    id: 'origin.pill_poisoned_orphan',
    name: 'Pill-Poisoned Orphan',
    epithet: 'Raised on Residue',
    description:
      'A back-alley alchemist fed you his failures for six years and wrote down what happened. He is dead. You are not, which surprised you both.',
    attributeBonus: { spirit: 1, willpower: 2 },
    skillBonus: { alchemy: 15 },
    startingSpiritStones: 10,
    startingItems: [SWORD_MANUAL],
    startingManuals: ['manual.outer_sect_sword'],
    startingKnowledge: ['know.cinnabar_sheen'],
    // The first Toxic Collapse is shrugged off (core/rules/setbacks.ts TOXIC_WARD).
    startingFlags: ['flag.origin_orphan', 'flag.toxic_ward'],
    standing: { gutter_lantern: 10 },
    attitudes: [{ npc: 'npc.physician_su', attitude: 10, reason: 'She has read about cases like yours, and never met one.' }],
    exclusiveQuests: [],
    startingAfflictions: { foundationPurity: 70, toxicity: 30 },
    unlock: { kind: 'echo', echo: 'echo.toxic_communion' },
  },
];
