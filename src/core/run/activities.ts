/**
 * @module core/run/activities
 * Slot-consuming endeavours (docs/03 §3.2). Minigame activities set
 * `run.pending` (core/run/minigames.ts) and end their slot when resolved.
 *
 *   cultivate        train: Qi Gathering or Body Tempering (injury ≥ 2 locks
 *                    tempering); Meridian Circulation clears up to three
 *                    strained/blocked channels, or breaks through a bottleneck
 *                    (a belt breakthrough aid is swallowed for −1 tier; at
 *                    HEART_DEMON_MAX the Heart-Demon Tribulation replaces it);
 *                    still_heart: the Dawn Willpower meditation
 *   refine_pill      Pill Refining a recipe with the herb instances given
 *   study_scripture  Scripture Study of a manual copy in the inventory
 *   sect_chore       merit from ChoreDef.merit on 'world', skill xp, rumour
 *                    chance, risk effects (10%); a chore with a minigame (Martial
 *                    Forms) plays it and pays by grade instead
 *   rest             HP/Qi full; SetbackDef `rest` cures (core/setbacks/rest.ts)
 *   treatment        a physician's cure for stones, favors or merit
 *   expedition       nodes drawn on 'world' at commit; `expedition_choice` 0 presses
 *                    on (a node's encounter starts a real battle, M3), 1 turns back;
 *                    the slot ends when the path ends, the disciple leaves, or a
 *                    battle on the way is lost or fled
 *   formal_spar      a spar against a rival (core/run/battle.ts); the slot closes
 *                    when the battle ends
 * Stakeouts (M5) are denied with the milestone that delivers them.
 */
import { invariant } from '../assert.ts';
import { conditionRank } from '../character/afflictions.ts';
import { ASSESSMENT_FIRST_SLOT } from '../constants.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { evaluateCondition } from '../rules/conditions.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { consumeInstance } from '../rules/inventory.ts';
import { restoreVitals } from '../rules/vitals.ts';
import type { ActivityParams, ChoreId, Effect, ExpeditionId, ItemInstanceId, Meridian, ManualId, RecipeId, RunSaveState } from '../schema/index.ts';
import { MERIDIANS } from '../schema/index.ts';
import { commitStillHeart } from '../setbacks/meditation.ts';
import { restCures, restStreak } from '../setbacks/rest.ts';
import { commitTreatment } from '../setbacks/treatment.ts';
import { startTribulation, tribulationDue } from '../setbacks/tribulation.ts';
import { commitFormalSpar } from './battle.ts';
import { stubCheckChance } from './checks.ts';
import { ingestion, PILL_SATURATION } from './freeActions.ts';
import {
  breakthroughAid,
  breakthroughTier,
  clearTier,
  qiGatheringTier,
  scriptureTier,
  startMinigame,
  temperingTier,
} from './minigames.ts';
import { endSlot } from './pipeline.ts';
import { maxLayer } from './selectors.ts';
import { CHORE_RISK_CHANCE } from './yields.ts';

/** Injury at which Body Tempering is unavailable (docs/04 §6.6). */
export const TEMPERING_INJURY_LOCK = 2;
/** Channels one clearing session works on (docs/04 §5.1). */
export const CLEAR_MAX_TARGETS = 3;

export function commitActivity(draft: RunSaveState, ctx: EffectContext, params: ActivityParams): string | null {
  if (draft.pending) return 'finish the current activity first';
  if (draft.calendar.slot >= ASSESSMENT_FIRST_SLOT) return 'Day 30 belongs to the Assessment';
  if (!params || typeof params !== 'object') return 'unknown activity';
  switch (params.activity) {
    case 'cultivate':
      return commitCultivate(draft, ctx, params);
    case 'sect_chore':
      return doChore(draft, ctx, params.chore);
    case 'rest':
      return doRest(draft, ctx);
    case 'expedition':
      return commitExpedition(draft, ctx, params.expedition);
    case 'refine_pill':
      return commitRefine(draft, ctx, params.recipe, params.herbs);
    case 'study_scripture':
      return commitStudy(draft, ctx, params.manual, params.copy);
    case 'treatment':
      return commitTreatment(draft, ctx, params.physician, params.setback);
    case 'formal_spar':
      return commitFormalSpar(draft, ctx, params.opponent, (effects) => applyEffectsTo(draft, effects, ctx));
    case 'stakeout':
      return 'stakeouts arrive with the M5 rival simulation';
    default:
      return 'unknown activity';
  }
}

/** Strained and blocked channels a clearing session targets, worst first (fractured ones need a physician). */
export function clearTargets(run: RunSaveState): Meridian[] {
  const m = run.character.meridians;
  return MERIDIANS.filter((x) => m[x] === 'strained' || m[x] === 'blocked')
    .sort((a, b) => conditionRank(m[b]) - conditionRank(m[a]))
    .slice(0, CLEAR_MAX_TARGETS);
}

