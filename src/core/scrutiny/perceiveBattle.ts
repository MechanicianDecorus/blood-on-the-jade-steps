/**
 * @module core/scrutiny/perceiveBattle
 * The Perception Firewall for battles (docs/01 §4.1, docs/05 §5.3). A copy of
 * what the protagonist can see: every combatant's public state and, for a
 * declared intent, ONLY its `shown` face (name, class, telegraph, targets,
 * charge) — never `DeclaredIntent.intent`, so Heart Demon phantoms stay
 * phantoms until they execute. Also withheld: AI sequence positions, the
 * phantoms left this battle (its countdown would betray a phantom), and the
 * `corrupted` marks on the protagonist's techniques.
 *
 * The player's options are pre-digested for the HUD and bots: techniques of
 * every stance with usability, shift cost, Counter-Arts (greyed when a
 * fractured meridian downgrades them), belt items, flee odds and timeline
 * previews for each action's delay (the hover reordering, docs/05 §2).
 */
import { deriveCharacterStats } from '../character/derive.ts';
import { WAIT_DELAY_MULT } from '../combat/constants.ts';
import { resolveOutcome } from '../combat/formulas.ts';
import { aiProfile } from '../combat/ai.ts';
import { fleeChance, freeShifts, shiftCost, techniqueBlock } from '../combat/player.ts';
import { effectiveStats, protagonist } from '../combat/stats.ts';
import { projectTimeline, type TimelineEntry } from '../combat/timeline.ts';
import type {
  ArenaId,
  BattlePhase,
  CombatantId,
  CombatantState,
  CombatStats,
  ContentDB,
  CounterOutcome,
  ElementTag,
  EncounterContext,
  EncounterId,
  IntentClass,
  IntentId,
  ItemId,
  ItemInstanceId,
  RunSaveState,
  Side,
  SpriteId,
  Stance,
  StatusId,
  TargetRule,
  TechniqueId,
} from '../schema/index.ts';
import { STANCES } from '../schema/index.ts';

/** A telegraph as the protagonist reads it: always the shown face. */
export interface PerceivedTelegraph {
  readonly shown: IntentId;
  readonly name: string;
  readonly class: IntentClass;
  readonly telegraph: string;
  readonly targets: readonly CombatantId[];
  readonly chargeLeft: number;
  readonly interruptible: boolean;
  /** How the shown class would land on the protagonist in each stance (its own loadout applied). */
  readonly vsStance: Readonly<Record<Stance, CounterOutcome>>;
}

export interface PerceivedCombatant {
  readonly id: CombatantId;
  readonly side: Side;
  readonly slot: number;
  readonly name: string;
  readonly kind: 'protagonist' | 'enemy' | 'ally';
  readonly sprite: SpriteId | null;
  readonly element: ElementTag;
  readonly hp: number;
  readonly qi: number;
  readonly posture: number;
  /** Effective stats with the held stance (maxima are stance-free). */
  readonly stats: CombatStats;
  readonly stance: Stance | null;
  readonly stanceHeldTurns: number;
  readonly statuses: readonly { readonly status: StatusId; readonly turns: number; readonly stacks: number }[];
  readonly nextActAt: number;
  readonly flow: number;
  readonly defeated: boolean;
  readonly telegraph: PerceivedTelegraph | null;
}

export interface PerceivedTechnique {
  readonly technique: TechniqueId;
  readonly name: string;
  readonly element: ElementTag;
  readonly qiCost: number;
  readonly delayMult: number;
  readonly target: TargetRule;
  readonly tags: readonly string[];
  readonly description: string;
  readonly usable: boolean;
  readonly reason: string | null;
}

export interface PerceivedCounter {
  readonly counterArt: TechniqueId | null;
  readonly name: string;
  readonly answers: readonly IntentClass[];
  /** A fractured meridian downgrades this stance's counters to mitigation. */
  readonly disabled: boolean;
}

