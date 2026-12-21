/**
 * @module core/scrutiny/perceive
 * The Perception Firewall (docs/01 §4.1). UI, engine, audio, bots and the debug
 * hook see a run only through these selectors. They COPY what the character may
 * know and drop hidden truth:
 *
 *   ItemInstance.flaws            → only the tells of flaws an appraisal revealed
 *   AppraisalRecord.outcome       → only the verdict the player was told
 *   MeritState.falsified, ledger  → net merit; forged ledger lines lose the flag
 *   RivalState.falsifiedMerit     → the board's apparent merit only; lastAction,
 *                                   sabotages, paranoia, stones are unseen
 *   ManualProgress / techniques   → no `corrupted` flag (corruption is a flaw)
 *   world.traces (as `evidence`), present, merchants → perceiveWorld.ts (found/sensed traces,
 *                                   NPCs in this zone, wares as perceived items)
 *   world.sabotage, bribes        → never; qiyu: no dormant ones; `spots`: open Qiyu
 *                                   spots in this zone (the disciple's own clues opened them)
 *   pending minigame seed         → never; an expedition shows its node KINDS
 *                                   (docs/03 §8.1), never outcomes; rng → never
 *   stats.timesDeceived           → null until the run ends (it would tell a
 *                                   deceived look from an honest one)
 *   battle                        → perceiveBattle.ts: shown telegraphs only,
 *                                   never DeclaredIntent.intent (M3)
 *   dialogue, quests, factions,   → perceiveNarrative.ts (M6): visible choices with
 *   assessment                      reasons and odds, the told whisper; the journal;
 *                                   ranks and endorsements; Day 30 as announced
 *                                   (never the forged total or entry count)
 */
import { moonPhaseOf } from '../calendar/time.ts';
import { openSpots, type PerceivedQiyuSpot } from '../qiyu/trigger.ts';
import { deriveCharacterStats, type DerivedStats } from '../character/derive.ts';
import { cloneJson as copy } from '../util/json.ts';
import { perceiveBattle, type PerceivedBattle } from './perceiveBattle.ts';
import {
  perceiveAssessment,
  perceiveDialogue,
  perceiveFactions,
  perceiveJournal,
  type PerceivedAssessment,
  type PerceivedDialogue,
  type PerceivedFaction,
  type PerceivedQuest,
} from './perceiveNarrative.ts';
import {
  perceiveLooks,
  perceiveMarkets,
  perceivePresence,
  perceiveTraces,
  type PerceivedMarket,
  type PerceivedPresence,
  type PerceivedTrace,
} from './perceiveWorld.ts';
import { currentDay, currentTimeSlot, layerDef, maxLayer, netMerit, todayWeather } from '../run/selectors.ts';
import { canAutoResolve } from '../run/minigames.ts';
import type {
  ContentDB,
  ItemInstance,
  ItemInstanceId,
  MoonPhase,
  NpcId,
  PerceivedItem,
  RunSaveState,
  TimeSlot,
  Weather,
} from '../schema/index.ts';

export interface PerceivedRival {
  readonly id: NpcId;
  readonly name: string;
  readonly layer: number;
  /** What the Contribution Hall board shows (falsified credits included). */
  readonly merit: number;
  readonly exposed: boolean;
  readonly expelled: boolean;
  readonly pact: 'none' | 'allied' | 'betrayed';
}

export type PerceivedPending =
  | {
      readonly kind: 'minigame';
      readonly minigame: string;
      readonly tier: number;
      readonly activity: string;
      /** The Practiced Routine is open: `auto_resolve_minigame` is accepted (docs/04 §3.4). */
      readonly practiced: boolean;
    }
  | {
      readonly kind: 'expedition';
      readonly expedition: string;
      readonly step: number;
      readonly steps: number;
      /** The node kinds of the path, drawn at commit (docs/03 §8.1). */
      readonly path: readonly string[];
    }
  | { readonly kind: 'inheritance_choice'; readonly qiyu: string };