function temperingLocked(run: RunSaveState): string | null {
  return run.character.afflictions.injury >= TEMPERING_INJURY_LOCK ? 'Body Tempering waits until your injuries mend' : null;
}

function commitCultivate(
  draft: RunSaveState,
  ctx: EffectContext,
  params: Extract<ActivityParams, { activity: 'cultivate' }>,
): string | null {
  const c = draft.character.cultivation;
  if (params.purpose === 'still_heart') return commitStillHeart(draft, ctx);
  if (params.minigame === 'qi_gathering') {
    if (params.purpose !== 'train') return 'Qi Gathering only trains; clear or break through with Meridian Circulation';
    if (c.atBottleneck) return `Layer ${c.layer} is a bottleneck: attempt a breakthrough (Meridian Circulation)`;
    startMinigame(draft, ctx, 'cultivate', 'qi_gathering', qiGatheringTier(c.layer), { kind: 'qi_gathering' });
    return null;
  }
  if (params.minigame === 'body_tempering') {
    if (params.purpose !== 'train') return 'Body Tempering only trains';
    const locked = temperingLocked(draft);
    if (locked) return locked;
    startMinigame(draft, ctx, 'cultivate', 'body_tempering', temperingTier(c.temperingStage), { kind: 'body_tempering', chore: null });
    return null;
  }
  if (params.minigame === 'meridian_circulation') {
    if (params.purpose === 'clear') {
      const targets = clearTargets(draft);
      if (targets.length === 0) return 'no strained or blocked channel needs clearing';
      startMinigame(draft, ctx, 'cultivate', 'meridian_circulation', clearTier(draft, targets), {
        kind: 'meridian_circulation',
        purpose: 'clear',
        targets,
      });
      return null;
    }
    if (params.purpose !== 'breakthrough') return 'Meridian Circulation clears channels or breaks through';
    if (!c.atBottleneck) return 'there is no bottleneck to break through yet';
    if (c.layer >= maxLayer(ctx.content)) return 'Foundation Establishment lies beyond this month';
    if (tribulationDue(draft)) {
      startTribulation(draft, ctx);
      return null;
    }
    const tier = breakthroughTier(draft, ctx.content);
    swallowBreakthroughAid(draft, ctx);
    if (draft.ended) return null;
    startMinigame(draft, ctx, 'cultivate', 'meridian_circulation', tier, { kind: 'meridian_circulation', purpose: 'breakthrough', targets: [] });
    return null;
  }
  return 'unknown minigame';
}

/** A belt breakthrough aid is swallowed as the attempt begins (docs/04 §7). */
function swallowBreakthroughAid(draft: RunSaveState, ctx: EffectContext): void {
  const aid = breakthroughAid(draft, ctx.content);
  if (!aid) return;
  const def = ctx.content.items.get(aid.def);
  if (def.kind !== 'pill') return;
  const taken = { flaws: aid.flaws, refined: aid.refined };
  const saturated = draft.character.afflictions.toxicity >= PILL_SATURATION.atLeast;
  if (!consumeInstance(draft, ctx, aid.id, 1)) return;
  applyEffectsTo(draft, ingestion(draft, def, taken, saturated), ctx);
}

function commitRefine(draft: RunSaveState, ctx: EffectContext, recipeId: RecipeId, herbs: readonly ItemInstanceId[]): string | null {
  const recipe = ctx.content.recipes.find(recipeId);
  if (!recipe) return 'unknown recipe';
  if (draft.character.skills.alchemy < recipe.alchemyRequired) return `${recipe.name} needs Alchemy ${recipe.alchemyRequired}`;
  if (!Array.isArray(herbs) || herbs.length !== recipe.herbs.length) return `${recipe.name} takes ${recipe.herbs.length} herbs`;
  const needed = new Map<ItemInstanceId, number>();
  for (let i = 0; i < recipe.herbs.length; i++) {
    const want = recipe.herbs[i];
    const id: ItemInstanceId | undefined = herbs[i];
    const inst = draft.inventory.items.find((x) => x.id === id);
    if (!want || !inst || typeof id !== 'string') return 'you do not have those herbs';
    if (inst.def !== want.herb) return `${recipe.name} needs ${ctx.content.items.get(want.herb).name} there`;
    needed.set(id, (needed.get(id) ?? 0) + want.qty);
    if ((needed.get(id) ?? 0) > inst.qty) return `not enough ${ctx.content.items.get(want.herb).name}`;
  }
  startMinigame(draft, ctx, 'refine_pill', 'pill_refining', recipe.tier, { kind: 'pill_refining', recipe: recipe.id, herbs: [...herbs] });
  return null;
}

