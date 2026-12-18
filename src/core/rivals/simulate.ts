/**
 * @module core/rivals/simulate
 * The rival simulation (docs/03 §5), run headlessly in endSlot step 1 on the
 * 'rivals' stream. Every non-expelled rival picks a `RivalAction` from its
 * weights × situational factors (§5.1) against the standings projected at
 * slot start, then resolves it (§5.2). Covert acts (sabotage, bribes,
 * schemes) only lay their trace here; `landAct` applies them in step 2.
 *
 * Determinism: all rolls of step 1 happen inside ONE `roll(draft, 'rivals')`
 * callback, and nothing in it rolls another 'rivals' roll of its own.
 */
import { ASSESSMENT_DAY } from '../constants.ts';
import { moonPhaseOf } from '../calendar/time.ts';
import { roll, type EffectContext } from '../rules/context.ts';
import type { Rng } from '../rng/prng.ts';
import { currentDay, currentTimeSlot, layerDef, maxLayer } from '../run/selectors.ts';
import { MOON_CULTIVATION, slotCultivation } from '../run/yields.ts';
import type { ContentDB, NpcId, RivalAction, RivalDef, RivalState, RunSaveState } from '../schema/index.ts';
import { RIVAL_ACTIONS } from '../schema/index.ts';
import { BRIBE_APPRAISER_CHANCE, bribableAppraisers, chooseTarget, commitAct, type CovertAct } from './sabotage.ts';
import { projectedStandings, rankOf, type Standing } from './standings.ts';

export const RIVAL_RULES = {
  /** §5.1 situational factors. */
  injuredRest: 3,
  bottleneckCultivate: 2,
  finalWeek: 7,
  finalWeekChore: 1.5,
  finalWeekSabotage: 1.5,
  topThreeSabotage: 0.5,
  /** §5.2 resolution. */
  breakthroughChance: 0.7,
  pillMult: 1.3,
  toxicityChance: 0.1,
  sparLayerEdge: 0.08,
  sparLoserInjury: 0.25,
  expedition: { stones: 0.6, nothing: 0.25, stonesRange: [10, 30] as const },
  maxInjury: 3,
} as const;

/** Weights × §5.1 situational factors. */
export function actionWeights(run: RunSaveState, content: ContentDB, def: RivalDef, r: RivalState, standings: readonly Standing[]): number[] {
  const w: Record<RivalAction, number> = { ...def.weights };
  const aggression = def.sabotage.aggression;
  if (r.injury >= 1) w.rest *= RIVAL_RULES.injuredRest;
  const layer = layerDef(content, r.layer);
  if (layer.bottleneck && r.progress >= layer.progressToNext) w.cultivate *= RIVAL_RULES.bottleneckCultivate;
  if (ASSESSMENT_DAY - currentDay(run) <= RIVAL_RULES.finalWeek) {
    w.chore *= RIVAL_RULES.finalWeekChore;
    w.sabotage *= RIVAL_RULES.finalWeekSabotage + aggression / 100;
  }
  const rank = rankOf(standings, def.id);
  if (rank >= 1 && rank <= 3) w.sabotage *= RIVAL_RULES.topThreeSabotage;
  else if (rank >= 4 && rank <= 6) w.sabotage *= 1 + aggression / 50;
  if (def.sabotage.methods.length === 0 || (def.sabotage.onlyIfBetrayed && r.pact !== 'betrayed')) w.sabotage = 0;
  return RIVAL_ACTIONS.map((a) => Math.max(0, w[a]));
}

function cultivate(run: RunSaveState, content: ContentDB, def: RivalDef, r: RivalState, rng: Rng): void {
  const max = maxLayer(content);
  const here = layerDef(content, r.layer);
  if (here.bottleneck && r.progress >= here.progressToNext && r.layer < max) {
    // A breakthrough attempt at the bottleneck (§5.2).
    if (rng.chance(RIVAL_RULES.breakthroughChance)) {
      r.progress -= here.progressToNext;
      r.layer += 1;
    } else r.injury = Math.min(RIVAL_RULES.maxInjury, r.injury + 1);
    return;
  }
  const mult = MOON_CULTIVATION[moonPhaseOf(currentDay(run))] * slotCultivation(currentTimeSlot(run)) * (r.pill ? RIVAL_RULES.pillMult : 1);
  r.pill = false;
  r.progress += Math.round(rng.range(def.growth.cultivationPerSlot) * mult);
  for (;;) {
    const at = layerDef(content, r.layer);
    if (r.layer >= max) {
      r.progress = Math.min(r.progress, at.progressToNext);
      return;
    }
    if (r.progress < at.progressToNext) return;
    if (at.bottleneck) {
      r.progress = at.progressToNext;
      return;
    }
    r.progress -= at.progressToNext;
    r.layer += 1;
  }
}