export interface PerceivedRun {
  readonly runId: string;
  readonly seed: string;
  readonly calendar: {
    readonly slot: number;
    readonly day: number;
    readonly timeSlot: TimeSlot;
    readonly moon: MoonPhase;
    readonly weather: Weather;
    /** The almanac: the forecast is public knowledge (docs/03 §2). */
    readonly forecast: readonly Weather[];
  };
  readonly character: {
    readonly name: string;
    readonly origin: string;
    readonly root: { readonly def: string; readonly elements: readonly string[] };
    readonly traits: readonly string[];
    readonly fateTags: readonly string[];
    readonly attributes: Readonly<Record<string, number>>;
    readonly skills: Readonly<Record<string, number>>;
    readonly cultivation: RunSaveState['character']['cultivation'] & {
      readonly progressToNext: number;
      readonly maxLayer: number;
    };
    readonly meridians: Readonly<Record<string, string>>;
    readonly afflictions: RunSaveState['character']['afflictions'];
    readonly hp: number;
    readonly qi: number;
    readonly stats: DerivedStats;
    readonly manuals: Readonly<Record<string, { readonly mastery: number }>>;
    readonly techniques: readonly string[];
    readonly loadout: RunSaveState['character']['loadout'];
  };
  readonly inventory: { readonly spiritStones: number; readonly items: readonly PerceivedItem[] };
  readonly merit: {
    readonly net: number;
    readonly ledger: readonly { readonly slot: number; readonly delta: number; readonly reason: string }[];
  };
  readonly social: RunSaveState['social'];
  readonly rivals: readonly PerceivedRival[];
  readonly world: {
    readonly location: RunSaveState['world']['location'];
    readonly knowledge: readonly string[];
    readonly clues: readonly string[];
    readonly quests: Readonly<Record<string, string>>;
    readonly discoveredTraces: number;
    readonly evidence: readonly PerceivedTrace[];
    /** Scheduled NPCs standing in this zone this slot. */
    readonly present: readonly PerceivedPresence[];
    readonly markets: readonly PerceivedMarket[];
    /** Told verdicts of the disciple's looks at sites, traces and rivals' weapons. */
    readonly looks: Readonly<Record<string, { readonly slot: number; readonly verdict: 'genuine' | 'suspicious' | 'flawed' }>>;
    readonly qiyu: Readonly<Record<string, string>>;
    /** Qiyu spots open in this zone now (the window is open and the disciple knows enough; M7). */
    readonly spots: readonly PerceivedQiyuSpot[];
  };
  readonly pending: PerceivedPending | null;
  readonly inBattle: boolean;
  /** The battle through the firewall: shown telegraphs only (perceiveBattle.ts). */
  readonly battle: PerceivedBattle | null;
  /** The conversation in progress (M6): it holds every other command until it closes. */
  readonly dialogue: PerceivedDialogue | null;
  /** Started quests, in content order (M6). */
  readonly journal: readonly PerceivedQuest[];
  readonly factions: readonly PerceivedFaction[];
  /** Day 30 (M6): null until the Assessment dawns. */
  readonly assessment: PerceivedAssessment | null;
  readonly stats: Omit<RunSaveState['stats'], 'timesDeceived'> & { readonly timesDeceived: number | null };
  readonly ended: RunSaveState['ended'];
}

const VERDICT_VIEW = { genuine: 'appears_genuine', suspicious: 'suspicious', flawed: 'flawed' } as const;

/** What the character knows about one item: told verdicts and revealed tells only. */
export function perceiveItem(inst: ItemInstance, content: ContentDB): PerceivedItem {
  const def = content.items.get(inst.def);
  const last = inst.appraisals.at(-1);
  const revealed = new Set(inst.appraisals.flatMap((a) => a.revealed));
  const suspected = new Set(inst.appraisals.flatMap((a) => a.suspected));
  // Only the lines the disciple was actually given: suspected kinds, not yet revealed.
  const suspicions = inst.flaws.filter((f) => suspected.has(f.kind) && !revealed.has(f.kind)).map((f) => f.suspicion);
  return {
    id: inst.id,
    def: inst.def,
    name: def.name,
    // A pill the disciple refined shows the quality it came out at.
    tier: inst.refined?.quality ?? def.tier,
    qty: inst.qty,
    verdict: last ? VERDICT_VIEW[last.verdict] : 'unexamined',
    knownTells: inst.flaws.filter((f) => revealed.has(f.kind)).map((f) => f.tell),
    suspicions: [...new Set(suspicions)],
  };
}

export function perceiveItems(run: RunSaveState, content: ContentDB): PerceivedItem[] {
  return run.inventory.items.map((i) => perceiveItem(i, content));
}