export interface PerceivedBeltItem {
  readonly slot: number;
  readonly item: ItemInstanceId;
  readonly def: ItemId;
  readonly name: string;
  readonly kind: 'pill' | 'talisman';
  readonly target: TargetRule;
  readonly usable: boolean;
  readonly reason: string | null;
}

export interface PerceivedPlayerOptions {
  readonly id: CombatantId;
  readonly myTurn: boolean;
  readonly stance: Stance;
  readonly shiftCost: number;
  readonly freeShiftsLeft: number;
  readonly techniques: Readonly<Record<Stance, readonly PerceivedTechnique[]>>;
  readonly counters: Readonly<Record<Stance, PerceivedCounter>>;
  readonly belt: readonly PerceivedBeltItem[];
  readonly fleeChance: number;
  readonly basicDelay: number;
  readonly waitDelay: number;
  /** Max Qi lost to pill toxicity (the greyed segment of the Qi bar). */
  readonly qiLostToToxicity: number;
}

export interface PerceivedBattle {
  readonly encounter: EncounterId;
  readonly arena: ArenaId;
  readonly context: EncounterContext;
  readonly lethal: boolean;
  readonly fleeable: boolean;
  readonly phase: BattlePhase;
  readonly turn: number;
  readonly clock: number;
  readonly active: CombatantId | null;
  readonly combatants: readonly PerceivedCombatant[];
  /** The next turns in order (the acting combatant excluded) at delay 1. */
  readonly timeline: readonly TimelineEntry[];
  /** Timeline if the protagonist ends its turn with each action: keys 'basic', 'wait' and technique ids. */
  readonly previews: Readonly<Record<string, readonly TimelineEntry[]>>;
  readonly player: PerceivedPlayerOptions | null;
  readonly log: readonly { readonly turn: number; readonly text: string }[];
}

const TIMELINE_LENGTH = 8;

function spriteOf(content: ContentDB, c: CombatantState): SpriteId | null {
  if (c.ref.kind === 'protagonist') return null;
  return aiProfile(content, c)?.sprite ?? null;
}

function telegraphOf(content: ContentDB, c: CombatantState, hero: CombatantState | undefined): PerceivedTelegraph | null {
  const d = c.declared;
  if (!d) return null;
  const face = content.intents.get(d.shown);
  const vsStance = {} as Record<Stance, CounterOutcome>;
  for (const s of STANCES) vsStance[s] = hero ? resolveOutcome(content, { ...hero, stance: s }, face.class).outcome : content.counterMatrix[face.class][s];
  return {
    shown: face.id,
    name: face.name,
    class: face.class,
    telegraph: face.telegraph,
    targets: [...d.targets],
    chargeLeft: d.chargeLeft,
    interruptible: face.interruptible,
    vsStance,
  };
}

function perceiveCombatant(content: ContentDB, c: CombatantState, hero: CombatantState | undefined): PerceivedCombatant {
  return {
    id: c.id,
    side: c.side,
    slot: c.slot,
    name: c.name,
    kind: c.ref.kind,
    sprite: spriteOf(content, c),
    element: c.element,
    hp: c.hp,
    qi: c.qi,
    posture: c.posture,
    stats: { ...effectiveStats(c), maxHp: c.stats.maxHp, maxQi: c.stats.maxQi, maxPosture: c.stats.maxPosture },
    stance: c.stance,
    stanceHeldTurns: c.stanceHeldTurns,
    statuses: c.statuses.map((s) => ({ status: s.status, turns: s.turns, stacks: s.stacks })),
    nextActAt: c.nextActAt,
    flow: c.flow,
    defeated: c.defeated,
    telegraph: telegraphOf(content, c, hero),
  };
}

