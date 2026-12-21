/**
 * @module core/combat/setup
 * Spawning a battle (docs/05 §2, §6, §8): the protagonist's kit (stats per
 * stance, power modifiers, weapon and root data, corrupted techniques) and
 * the combat rules of its afflictions and fractured meridians; enemies from
 * the encounter (rival profiles scale with the rival's current layer); AI
 * allies from rival profiles. Opening positions: one turn's delay + slot.
 */
import { activeStage, afflictionValue } from '../character/afflictions.ts';
import { deriveCharacterStats, type DerivedStats } from '../character/derive.ts';
import { applyModifiers, collectModifiers } from '../rules/modifiers.ts';
import type {
  AfflictionCombatRule,
  BattleState,
  CombatantId,
  CombatantRef,
  CombatantState,
  CombatKit,
  CombatStats,
  ContentDB,
  EncounterId,
  EnemyDef,
  Modifier,
  RelicDef,
  RunSaveState,
  Side,
  Stance,
} from '../schema/index.ts';
import { ARM_MERIDIANS, LEG_MERIDIANS, STANCES } from '../schema/index.ts';
import { WEAPON_RIDERS } from './constants.ts';
import { effectiveStats } from './stats.ts';
import { initialNextActAt } from './timeline.ts';

/** Stance the protagonist opens every battle in. */
export const OPENING_STANCE: Stance = 'guard';
export const PLAYER_ID: CombatantId = 'c.player';
/** Rival profiles: ±15% per layer between the rival's layer and the profile's (speed ±1 per layer). */
export const RIVAL_LAYER_SCALE = 0.15;

const POWER_KINDS = new Set(['stance_power', 'counter_power', 'element_power']);

function toCombatStats(d: DerivedStats): CombatStats {
  return {
    maxHp: d.max_hp,
    maxQi: d.max_qi,
    maxPosture: d.max_posture,
    attack: d.attack,
    defense: d.defense,
    qiAttack: d.qi_attack,
    qiDefense: d.qi_defense,
    speed: d.speed,
  };
}

/** Combat rules from active setback stages and fractured meridian groups (docs/05 §6). */
export function afflictionRules(run: RunSaveState, content: ContentDB): AfflictionCombatRule[] {
  const ch = run.character;
  const rules: AfflictionCombatRule[] = [];
  for (const def of content.setbacks.all) {
    const stage = activeStage(def, afflictionValue(ch, def.id));
    if (stage) rules.push(...stage.combat);
  }
  const fractured = (group: readonly string[]) => group.filter((m) => ch.meridians[m as keyof typeof ch.meridians] === 'fractured').length;
  for (const rule of content.meridianRules) {
    const count = fractured(rule.group === 'arm' ? ARM_MERIDIANS : LEG_MERIDIANS);
    if (count >= rule.fracturedAtLeast) rules.push(...rule.combat);
  }
  return rules;
}

function ruleMult(rules: readonly AfflictionCombatRule[], kind: 'max_qi_mult' | 'max_hp_mult'): number {
  let m = 1;
  for (const r of rules) if (r.kind === kind) m *= r.mult;
  return m;
}

/** Applies afflictions' max HP/Qi multipliers and a weapon's qiAttack rider. */
function finishStats(s: CombatStats, rules: readonly AfflictionCombatRule[], qiAttackMult: number): CombatStats {
  return {
    ...s,
    maxHp: Math.max(1, Math.round(s.maxHp * ruleMult(rules, 'max_hp_mult'))),
    maxQi: Math.max(0, Math.round(s.maxQi * ruleMult(rules, 'max_qi_mult'))),
    qiAttack: Math.round(s.qiAttack * qiAttackMult),
  };
}

