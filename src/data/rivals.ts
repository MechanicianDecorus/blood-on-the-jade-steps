/**
 * @module data/rivals
 * The six rivals' simulation profiles (docs/03 §5, docs/06 §6.1): roots, where
 * they start, how fast they grow, what they like to do with a slot and how
 * they cheat. Simulated every slot on the 'rivals' stream (core/rivals).
 *
 * Growth and weights are tuned by tools/balance.ts so that, with a passive
 * disciple, the 3rd-seat cutoff lands near 1,300 (docs/03 §5.5). Arc quests
 * other than Lan's and Zhao's arrive with the quest layer (M6).
 */
import type { RivalDef } from '../core/schema/index.ts';

export const RIVALS: readonly RivalDef[] = [
  {
    id: 'npc.lan_qiuye',
    archetype: 'Steward’s niece',
    root: { grade: 'single', state: { def: 'root.single_heavenly', elements: ['water'] } },
    startLayer: 3,
    startMerit: 60,
    growth: { cultivationPerSlot: [34, 48], meritPerChore: [18, 28], meritPerSpar: [30, 45] },
    combatant: 'enemy.rival_lan_qiuye',
    weights: { cultivate: 34, chore: 22, alchemy: 6, spar: 10, expedition: 4, bribe: 8, sabotage: 6, scheme: 0, rest: 10 },
    sabotage: { aggression: 55, methods: ['ledger_forgery', 'bribe_appraiser', 'false_rumor'], targeting: 'nearest_above' },
    arc: 'quest.ledger_of_lies',
  },
  {
    id: 'npc.zhao_tiehan',
    archetype: 'Brute',
    root: { grade: 'dual', state: { def: 'root.dual', elements: ['earth', 'metal'] } },
    startLayer: 2,
    startMerit: 40,
    growth: { cultivationPerSlot: [24, 36], meritPerChore: [15, 25], meritPerSpar: [30, 50] },
    combatant: 'enemy.rival_zhao_tiehan',
    weights: { cultivate: 30, chore: 15, alchemy: 0, spar: 25, expedition: 10, bribe: 0, sabotage: 10, scheme: 0, rest: 10 },
    sabotage: { aggression: 60, methods: ['spike_blade', 'hire_ambush'], targeting: 'nearest_above' },
    arc: 'quest.spiked_blade',
  },
  {
    id: 'npc.mo_xianling',
    archetype: 'Alchemist',
    root: { grade: 'dual', state: { def: 'root.dual', elements: ['fire', 'wood'] } },
    startLayer: 2,
    startMerit: 50,
    growth: { cultivationPerSlot: [26, 38], meritPerChore: [16, 26], meritPerSpar: [25, 40] },
    combatant: 'enemy.rival_mo_xianling',
    weights: { cultivate: 30, chore: 20, alchemy: 18, spar: 8, expedition: 6, bribe: 0, sabotage: 8, scheme: 0, rest: 10 },
    sabotage: { aggression: 45, methods: ['adulterate_herbs'], targeting: 'nearest_above' },
    arc: null,
  },
  {
    id: 'npc.gu_shen',
    archetype: 'Scholar-copyist',
    root: { grade: 'single', state: { def: 'root.single_heavenly', elements: ['metal'] } },
    startLayer: 3,
    startMerit: 30,
    growth: { cultivationPerSlot: [32, 46], meritPerChore: [14, 24], meritPerSpar: [25, 40] },
    combatant: 'enemy.rival_gu_shen',
    weights: { cultivate: 38, chore: 20, alchemy: 4, spar: 8, expedition: 4, bribe: 0, sabotage: 8, scheme: 0, rest: 18 },
    sabotage: { aggression: 50, methods: ['doctor_manual'], targeting: 'leader' },
    arc: null,
  },
  {
    id: 'npc.hua_yue',
    archetype: 'Charmer',
    root: { grade: 'tri', state: { def: 'root.tri', elements: ['wood', 'fire', 'water'] } },
    startLayer: 2,
    startMerit: 45,
    growth: { cultivationPerSlot: [22, 32], meritPerChore: [16, 26], meritPerSpar: [25, 40] },
    combatant: 'enemy.rival_hua_yue',
    weights: { cultivate: 28, chore: 22, alchemy: 6, spar: 10, expedition: 6, bribe: 0, sabotage: 6, scheme: 10, rest: 12 },
    sabotage: { aggression: 40, methods: ['false_rumor'], targeting: 'leader' },
    arc: null,
  },
  {
    id: 'npc.ren_jiu',
    archetype: 'Survivor',
    root: { grade: 'mottled', state: { def: 'root.mottled', elements: ['wood', 'fire', 'earth', 'metal', 'water'] } },
    startLayer: 1,
    startMerit: 10,
    growth: { cultivationPerSlot: [16, 24], meritPerChore: [16, 26], meritPerSpar: [20, 35] },
    combatant: 'enemy.rival_ren_jiu',
    weights: { cultivate: 30, chore: 30, alchemy: 4, spar: 10, expedition: 10, bribe: 0, sabotage: 6, scheme: 0, rest: 10 },
    sabotage: { aggression: 70, methods: ['hire_ambush', 'false_rumor'], targeting: 'player', onlyIfBetrayed: true },
    arc: null,
  },
];
