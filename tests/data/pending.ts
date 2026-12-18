/**
 * The pending-reference ledger (docs/07 §14.2): ids that content references
 * and later milestones must author. `core/content/validate.ts` accepts them;
 * any id that is neither defined nor listed here fails, and any listed id that
 * has since been defined fails too. Burn it down; never grow it silently.
 *
 * M1 authored: item.wpn_rusted_dagger, item.manual_nameless_fragment,
 * manual.nameless_fragment (src/data/originGear.ts).
 * M2 authored: zone.outer_courtyard (src/data/zones.ts, with the Bamboo
 * Dormitories). The other zones, their obj.* interactables and the NPCs stay
 * pending until M5.
 */
export const PENDING_REFERENCES: ReadonlySet<string> = new Set<string>([
  // items
  'item.herb_jade_lotus',
  'item.pill_heart_protecting',
  'item.key_second_ledger',
  // techniques & manuals
  'tech.talisman_fireburst',
  'tech.reflected_moon_counter',
  'manual.drowned_moon_canon',
  // npcs
  'npc.pill_master_ouyang',
  'npc.ren_jiu',
  'npc.physician_su',
  'npc.elder_wen',
  'npc.lan_qiuye',
  // quests
  'quest.masters_last_recipe',
  'quest.whose_scroll',
  'quest.spiked_blade',
  // creation & samsara
  'origin.thunderstruck_woodcutter',
  'origin.pill_poisoned_orphan',
  'trait.ledger_eye',
  'fate.ledger_buyer',
  'fate.ruthless',
  'echo.drowned_moon_glimpse',
  'echo.moon_inheritor',
  'echo.ledger_sight',
  // world
  'zone.contribution_hall',
  'zone.black_market',
  'zone.mountain_gate',
  'obj.moon_drinking_pool',
]);