function baseCombatant(id: CombatantId, side: Side, slot: number, ref: CombatantRef, name: string, stats: CombatStats): CombatantState {
  return {
    id,
    side,
    slot,
    controller: 'ai',
    ref,
    name,
    stats,
    hp: stats.maxHp,
    qi: stats.maxQi,
    posture: stats.maxPosture,
    stance: null,
    stanceHeldTurns: 0,
    statuses: [],
    nextActAt: 0,
    tempo: 0,
    declared: null,
    element: 'none',
    defElements: [],
    defeated: false,
    flow: 0,
    lastElement: null,
    turnsTaken: 0,
    hitSinceTurn: false,
    aiStep: 0,
    rules: [],
    kit: null,
  };
}

/** The protagonist as a stance-holding combatant. */
export function protagonistCombatant(run: RunSaveState, content: ContentDB): CombatantState {
  const ch = run.character;
  const rules = afflictionRules(run, content);
  const inst = ch.loadout.weapon === null ? undefined : run.inventory.items.find((i) => i.id === ch.loadout.weapon);
  const weaponDef = inst ? content.items.find(inst.def) : undefined;
  const weapon = weaponDef?.kind === 'weapon' ? weaponDef : undefined;
  const qiAttackMult = (weapon ? WEAPON_RIDERS[weapon.weaponKind].qiAttackMult : undefined) ?? 1;
  const root = content.roots.find(ch.root.def);
  const stanceStats = {} as Record<Stance, CombatStats>;
  const powerMods = {} as Record<Stance, Modifier[]>;
  for (const s of STANCES) {
    stanceStats[s] = finishStats(toCombatStats(deriveCharacterStats(run, content, s)), rules, qiAttackMult);
    const mods = collectModifiers(run, content, s).filter((m) => POWER_KINDS.has(m.target.kind));
    const bonus = weapon?.stanceBonus[s];
    if (bonus !== undefined && bonus !== 1) mods.push({ target: { kind: 'stance_power', stance: s }, op: 'mul', value: bonus });
    powerMods[s] = mods;
  }
  const kit: CombatKit = {
    stances: structuredCloneLoadout(ch.loadout.stances),
    stanceStats,
    powerMods,
    corrupted: ch.techniques.filter((t) => t.corrupted).map((t) => t.technique),
    weaponKind: weapon?.weaponKind ?? null,
    weaponElement: weapon?.element ?? 'none',
    weaponPosture: weapon?.postureDamage ?? 0,
    weaponDelay: weapon?.delayMult ?? 1,
    rootGrade: root?.grade ?? null,
    rootElements: [...ch.root.elements],
    rootAffinity: root?.rootAffinity ?? 1,
    offAffinity: root?.offAffinity ?? 1,
    weaknessMult: root?.weaknessMult ?? 1,
  };
  // Since M7: relics that answer a counter (the Moon-Drinking Scabbard) and the flee bonus
  // (the lucky copper). Absent when there are none, so older battles keep their shape.
  const riders = equippedRelics(run, content).flatMap((r) => (r.onCounter ? [r.onCounter] : []));
  if (riders.length > 0) kit.counterRiders = riders.map((r) => ({ stance: r.stance, restoreQi: r.restoreQi, cleanseOne: [...r.cleanseOne] }));
  const flee = applyModifiers(0, collectModifiers(run, content), { kind: 'flee' });
  if (flee !== 0) kit.fleeBonus = flee;
  const stats = finishStats(toCombatStats(deriveCharacterStats(run, content)), rules, qiAttackMult);
  const c = baseCombatant(PLAYER_ID, 'allies', 0, { kind: 'protagonist' }, ch.name, stats);
  c.controller = 'player';
  c.hp = Math.max(1, Math.min(stats.maxHp, ch.hp));
  c.qi = Math.max(0, Math.min(stats.maxQi, ch.qi));
  c.stance = OPENING_STANCE;
  c.element = ch.root.elements[0] ?? 'none';
  c.defElements = [...ch.root.elements];
  c.rules = rules;
  c.kit = kit;
  return c;
}

function equippedRelics(run: RunSaveState, content: ContentDB): RelicDef[] {
  const out: RelicDef[] = [];
  for (const id of run.character.loadout.relics) {
    const inst = id === null ? undefined : run.inventory.items.find((i) => i.id === id);
    const def = inst ? content.items.find(inst.def) : undefined;
    if (def?.kind === 'relic') out.push(def);
  }
  return out;
}