function playerOptions(run: RunSaveState, content: ContentDB, hero: CombatantState, myTurn: boolean): PerceivedPlayerOptions {
  const battle = run.battle;
  const kit = hero.kit;
  const stance = hero.stance ?? 'guard';
  const techniques = {} as Record<Stance, PerceivedTechnique[]>;
  const counters = {} as Record<Stance, PerceivedCounter>;
  for (const s of STANCES) {
    const loadout = kit?.stances[s];
    techniques[s] = (loadout?.techniques ?? []).flatMap((id) => {
      if (!id) return [];
      const t = content.techniques.get(id);
      const block = s === stance ? techniqueBlock(hero, t) : `shift to ${s} stance first`;
      return [{ technique: t.id, name: t.name, element: t.element, qiCost: t.qiCost, delayMult: t.delayMult, target: t.target, tags: [...t.tags], description: t.description, usable: myTurn && block === null, reason: myTurn ? block : 'not your turn' }];
    });
    const art = loadout?.counterArt ? content.techniques.get(loadout.counterArt) : null;
    counters[s] = {
      counterArt: art?.id ?? null,
      name: art?.name ?? content.stances.get(s).name,
      answers: [...(art?.answers ?? [])],
      disabled: hero.rules.some((r) => r.kind === 'downgrade_counter' && r.stance === s),
    };
  }
  const belt = run.character.loadout.belt.flatMap((id, slot) => {
    if (!id) return [];
    const inst = run.inventory.items.find((i) => i.id === id);
    const def = inst ? content.items.find(inst.def) : undefined;
    if (!inst || !def || (def.kind !== 'pill' && def.kind !== 'talisman')) return [];
    const target: TargetRule = def.kind === 'talisman' ? content.techniques.get(def.technique).target : 'self';
    const inert = def.kind === 'pill' && !(def.combatEffects && def.combatEffects.length > 0);
    const reason = !myTurn ? 'not your turn' : inert ? `${def.name} does nothing in a fight` : null;
    return [{ slot, item: inst.id, def: def.id, name: def.name, kind: def.kind, target, usable: reason === null, reason }];
  });
  const noTox = deriveCharacterStats({ ...run, character: { ...run.character, afflictions: { ...run.character.afflictions, toxicity: 0 } } }, content).max_qi;
  return {
    id: hero.id,
    myTurn,
    stance,
    shiftCost: battle ? shiftCost(battle, hero) : 0,
    freeShiftsLeft: battle ? Math.max(0, freeShifts(hero) - battle.shiftsThisTurn) : 0,
    techniques,
    counters,
    belt,
    fleeChance: battle ? fleeChance(battle, hero) : 0,
    basicDelay: kit?.weaponDelay ?? 1,
    waitDelay: WAIT_DELAY_MULT,
    qiLostToToxicity: Math.max(0, noTox - hero.stats.maxQi),
  };
}

/** The battle as the protagonist perceives it, or null outside battle. */
export function perceiveBattle(run: RunSaveState, content: ContentDB): PerceivedBattle | null {
  const battle = run.battle;
  if (!battle) return null;
  const enc = content.encounters.get(battle.encounter);
  const hero = protagonist(battle);
  const myTurn = battle.phase === 'awaiting_command' && hero !== undefined && battle.active === hero.id;
  const player = hero && !hero.defeated ? playerOptions(run, content, hero, myTurn) : null;
  const previews: Record<string, TimelineEntry[]> = {};
  if (myTurn && player) {
    previews['basic'] = projectTimeline(battle, TIMELINE_LENGTH, player.basicDelay);
    previews['wait'] = projectTimeline(battle, TIMELINE_LENGTH, WAIT_DELAY_MULT);
    for (const s of STANCES) for (const t of player.techniques[s]) previews[t.technique] ??= projectTimeline(battle, TIMELINE_LENGTH, t.delayMult);
  }
  return {
    encounter: battle.encounter,
    arena: enc.arena,
    context: enc.context,
    lethal: enc.lethal,
    fleeable: enc.fleeable,
    phase: battle.phase,
    turn: battle.turn,
    clock: battle.clock,
    active: battle.active,
    combatants: battle.combatants.map((c) => perceiveCombatant(content, c, hero)),
    timeline: projectTimeline(battle, TIMELINE_LENGTH, 1),
    previews,
    player,
    log: battle.log.map((l) => ({ turn: l.turn, text: l.text })),
  };
}
