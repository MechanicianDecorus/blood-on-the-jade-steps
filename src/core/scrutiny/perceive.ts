/**
 * @module core/scrutiny/perceive
 * The Perception Firewall (docs/01 §4.1). UI, engine, audio, bots and the debug
 * hook see a run only through these selectors. They COPY what the character may
 * know and drop hidden truth:
 *
 *   ItemInstance.flaws            → only the tells of flaws an appraisal revealed
 *   AppraisalRecord.outcome       → only the verdict the player was told
 *   MeritState.falsified, ledger  → net merit; forged ledger lines lose the flag
 *   RivalState.falsifiedMerit     → apparent merit only; lastAction is unseen
 *   ManualProgress / techniques   → no `corrupted` flag (corruption is a flaw)
 *   world.traces                  → discovered traces only; qiyu: no dormant ones
 *   pending minigame seed, expedition path → never; rng streams → never
 *   battle                        → perceiveBattle.ts: shown telegraphs only,
 *                                   never DeclaredIntent.intent (M3)
 *
 * M5 widens scrutiny (tells, suspicions); the shapes stay.
 */
import { moonPhaseOf } from '../calendar/time.ts';
import { deriveCharacterStats, type DerivedStats } from '../character/derive.ts';
import { cloneJson as copy } from '../util/json.ts';
import { perceiveBattle, type PerceivedBattle } from './perceiveBattle.ts';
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
  | { readonly kind: 'expedition'; readonly expedition: string; readonly step: number; readonly steps: number }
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
    readonly qiyu: Readonly<Record<string, string>>;
  };
  readonly pending: PerceivedPending | null;
  readonly inBattle: boolean;
  /** The battle through the firewall: shown telegraphs only (perceiveBattle.ts). */
  readonly battle: PerceivedBattle | null;
  readonly stats: RunSaveState['stats'];
  readonly ended: RunSaveState['ended'];
}

const VERDICT_VIEW = { genuine: 'appears_genuine', suspicious: 'suspicious', flawed: 'flawed' } as const;

/** What the character knows about one item: told verdicts and revealed tells only. */
export function perceiveItem(inst: ItemInstance, content: ContentDB): PerceivedItem {
  const def = content.items.get(inst.def);
  const last = inst.appraisals.at(-1);
  const revealed = new Set(inst.appraisals.flatMap((a) => a.revealed));
  const suspicions = inst.appraisals.some((a) => a.verdict === 'suspicious')
    ? inst.flaws.filter((f) => !revealed.has(f.kind)).map((f) => f.suspicion)
    : [];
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

export function perceiveRivals(run: RunSaveState): PerceivedRival[] {
  return Object.values(run.rivals).map((r) => ({
    id: r.id,
    layer: r.layer,
    merit: r.merit,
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
  if (p.kind === 'expedition') return { kind: 'expedition', expedition: p.expedition, step: p.cursor, steps: p.nodes.length };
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
    rivals: perceiveRivals(run),
    world: {
      location: { zone: run.world.location.zone, tile: { ...run.world.location.tile }, facing: run.world.location.facing },
      knowledge: [...run.world.knowledge],
      clues: [...run.world.clues],
      quests: { ...run.world.quests },
      discoveredTraces: run.world.traces.filter((t) => t.discovered).length,
      qiyu: Object.fromEntries(Object.entries(run.world.qiyu).filter(([, s]) => s !== 'dormant')),
    },
    pending: perceivePending(run),
    inBattle: run.battle !== null,
    battle: perceiveBattle(run, content),
    stats: copy(run.stats),
    ended: copy(run.ended),
  };
}

export { perceiveBattle };
export type { PerceivedBattle };