function structuredCloneLoadout(l: RunSaveState['character']['loadout']['stances']): CombatKit['stances'] {
  const out = {} as CombatKit['stances'];
  for (const s of STANCES) out[s] = { techniques: [...l[s].techniques], counterArt: l[s].counterArt, passive: l[s].passive };
  return out;
}

/** Scales a profile's stats from its own realm layer to `layer`. */
export function scaleToLayer(stats: CombatStats, fromLayer: number, layer: number): CombatStats {
  if (layer === fromLayer) return stats;
  const k = Math.max(0.5, 1 + RIVAL_LAYER_SCALE * (layer - fromLayer));
  const r = (v: number) => Math.max(1, Math.round(v * k));
  return {
    maxHp: r(stats.maxHp),
    maxQi: Math.round(stats.maxQi * k),
    maxPosture: r(stats.maxPosture),
    attack: r(stats.attack),
    defense: Math.round(stats.defense * k),
    qiAttack: r(stats.qiAttack),
    qiDefense: Math.round(stats.qiDefense * k),
    speed: Math.max(1, stats.speed + (layer - fromLayer)),
  };
}

/** An AI combatant from an enemy profile on either side. */
export function aiCombatant(def: EnemyDef, side: Side, slot: number, ref: CombatantRef, layer = def.realmLayer, name = def.name): CombatantState {
  const prefix = side === 'allies' ? 'a' : 'e';
  const c = baseCombatant(`c.${prefix}${slot}`, side, slot, ref, name, scaleToLayer(def.stats, def.realmLayer, layer));
  c.element = def.element;
  c.defElements = def.element === 'none' ? [] : [def.element];
  return c;
}

/** The layer a rival profile fights at (its rival's current layer), if it belongs to a rival. */
function rivalLayer(run: RunSaveState | null, content: ContentDB, enemy: EnemyDef): number {
  const rival = content.rivals.all.find((r) => r.combatant === enemy.id);
  const state = rival && run ? run.rivals[rival.id] : undefined;
  return state ? state.layer : enemy.realmLayer;
}

/** Fresh battle state (phase 'resolving'); call `runUntilInput` next. */
export function newBattle(encounter: EncounterId, combatants: CombatantState[], phantomsLeft = 0, closesSlot: BattleState['closesSlot'] = null): BattleState {
  for (const c of combatants) c.nextActAt = initialNextActAt(effectiveStats(c).speed, c.slot);
  return { encounter, clock: 0, turn: 0, combatants, active: null, phase: 'resolving', shiftsThisTurn: 0, phantomsLeft, log: [], closesSlot };
}

/** A battle for `encounter` from the run's protagonist (docs/05 §2). */
export function createBattle(run: RunSaveState, content: ContentDB, encounter: EncounterId, closesSlot: BattleState['closesSlot'] = null): BattleState {
  const enc = content.encounters.get(encounter);
  const hero = protagonistCombatant(run, content);
  const combatants: CombatantState[] = [hero];
  for (const a of enc.allies) {
    const rival = content.rivals.find(a.npc);
    const def = rival ? content.enemies.find(rival.combatant) : undefined;
    if (!def) continue;
    const npc = content.npcs.find(a.npc);
    combatants.push(aiCombatant(def, 'allies', a.slot, { kind: 'ally', npc: a.npc }, rivalLayer(run, content, def), npc?.name ?? def.name));
  }
  for (const e of enc.enemies) {
    const def = content.enemies.get(e.enemy);
    combatants.push(aiCombatant(def, 'enemies', e.slot, { kind: 'enemy', enemy: e.enemy }, rivalLayer(run, content, def)));
  }
  let phantoms = 0;
  for (const r of hero.rules) if (r.kind === 'phantom_intents') phantoms = Math.max(phantoms, r.perBattle);
  return newBattle(encounter, combatants, phantoms, closesSlot);
}