export function perceiveItemById(run: RunSaveState, content: ContentDB, id: ItemInstanceId): PerceivedItem | null {
  const inst = run.inventory.items.find((i) => i.id === id);
  return inst ? perceiveItem(inst, content) : null;
}

export function perceiveRivals(run: RunSaveState, content: ContentDB): PerceivedRival[] {
  return Object.values(run.rivals).map((r) => ({
    id: r.id,
    name: content.npcs.find(r.id)?.name ?? r.id,
    layer: r.layer,
    merit: r.merit + r.falsifiedMerit,
    exposed: r.exposed,
    expelled: r.expelled,
    pact: r.pact,
  }));
}

function perceivePending(run: RunSaveState): PerceivedPending | null {
  const p = run.pending;
  if (!p) return null;
  if (p.kind === 'minigame')
    return { kind: 'minigame', minigame: p.minigame, tier: p.tier, activity: p.activity, practiced: canAutoResolve(run) };
  if (p.kind === 'expedition')
    return { kind: 'expedition', expedition: p.expedition, step: p.cursor, steps: p.nodes.length, path: [...p.nodes] };
  return { kind: 'inheritance_choice', qiyu: p.qiyu };
}

/** The whole run as the character perceives it. Safe to hand to UI, bots and the debug hook. */
export function perceiveRun(run: RunSaveState, content: ContentDB): PerceivedRun {
  const ch = run.character;
  const day = currentDay(run);
  return {
    runId: run.runId,
    seed: run.seed,
    calendar: {
      slot: run.calendar.slot,
      day,
      timeSlot: currentTimeSlot(run),
      moon: moonPhaseOf(day),
      weather: todayWeather(run),
      forecast: [...run.calendar.weather],
    },
    character: {
      name: ch.name,
      origin: ch.origin,
      root: { def: ch.root.def, elements: [...ch.root.elements] },
      traits: [...ch.traits],
      fateTags: [...ch.fateTags],
      attributes: { ...ch.attributes },
      skills: { ...ch.skills },
      cultivation: {
        ...ch.cultivation,
        progressToNext: layerDef(content, ch.cultivation.layer).progressToNext,
        maxLayer: maxLayer(content),
      },
      meridians: { ...ch.meridians },
      afflictions: { ...ch.afflictions },
      hp: ch.hp,
      qi: ch.qi,
      stats: deriveCharacterStats(run, content),
      manuals: Object.fromEntries(Object.entries(ch.manuals).map(([id, m]) => [id, { mastery: m.mastery }])),
      techniques: ch.techniques.map((t) => t.technique),
      loadout: copy(ch.loadout),
    },
    inventory: { spiritStones: run.inventory.spiritStones, items: perceiveItems(run, content) },
    merit: {
      net: netMerit(run.merit),
      ledger: run.merit.ledger.map((e) => ({ slot: e.slot, delta: e.delta, reason: e.reason })),
    },
    social: {
      standing: { ...run.social.standing },
      attitude: { ...run.social.attitude },
      favors: { ...run.social.favors },
    },
    rivals: perceiveRivals(run, content),
    world: {
      location: { zone: run.world.location.zone, tile: { ...run.world.location.tile }, facing: run.world.location.facing },
      knowledge: [...run.world.knowledge],
      clues: [...run.world.clues],
      quests: { ...run.world.quests },
      discoveredTraces: run.world.traces.filter((t) => t.discovered).length,
      evidence: perceiveTraces(run, content),
      present: perceivePresence(run, content),
      markets: perceiveMarkets(run, content, perceiveItem),
      looks: perceiveLooks(run),
      qiyu: Object.fromEntries(Object.entries(run.world.qiyu).filter(([, s]) => s !== 'dormant')),
      spots: openSpots(run, content),
    },
    pending: perceivePending(run),
    inBattle: run.battle !== null,
    battle: perceiveBattle(run, content),
    dialogue: perceiveDialogue(run, content),
    journal: perceiveJournal(run, content),
    factions: perceiveFactions(run, content),
    assessment: perceiveAssessment(run, content),
    stats: { ...copy(run.stats), timesDeceived: run.ended ? run.stats.timesDeceived : null },
    ended: copy(run.ended),
  };
}

export { perceiveAssessment, perceiveBattle, perceiveDialogue, perceiveFactions, perceiveJournal };
export type { PerceivedAssessment, PerceivedBattle, PerceivedDialogue, PerceivedFaction, PerceivedQuest };
