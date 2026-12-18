/**
 * @module core/run/activities
 * Slot-consuming endeavours (docs/03 §3.2) in their M1 form: every outcome is
 * auto-resolved from named RNG streams so bots can play whole months.
 *
 *   cultivate   Qi Gathering (train) or Meridian Circulation (breakthrough) via
 *               core/run/minigameStub.ts; body tempering and clearing are M4
 *   sect_chore  merit from ChoreDef.merit on 'world', skill xp, rumour chance,
 *               risk effects (10%); zones are not enforced until M2/M5
 *   rest        HP/Qi full; injury −1 while ≤ 1; Qi Deviation −1 on every
 *               second consecutive rest
 *   expedition  nodes drawn on 'world' at commit; `expedition_choice` 0 presses
 *               on (a node's encounter starts a real battle, M3), 1 turns back;
 *               the slot ends when the path ends, the disciple leaves, or a
 *               battle on the way is lost or fled
 *   formal_spar a spar against a rival (core/run/battle.ts); the slot closes
 *               when the battle ends
 * Pill refining, scripture study and treatment (M4) and stakeouts (M5) are
 * denied with the milestone that delivers them.
 */
import { invariant } from '../assert.ts';
import { ASSESSMENT_FIRST_SLOT } from '../constants.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { evaluateCondition } from '../rules/conditions.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { restoreVitals } from '../rules/vitals.ts';
import type {
  ActivityParams,
  ChoreId,
  Effect,
  ExpeditionId,
  RunSaveState,
  SkillCheckDef,
} from '../schema/index.ts';
import { commitFormalSpar } from './battle.ts';
import { breakthroughTier, qiGatheringTier, startMinigame } from './minigameStub.ts';
import { endSlot } from './pipeline.ts';
import { maxLayer } from './selectors.ts';
import { CHORE_RISK_CHANCE } from './yields.ts';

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
      return 'pill refining arrives with the M4 minigames';
    case 'study_scripture':
      return 'scripture study arrives with the M4 minigames';
    case 'treatment':
      return 'treatment arrives with the M4 setback model';
    case 'formal_spar':
      return commitFormalSpar(draft, ctx, params.opponent, (effects) => applyEffectsTo(draft, effects, ctx));
    case 'stakeout':
      return 'stakeouts arrive with the M5 rival simulation';
    default:
      return 'unknown activity';
  }
}

function commitCultivate(
  draft: RunSaveState,
  ctx: EffectContext,
  params: Extract<ActivityParams, { activity: 'cultivate' }>,
): string | null {
  const c = draft.character.cultivation;
  if (params.minigame === 'qi_gathering') {
    if (params.purpose !== 'train') return 'Qi Gathering only trains; clear or break through with Meridian Circulation';
    if (c.atBottleneck) return `Layer ${c.layer} is a bottleneck: attempt a breakthrough (Meridian Circulation)`;
    startMinigame(draft, ctx, 'cultivate', 'qi_gathering', qiGatheringTier(c.layer), { kind: 'qi_gathering' });
    return null;
  }
  if (params.minigame === 'meridian_circulation') {
    if (params.purpose !== 'breakthrough') return 'clearing meridians arrives with the M4 circulation puzzle';
    if (!c.atBottleneck) return 'there is no bottleneck to break through yet';
    if (c.layer >= maxLayer(ctx.content)) return 'Foundation Establishment lies beyond this month';
    startMinigame(draft, ctx, 'cultivate', 'meridian_circulation', breakthroughTier(draft, ctx.content), {
      kind: 'meridian_circulation',
      purpose: 'breakthrough',
      targets: [],
    });
    return null;
  }
  if (params.minigame === 'body_tempering') return 'Body Tempering arrives with the M4 minigames';
  return 'unknown minigame';
}

function doChore(draft: RunSaveState, ctx: EffectContext, choreId: ChoreId): string | null {
  const def = ctx.content.chores.find(choreId);
  if (!def) return 'unknown chore';
  if (def.available && !evaluateCondition(draft, def.available, ctx.content)) return `${def.name} is not available now`;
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
  const a = draft.character.afflictions;
  const streak = draft.stats.lastActivity === 'rest' ? draft.stats.activityStreak + 1 : 1;
  const effects: Effect[] = [];
  if (a.injury > 0 && a.injury <= 1) effects.push({ kind: 'cure', setback: 'injury', amount: 1 });
  if (a.qiDeviation > 0 && streak % 2 === 0) effects.push({ kind: 'cure', setback: 'qi_deviation', amount: 1 });
  applyEffectsTo(draft, effects, ctx);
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
  draft.pending = { kind: 'expedition', expedition: id, nodes, cursor: 0 };
  return null;
}

/** M1 skill check stand-in (M6 owns SkillCheckDef): 50% ± (skill + 2·attribute − difficulty)%. */
export function stubCheckChance(run: RunSaveState, check: SkillCheckDef): number {
  const value =
    (check.skill ? run.character.skills[check.skill] : 0) + (check.attribute ? 2 * run.character.attributes[check.attribute] : 0);
  return Math.min(0.95, Math.max(0.05, 0.5 + (value - check.difficulty) / 100));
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