function spar(a: RivalState, aDef: RivalDef, b: { layer: number; state: RivalState | null; def: RivalDef | null }, rng: Rng): void {
  const p = Math.min(0.9, Math.max(0.1, 0.5 + RIVAL_RULES.sparLayerEdge * (a.layer - b.layer)));
  const aWins = rng.chance(p);
  const winner = aWins ? { s: a, d: aDef } : b.state && b.def ? { s: b.state, d: b.def } : null;
  const loser = aWins ? b.state : a;
  if (winner) winner.s.merit += rng.range(winner.d.growth.meritPerSpar);
  if (loser && rng.chance(RIVAL_RULES.sparLoserInjury)) loser.injury = Math.min(RIVAL_RULES.maxInjury, loser.injury + 1);
}

/** Commit a covert act of the given kind; null when it finds no target or site. */
function covert(run: RunSaveState, content: ContentDB, def: RivalDef, kind: 'sabotage' | 'bribe' | 'scheme', standings: readonly Standing[], rng: Rng): CovertAct | null {
  const r = run.rivals[def.id];
  if (!r) return null;
  if (kind === 'bribe') {
    const appraisers = bribableAppraisers(run, content);
    if (appraisers.length > 0 && rng.chance(BRIBE_APPRAISER_CHANCE))
      return commitAct(run, content, def.id, 'bribe_appraiser', def.id, rng.pick(appraisers));
    return commitAct(run, content, def.id, 'ledger_forgery', def.id);
  }
  if (kind === 'scheme') {
    const target = chooseTarget(run, def, standings, rng);
    return target ? commitAct(run, content, def.id, 'false_rumor', target) : null;
  }
  const methods = def.sabotage.methods.filter((m) => m !== 'bribe_appraiser' || bribableAppraisers(run, content).length > 0);
  if (methods.length === 0) return null;
  const method = rng.pick(methods);
  const target = method === 'ledger_forgery' ? def.id : chooseTarget(run, def, standings, rng);
  if (!target) return null;
  const appraiser = method === 'bribe_appraiser' ? rng.pick(bribableAppraisers(run, content)) : null;
  r.sabotages += 1;
  return commitAct(run, content, def.id, method, target, appraiser);
}

/** Step 1: every rival acts. Returns the covert acts to land in step 2. */
export function rivalsAct(draft: RunSaveState, ctx: EffectContext): CovertAct[] {
  const { content } = ctx;
  const standings = projectedStandings(draft, content);
  return roll(draft, 'rivals', (rng) => {
    const acts: CovertAct[] = [];
    const sparring: NpcId[] = [];
    for (const def of content.rivals.all) {
      const r = draft.rivals[def.id];
      if (!r || r.expelled) continue;
      if (r.idle > 0) {
        r.idle -= 1;
        r.lastAction = 'rest';
        continue;
      }
      const weights = actionWeights(draft, content, def, r, standings);
      const action = weights.some((w) => w > 0) ? (RIVAL_ACTIONS[rng.weightedIndex(weights)] ?? 'rest') : 'rest';
      r.lastAction = action;
      switch (action) {
        case 'cultivate':
          cultivate(draft, content, def, r, rng);
          break;
        case 'chore':
          r.merit += rng.range(def.growth.meritPerChore);
          break;
        case 'spar':
          sparring.push(def.id);
          break;
        case 'expedition': {
          const x = rng.float();
          if (x < RIVAL_RULES.expedition.stones) r.stones += rng.range(RIVAL_RULES.expedition.stonesRange);
          else if (x >= RIVAL_RULES.expedition.stones + RIVAL_RULES.expedition.nothing)
            r.injury = Math.min(RIVAL_RULES.maxInjury, r.injury + 1);
          break;
        }
        case 'alchemy':
          r.pill = true;
          if (rng.chance(RIVAL_RULES.toxicityChance)) r.idle = 1;
          break;
        case 'rest':
          r.injury = Math.max(0, r.injury - 1);
          break;
        case 'bribe':
        case 'sabotage':
        case 'scheme': {
          const act = covert(draft, content, def, action, standings, rng);
          if (act) acts.push(act);
          break;
        }
      }
    }
    // Sparring rivals pair off in order; an odd one out spars a nameless disciple of equal layer.
    for (let i = 0; i < sparring.length; i += 2) {
      const aId = sparring[i]!;
      const bId = sparring[i + 1];
      const a = draft.rivals[aId]!;
      const aDef = content.rivals.get(aId);
      if (bId === undefined) spar(a, aDef, { layer: a.layer, state: null, def: null }, rng);
      else {
        const b = draft.rivals[bId]!;
        spar(a, aDef, { layer: b.layer, state: b, def: content.rivals.get(bId) }, rng);
      }
    }
    return acts;
  });
}