function commitStudy(draft: RunSaveState, ctx: EffectContext, manualId: ManualId, copy: ItemInstanceId): string | null {
  const manual = ctx.content.manuals.find(manualId);
  if (!manual) return 'unknown manual';
  const inst = draft.inventory.items.find((x) => x.id === copy);
  const def = inst ? ctx.content.items.find(inst.def) : undefined;
  if (!inst || !def || def.kind !== 'manual' || def.manual !== manualId) return `you hold no copy of ${manual.name}`;
  startMinigame(draft, ctx, 'study_scripture', 'scripture_study', scriptureTier(manual.tier), {
    kind: 'scripture_study',
    manual: manualId,
    copy,
  });
  return null;
}

function doChore(draft: RunSaveState, ctx: EffectContext, choreId: ChoreId): string | null {
  const def = ctx.content.chores.find(choreId);
  if (!def) return 'unknown chore';
  if (def.available && !evaluateCondition(draft, def.available, ctx.content)) return `${def.name} is not available now`;
  if (def.minigame === 'body_tempering') {
    const locked = temperingLocked(draft);
    if (locked) return locked;
    const rumor = roll(draft, 'world', (rng) => rng.chance(def.rumorChance));
    if (rumor) emit(ctx, { type: 'rumor', text: `Idle talk drifts over the ${def.name.toLowerCase()}.`, about: null });
    const stage = draft.character.cultivation.temperingStage;
    startMinigame(draft, ctx, 'sect_chore', 'body_tempering', temperingTier(stage), { kind: 'body_tempering', chore: def.id });
    return null;
  }
  const outcome = roll(draft, 'world', (rng) => ({
    merit: rng.range(def.merit),
    rumor: rng.chance(def.rumorChance),
    mishap: def.risk !== undefined && def.risk.length > 0 && rng.chance(CHORE_RISK_CHANCE),
  }));
  const effects: Effect[] = [{ kind: 'merit', delta: outcome.merit, reason: def.name }];
  if (def.skill) effects.push({ kind: 'skill_xp', skill: def.skill, amount: def.skillXp });
  if (outcome.mishap && def.risk) effects.push(...def.risk);
  applyEffectsTo(draft, effects, ctx);
  if (outcome.rumor) emit(ctx, { type: 'rumor', text: `Idle talk drifts over the ${def.name.toLowerCase()}.`, about: null });
  endSlot(draft, ctx, 'sect_chore');
  return null;
}

function doRest(draft: RunSaveState, ctx: EffectContext): string | null {
  applyEffectsTo(draft, restCures(draft, ctx.content, restStreak(draft)), ctx);
  restoreVitals(draft, ctx.content);
  endSlot(draft, ctx, 'rest');
  return null;
}

function commitExpedition(draft: RunSaveState, ctx: EffectContext, id: ExpeditionId): string | null {
  const def = ctx.content.expeditions.find(id);
  if (!def) return 'unknown expedition';
  if (def.table.length === 0) return `${def.name} has no path`;
  if (draft.character.cultivation.layer < def.minLayer) return `${def.name} needs Layer ${def.minLayer}`;
  const nodes = roll(draft, 'world', (rng) => {
    const weights = def.table.map((n) => n.weight);
    return Array.from({ length: rng.range(def.nodes) }, () => def.table[rng.weightedIndex(weights)]?.kind ?? 'herbs');
  });
  draft.pending = { kind: 'expedition', expedition: id, nodes, cursor: 0, ambush: null };
  return null;
}

export function expeditionChoice(draft: RunSaveState, ctx: EffectContext, option: number): string | null {
  const p = draft.pending;
  if (!p || p.kind !== 'expedition') return 'no expedition in progress';
  if (option === 1) {
    draft.pending = null;
    endSlot(draft, ctx, 'expedition');
    return null;
  }
  if (option !== 0) return 'choose 0 to press on or 1 to turn back';
  const def = ctx.content.expeditions.get(p.expedition);
  const kind = p.nodes[p.cursor];
  const node = def.table.find((n) => n.kind === kind);
  invariant(node, `${p.expedition}: no node of kind ${String(kind)}`);
  const cursor = p.cursor + 1;
  draft.pending = { ...p, cursor };

  const effects: Effect[] = [];
  if (node.encounter) effects.push({ kind: 'start_battle', encounter: node.encounter });
  if (node.check) {
    const check = node.check;
    const passed = roll(draft, 'world', (rng) => rng.chance(stubCheckChance(draft, check)));
    effects.push(...(passed ? node.effects : (node.failEffects ?? [])));
  } else effects.push(...node.effects);
  applyEffectsTo(draft, effects, ctx);

  // A battle on this node resumes or ends the expedition when it ends (core/run/battle.ts).
  if (draft.ended || draft.battle) return null;
  if (cursor >= p.nodes.length) {
    draft.pending = null;
    endSlot(draft, ctx, 'expedition');
  }
  return null;
}
