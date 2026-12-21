/**
 * @module core/run/createRun
 * The only place a ReincarnationMetaState is read for a run (docs/01 §5): choices
 * are validated (core/character/creation.ts), carried memory echoes are COPIED in as
 * knowledge and burden, and the result is a self-contained RunSaveState.
 * Samsara grants options and knowledge, never stats (docs/06 §8.3).
 *
 * Initial state: named RNG streams from the seed; Day 1–30 weather from the
 * 'weather' stream; attributes = 8 + spend + origin bonus (cap 20); origin
 * skills, stones, flags, knowledge, standing and attitudes; starting manuals
 * (mastery 0 techniques learned); starting items and heirloom (provenance
 * 'origin'), the first weapon equipped; full HP and Qi; the first zone's spawn.
 */
import { restockMerchants } from '../world/merchants.ts';
import { resolveSchedules } from '../world/schedules.ts';
import { invariant } from '../assert.ts';
import { generateWeather } from '../calendar/weather.ts';
import {
  ATTRIBUTE_BASE,
  ATTRIBUTE_MAX,
  RUN_SCHEMA_VERSION,
  SKILL_MAX,
} from '../constants.ts';
import { hashHex } from '../rng/hash.ts';
import { createStreams, withStream } from '../rng/streams.ts';
import { newContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { startOriginQuests } from '../narrative/quests.ts';
import { restoreVitals } from '../rules/vitals.ts';
import type {
  Attribute,
  ClueId,
  ContentDB,
  CreationChoices,
  Faction,
  KnowledgeId,
  Meridian,
  MeridianCondition,
  MinigameKind,
  Grade,
  ReincarnationMetaState,
  RunSaveState,
  Skill,
  SlotActivity,
  Stance,
  StanceLoadout,
} from '../schema/index.ts';
import { ATTRIBUTES, FACTIONS, MERIDIANS, MINIGAME_KINDS, SKILLS, SLOT_ACTIVITIES, STANCES } from '../schema/index.ts';
import { carriedBurden, validateCreation } from '../character/creation.ts';

export type CreateRunResult =
  | { readonly ok: true; readonly run: RunSaveState }
  | { readonly ok: false; readonly errors: readonly string[] };

const record = <K extends string, V>(keys: readonly K[], value: (k: K) => V): Record<K, V> => {
  const out = {} as Record<K, V>;
  for (const k of keys) out[k] = value(k);
  return out;
};

export function createRun(
  choices: CreationChoices,
  meta: ReincarnationMetaState,
  content: ContentDB,
): CreateRunResult {
  const errors = validateCreation(choices, meta, content);
  if (errors.length > 0) return { ok: false, errors };

  const origin = content.origins.get(choices.origin);
  const root = content.roots.get(choices.root);
  const zone = content.zones.all[0];
  invariant(zone, 'ContentDB has no zones: the first zone is the starting zone');

  const { result: weather, streams } = withStream(createStreams(choices.seed), 'weather', (rng) =>
    generateWeather(rng, content.qiyu.all),
  );

  const echoes = choices.carriedEchoes.map((id) => content.echoes.get(id));
  const { heartDemon } = carriedBurden(choices.carriedEchoes, content);
  const knowledge: KnowledgeId[] = [...origin.startingKnowledge];
  for (const id of choices.traits)
    for (const k of content.traits.find(id)?.knowledge ?? []) if (!knowledge.includes(k)) knowledge.push(k);
  for (const echo of echoes)
    for (const g of echo.grants) if (g.kind === 'knowledge' && !knowledge.includes(g.knowledge)) knowledge.push(g.knowledge);
  // A carried Moon Inheritor remembers every memorable clue of its Qiyu from Day 1.
  const clues: ClueId[] = [];
  for (const echo of echoes)
    for (const g of echo.grants) {
      if (g.kind !== 'clues') continue;
      for (const id of content.qiyu.find(g.qiyu)?.clues ?? [])
        if (content.clues.find(id)?.memorable && !clues.includes(id)) clues.push(id);
    }

  const emptyStance = (): StanceLoadout => ({ techniques: [null, null], counterArt: null, passive: null });
  const run: RunSaveState = {
    schemaVersion: RUN_SCHEMA_VERSION,
    runId: `run.${hashHex(`${choices.seed}|${meta.profileId}|${meta.totalRuns}`)}`,
    seed: choices.seed,
    rng: { ...streams },
    calendar: { slot: 0, weather },
    character: {
      name: choices.name.trim(),
      origin: origin.id,
      root: { def: root.id, elements: [...choices.rootElements, ...root.fixedElements] },
      traits: [...choices.traits],
      fateTags: [],
      attributes: record<Attribute, number>(ATTRIBUTES, (a) =>
        Math.min(ATTRIBUTE_MAX, ATTRIBUTE_BASE + (choices.attributeSpend[a] ?? 0) + (origin.attributeBonus[a] ?? 0)),
      ),
      skills: record<Skill, number>(SKILLS, (s) => Math.min(SKILL_MAX, origin.skillBonus[s] ?? 0)),
      cultivation: {
        realm: 'qi_condensation',
        layer: 1,
        progress: 0,
        atBottleneck: false,
        temperingStage: 0,
        temperingProgress: 0,
      },
      meridians: record<Meridian, MeridianCondition>(MERIDIANS, () => 'open'),
      afflictions: {
        qiDeviation: 0,
        toxicity: origin.startingAfflictions?.toxicity ?? 0,
        foundationPurity: origin.startingAfflictions?.foundationPurity ?? 100,
        // One light memory is free; more haunt you (docs/06 §8.2).
        heartDemon,
        injury: 0,
      },
      hp: 0,
      qi: 0,
      manuals: {},
      techniques: [],
      loadout: {
        weapon: null,
        relics: [null, null],
        belt: [null, null, null, null],
        stances: record<Stance, StanceLoadout>(STANCES, emptyStance),
      },
    },
    inventory: { items: [], nextSeq: 1, spiritStones: origin.startingSpiritStones },
    merit: { earned: 0, spent: 0, falsified: 0, ledger: [] },
    social: {
      standing: record<Faction, number>(FACTIONS, (f) => origin.standing[f] ?? 0),
      attitude: Object.fromEntries(origin.attitudes.map((a) => [a.npc, a.attitude])),
      favors: {},
    },
    rivals: Object.fromEntries(
      content.rivals.all.map((r) => [
        r.id,
        {
          id: r.id,
          layer: r.startLayer,
          progress: 0,
          merit: r.startMerit,
          falsifiedMerit: 0,
          injury: 0,
          exposed: false,
          expelled: false,
          pact: 'none' as const,
          lastAction: null,
          exposures: 0,
          sabotages: 0,
          paranoia: 0,
          stones: 0,
          idle: 0,
          pill: false,
        },
      ]),
    ),
    world: {
      location: { zone: zone.id, tile: { ...zone.spawn }, facing: 's' },
      flags: [...origin.startingFlags],
      clues,
      knowledge,
      quests: {},
      slotKeys: [],
      traces: [],
      merchants: {},
      present: [],
      sabotage: [],
      bribes: [],
      stakeout: null,
      looked: {},
      qiyu: Object.fromEntries(content.qiyu.all.map((q) => [q.id, 'dormant' as const])),
    },
    pending: null,
    battle: null,
    dialogue: null,
    assessment: null,
    carriedEchoes: [...choices.carriedEchoes],
    deeds: [],
    stats: {
      slotsByActivity: record<SlotActivity, number>(SLOT_ACTIVITIES, () => 0),
      bestGrades: record<MinigameKind, Grade | null>(MINIGAME_KINDS, () => null),
      practiced: record<MinigameKind, number>(MINIGAME_KINDS, () => 0),
      battlesWon: 0,
      battlesLost: 0,
      sparsWon: 0,
      countersLanded: 0,
      setbacksSuffered: 0,
      scrutinyReveals: 0,
      timesDeceived: 0,
      lastActivity: null,
      activityStreak: 0,
    },
    ended: null,
  };

  // Starting manuals and items go through the one mutation path; creation events are not replayed.
  const ctx = newContext(content);
  applyEffectsTo(
    run,
    [
      ...origin.startingManuals.map((manual) => ({ kind: 'learn_manual' as const, manual, corrupted: false })),
      ...origin.startingItems.map((g) =>
        g.flaws
          ? { kind: 'give_item' as const, item: g.item, qty: g.qty, source: 'origin' as const, flaws: g.flaws }
          : { kind: 'give_item' as const, item: g.item, qty: g.qty, source: 'origin' as const },
      ),
      ...(choices.heirloom ? [{ kind: 'give_item' as const, item: choices.heirloom, qty: 1, source: 'origin' as const }] : []),
    ],
    ctx,
  );
  const weapon = run.inventory.items.find((i) => content.items.find(i.def)?.kind === 'weapon');
  if (weapon) run.character.loadout.weapon = weapon.id;
  const relic = run.inventory.items.find((i) => content.items.find(i.def)?.kind === 'relic');
  if (relic) run.character.loadout.relics[0] = relic.id;
  // Lame Feng's debts and anyone else's are favors owed the other way (negative).
  for (const d of origin.startingFavors ?? []) run.social.favors[d.npc] = d.favors;
  for (const id of choices.traits) for (const d of content.traits.find(id)?.startingFavors ?? []) run.social.favors[d.npc] = (run.social.favors[d.npc] ?? 0) + d.favors;
  // An origin's own quest opens on the first morning (docs/06 §6.2).
  startOriginQuests(run, ctx);
  restoreVitals(run, content);
  // The world wakes: markets stock their counters, everyone takes their Dawn place.
  restockMerchants(run, content);
  resolveSchedules(run, content);
  return { ok: true, run };
}
